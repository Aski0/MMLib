import { Maximize2, Minimize2, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { GraphEdge, GraphNode } from "../../api/eksploruj";

interface SimNode extends GraphNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

interface ForceGraphProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  selectedNodeId: string | null;
  onSelectNode: (node: GraphNode) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  overlaySlot?: React.ReactNode;
}

const WIDTH = 1140;
const HEIGHT = 740;

export function mediaTypeColor(mediaType: string): string {
  switch (mediaType) {
    case "SERIAL":
      return "#A855F7";
    case "ANIME":
      return "#38BDF8";
    case "DOKUMENT":
      return "#10B981";
    default:
      return "#E11D48";
  }
}

function computeRadius(node: GraphNode, minPct: number, maxPct: number): number {
  const span = Math.max(1, maxPct - minPct);
  const ratio = (node.popularity_pct - minPct) / span;
  return Math.round(24 + ratio * 22); // 24px .. 46px
}

function runForceLayout(nodes: GraphNode[], edges: GraphEdge[]): SimNode[] {
  const count = Math.max(1, nodes.length);
  const pcts = nodes.map((n) => n.popularity_pct);
  const minPct = pcts.length ? Math.min(...pcts) : 5;
  const maxPct = pcts.length ? Math.max(...pcts) : 100;

  const simNodes: SimNode[] = nodes.map((n, idx) => {
    const angle = (2 * Math.PI * idx) / count;
    const ring = 125 + (idx % 3) * 90;
    return {
      ...n,
      x: WIDTH / 2 + Math.cos(angle) * ring,
      y: HEIGHT / 2 + Math.sin(angle) * ring,
      vx: 0,
      vy: 0,
      radius: computeRadius(n, minPct, maxPct),
    };
  });

  const byId = new Map(simNodes.map((n) => [n.id, n]));
  const iterations = Math.min(200, Math.max(120, nodes.length * 4));

  for (let step = 0; step < iterations; step++) {
    for (let i = 0; i < simNodes.length; i++) {
      for (let j = i + 1; j < simNodes.length; j++) {
        const a = simNodes[i];
        const b = simNodes[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const distSq = dx * dx + dy * dy + 0.01;
        const dist = Math.sqrt(distSq);
        const minDist = a.radius + b.radius + 62;
        const repulse = (minDist * minDist * 0.55) / distSq;
        dx = (dx / dist) * repulse;
        dy = (dy / dist) * repulse;
        a.vx -= dx;
        a.vy -= dy;
        b.vx += dx;
        b.vy += dy;
      }
    }

    for (const edge of edges) {
      const src = byId.get(edge.source);
      const dst = byId.get(edge.target);
      if (!src || !dst) continue;
      const dx = dst.x - src.x;
      const dy = dst.y - src.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const normalized = Math.min(1, edge.strength / 100);
      const ideal = Math.max(145, 225 - normalized * 75);
      const strength = 0.045 + normalized * 0.04;
      const force = (dist - ideal) * strength;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      src.vx += fx;
      src.vy += fy;
      dst.vx -= fx;
      dst.vy -= fy;
    }

    for (const n of simNodes) {
      n.vx += (WIDTH / 2 - n.x) * 0.012;
      n.vy += (HEIGHT / 2 - n.y) * 0.012;
      n.vx *= 0.82;
      n.vy *= 0.82;
      n.x += n.vx;
      n.y += n.vy;
    }
  }

  return simNodes;
}

function curvedArcPath(x1: number, y1: number, x2: number, y2: number): string {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.sqrt(dx * dx + dy * dy) || 1;
  const offset = Math.min(60, dist * 0.17);
  const cx = mx - (dy / dist) * offset;
  const cy = my + (dx / dist) * offset;
  return `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`;
}

export default function ForceGraph({
  nodes,
  edges,
  selectedNodeId,
  onSelectNode,
  isFullscreen,
  onToggleFullscreen,
  overlaySlot,
}: ForceGraphProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [simNodes, setSimNodes] = useState<SimNode[]>([]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [panStart, setPanStart] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setSimNodes(runForceLayout(nodes, edges));
  }, [nodes, edges]);

  const nodeMap = useMemo(() => new Map(simNodes.map((n) => [n.id, n])), [simNodes]);

  const focusId = hoveredId ?? selectedNodeId;
  const focusNode = focusId ? nodeMap.get(focusId) ?? null : null;

  const connectedIds = useMemo(() => {
    if (!focusId) return null;
    const set = new Set<string>([focusId]);
    for (const e of edges) {
      if (e.source === focusId) set.add(e.target);
      if (e.target === focusId) set.add(e.source);
    }
    return set;
  }, [focusId, edges]);

  const clientToGraph = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const scaleX = WIDTH / rect.width;
    const scaleY = HEIGHT / rect.height;
    const sx = (clientX - rect.left) * scaleX;
    const sy = (clientY - rect.top) * scaleY;
    return {
      x: (sx - pan.x) / zoom,
      y: (sy - pan.y) / zoom,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingNodeId) {
      const pt = clientToGraph(e.clientX, e.clientY);
      setSimNodes((prev) =>
        prev.map((n) => (n.id === draggingNodeId ? { ...n, x: pt.x, y: pt.y } : n))
      );
    } else if (panStart) {
      const dx = e.clientX - panStart.x;
      const dy = e.clientY - panStart.y;
      setPan((prev) => ({ x: prev.x + dx, y: prev.y + dy }));
      setPanStart({ x: e.clientX, y: e.clientY });
    }
  };

  const handlePointerUp = () => {
    setDraggingNodeId(null);
    setPanStart(null);
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.9;
    setZoom((prev) => Math.min(3, Math.max(0.4, Number((prev * factor).toFixed(2)))));
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const activeAccent = focusNode ? mediaTypeColor(focusNode.media_type) : "#A855F7";

  return (
    <div
      className={`relative overflow-hidden border border-neutral-800 bg-[#08090F] shadow-inner ${
        isFullscreen ? "h-full w-full border-0" : "h-[640px] w-full"
      }`}
    >
      {/* Floating dark toolbar */}
      <div className="absolute right-4 top-4 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(3, Number((z * 1.2).toFixed(2))))}
          title="Przybliż"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#0C0E17]/85 text-neutral-200 backdrop-blur transition hover:border-white/50 hover:text-white"
        >
          <ZoomIn className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.4, Number((z * 0.85).toFixed(2))))}
          title="Oddal"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#0C0E17]/85 text-neutral-200 backdrop-blur transition hover:border-white/50 hover:text-white"
        >
          <ZoomOut className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={resetView}
          title="Resetuj widok"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#0C0E17]/85 text-neutral-200 backdrop-blur transition hover:border-white/50 hover:text-white"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onToggleFullscreen}
          title={isFullscreen ? "Zamknij pełny ekran (ESC)" : "Pełny ekran"}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#E11D48]/80 bg-[#8B0000]/90 px-4 text-xs font-medium uppercase tracking-wide text-white shadow-lg backdrop-blur transition hover:bg-[#E11D48]"
        >
          {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          <span>{isFullscreen ? "Zamknij" : "Pełny ekran"}</span>
        </button>
      </div>

      {overlaySlot}

      <div className="pointer-events-none absolute bottom-3 left-4 z-10 text-[11px] text-neutral-500">
        Najedź na tytuł, aby podświetlić powiązania &bull; Przeciągnij węzeł &bull; Scroll = zoom
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-full w-full cursor-grab select-none active:cursor-grabbing"
        onPointerDown={(e) => {
          if (e.target === svgRef.current) {
            setPanStart({ x: e.clientX, y: e.clientY });
          }
        }}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onWheel={handleWheel}
      >
        <defs>
          <radialGradient id="cosmos-bg" cx="50%" cy="48%" r="68%">
            <stop offset="0%" stopColor="#17192A" />
            <stop offset="55%" stopColor="#0D0F19" />
            <stop offset="100%" stopColor="#06070B" />
          </radialGradient>

          <filter id="soft-glow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          {simNodes.map((node) => (
            <clipPath key={`clip-${node.id}`} id={`clip-${node.id}`}>
              <circle cx={0} cy={0} r={Math.max(1, node.radius - 2.5)} />
            </clipPath>
          ))}
        </defs>

        <rect width={WIDTH} height={HEIGHT} fill="url(#cosmos-bg)" />

        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {/* Curved Glowing Co-Watched Arcs */}
          {edges.map((edge) => {
            const src = nodeMap.get(edge.source);
            const dst = nodeMap.get(edge.target);
            if (!src || !dst) return null;

            const isConnectedToFocus =
              focusId !== null && (edge.source === focusId || edge.target === focusId);

            const pathD = curvedArcPath(src.x, src.y, dst.x, dst.y);

            if (focusId !== null && !isConnectedToFocus) {
              return (
                <path
                  key={edge.id}
                  d={pathD}
                  fill="none"
                  stroke="#334155"
                  strokeWidth={1}
                  strokeOpacity={0.05}
                />
              );
            }

            const widthFactor = Math.min(1, edge.strength / 100);
            return (
              <path
                key={edge.id}
                d={pathD}
                fill="none"
                stroke={isConnectedToFocus ? activeAccent : "#475569"}
                strokeWidth={
                  isConnectedToFocus ? 1.8 + widthFactor * 2.8 : 0.9 + widthFactor * 1.4
                }
                strokeOpacity={isConnectedToFocus ? 0.88 : 0.22}
                strokeLinecap="round"
                filter={isConnectedToFocus ? "url(#soft-glow)" : undefined}
              />
            );
          })}

          {/* Circular Movie Nodes */}
          {simNodes.map((node) => {
            const ringColor = mediaTypeColor(node.media_type);
            const isPrimaryFocus = node.id === focusId;
            const isNeighbor = connectedIds !== null && connectedIds.has(node.id);
            const isDimmed = connectedIds !== null && !isNeighbor;

            const shortLabel =
              node.label.length > 22 ? `${node.label.slice(0, 20)}…` : node.label;
            const pillWidth = Math.max(76, shortLabel.length * 6.9 + 20);

            const initials = node.label
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0] ?? "")
              .join("")
              .toUpperCase();

            return (
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                className="cursor-pointer transition-opacity duration-200"
                opacity={isDimmed ? 0.14 : 1}
                onMouseEnter={() => setHoveredId(node.id)}
                onMouseLeave={() => setHoveredId(null)}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setDraggingNodeId(node.id);
                  onSelectNode(node);
                }}
              >
                {/* Halo glow ring */}
                {(isPrimaryFocus || isNeighbor) && (
                  <circle
                    r={node.radius + (isPrimaryFocus ? 4.5 : 2)}
                    fill="none"
                    stroke={isPrimaryFocus ? "#FFFFFF" : ringColor}
                    strokeWidth={isPrimaryFocus ? 3 : 2}
                    strokeOpacity={isPrimaryFocus ? 0.95 : 0.65}
                    filter="url(#soft-glow)"
                  />
                )}

                {/* Base circle */}
                <circle
                  r={node.radius}
                  fill="#151722"
                  stroke={isPrimaryFocus ? "#FFFFFF" : ringColor}
                  strokeWidth={isPrimaryFocus ? 2.8 : 2}
                />

                {/* Circular Movie Poster or clean dark cover fallback */}
                {node.poster_url ? (
                  <image
                    href={node.poster_url}
                    x={-node.radius}
                    y={-node.radius}
                    width={node.radius * 2}
                    height={node.radius * 2}
                    preserveAspectRatio="xMidYMid slice"
                    clipPath={`url(#clip-${node.id})`}
                  />
                ) : (
                  <g clipPath={`url(#clip-${node.id})`}>
                    <circle r={node.radius} fill="#1B1E2E" />
                    <text
                      textAnchor="middle"
                      dy="0.35em"
                      fill="#E2E8F0"
                      fontSize={Math.max(11, Math.round(node.radius * 0.45))}
                      fontWeight={700}
                      letterSpacing="0.06em"
                      pointerEvents="none"
                    >
                      {initials}
                    </text>
                  </g>
                )}

                {/* Clean Title Pill (no raw user counts) */}
                {isPrimaryFocus || isNeighbor ? (
                  <g transform={`translate(0, ${node.radius + 15})`} pointerEvents="none">
                    <rect
                      x={-pillWidth / 2}
                      y={-10}
                      width={pillWidth}
                      height={20}
                      rx={10}
                      fill="#090B12"
                      fillOpacity={0.94}
                      stroke={isPrimaryFocus ? "#FFFFFF" : ringColor}
                      strokeWidth={isPrimaryFocus ? 1.4 : 1}
                    />
                    <text
                      textAnchor="middle"
                      dy="0.35em"
                      fill="#FFFFFF"
                      fontSize={10}
                      fontWeight={isPrimaryFocus ? 700 : 500}
                    >
                      {shortLabel}
                    </text>
                  </g>
                ) : (
                  <text
                    y={node.radius + 15}
                    textAnchor="middle"
                    fill="#94A3B8"
                    fillOpacity={0.75}
                    fontSize={10}
                    fontWeight={500}
                    pointerEvents="none"
                  >
                    {shortLabel}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
