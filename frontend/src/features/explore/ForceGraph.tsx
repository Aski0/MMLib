import { Maximize2, Minimize2, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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

const WIDTH = 1200;
const HEIGHT = 760;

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

function computeRadius(node: GraphNode, minPct: number, maxPct: number, totalNodes: number): number {
  const span = Math.max(1, maxPct - minPct);
  const ratio = (node.popularity_pct - minPct) / span;
  const scale = totalNodes > 50 ? 0.85 : 1;
  return Math.round((20 + ratio * 20) * scale); // ~17px .. 40px
}

function runForceLayout(nodes: GraphNode[], edges: GraphEdge[]): SimNode[] {
  const count = Math.max(1, nodes.length);
  const pcts = nodes.map((n) => n.popularity_pct);
  const minPct = pcts.length ? Math.min(...pcts) : 1;
  const maxPct = pcts.length ? Math.max(...pcts) : 100;

  // Golden-angle spiral initialization prevents initial clumping
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const simNodes: SimNode[] = nodes.map((n, idx) => {
    const r = 65 * Math.sqrt(idx + 1);
    const theta = idx * goldenAngle;
    return {
      ...n,
      x: WIDTH / 2 + Math.cos(theta) * r,
      y: HEIGHT / 2 + Math.sin(theta) * r,
      vx: 0,
      vy: 0,
      radius: computeRadius(n, minPct, maxPct, count),
    };
  });

  const byId = new Map(simNodes.map((n) => [n.id, n]));
  const degreeMap = new Map<string, number>();
  for (const e of edges) {
    degreeMap.set(e.source, (degreeMap.get(e.source) ?? 0) + 1);
    degreeMap.set(e.target, (degreeMap.get(e.target) ?? 0) + 1);
  }

  const iterations = Math.min(200, Math.max(110, count * 2));

  for (let step = 0; step < iterations; step++) {
    // 1. Short-range repulsion (keeps clusters compact instead of blowing outliers far away)
    for (let i = 0; i < simNodes.length; i++) {
      for (let j = i + 1; j < simNodes.length; j++) {
        const a = simNodes[i];
        const b = simNodes[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const distSq = dx * dx + dy * dy + 0.01;
        const dist = Math.sqrt(distSq);
        const minDist = a.radius + b.radius + 54;
        if (dist < minDist * 1.8) {
          const repulse = (minDist * minDist * 0.3) / distSq;
          dx = (dx / dist) * repulse;
          dy = (dy / dist) * repulse;
          a.vx -= dx;
          a.vy -= dy;
          b.vx += dx;
          b.vy += dy;
        }
      }
    }

    // 2. Spring attraction along co-watched edges
    for (const edge of edges) {
      const src = byId.get(edge.source);
      const dst = byId.get(edge.target);
      if (!src || !dst) continue;
      const dx = dst.x - src.x;
      const dy = dst.y - src.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const normalized = Math.min(1, edge.strength / 100);
      const ideal = Math.max(125, 195 - normalized * 60);
      const strength = 0.04 + normalized * 0.035;
      const force = (dist - ideal) * strength;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      src.vx += fx;
      src.vy += fy;
      dst.vx -= fx;
      dst.vy -= fy;
    }

    // 3. Strong radial pull toward center (stronger for isolated/low-degree nodes so nothing drifts away)
    for (const n of simNodes) {
      const deg = degreeMap.get(n.id) ?? 0;
      const gravity = deg === 0 ? 0.065 : deg <= 2 ? 0.04 : 0.025;
      n.vx += (WIDTH / 2 - n.x) * gravity;
      n.vy += (HEIGHT / 2 - n.y) * gravity;
      n.vx *= 0.78;
      n.vy *= 0.78;
      n.x += n.vx;
      n.y += n.vy;
    }
  }

  // 4. Compacting collision-resolution pass: pulls outliers inward while keeping zero overlap
  for (let pass = 0; pass < 40; pass++) {
    if (pass < 32) {
      for (const n of simNodes) {
        n.x += (WIDTH / 2 - n.x) * 0.035;
        n.y += (HEIGHT / 2 - n.y) * 0.035;
      }
    }
    let moved = false;
    for (let i = 0; i < simNodes.length; i++) {
      for (let j = i + 1; j < simNodes.length; j++) {
        const a = simNodes[i];
        const b = simNodes[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 0.001;
        const minGap = a.radius + b.radius + 36;
        if (dist < minGap) {
          const push = (minGap - dist) * 0.55;
          dx = (dx / dist) * push;
          dy = (dy / dist) * push;
          a.x -= dx;
          a.y -= dy;
          b.x += dx;
          b.y += dy;
          moved = true;
        }
      }
    }
    if (!moved && pass >= 32) break;
  }

  return simNodes;
}

function computeFitTransform(simNodes: SimNode[]): { zoom: number; pan: { x: number; y: number } } {
  if (simNodes.length === 0) {
    return { zoom: 1, pan: { x: 0, y: 0 } };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const n of simNodes) {
    const padX = Math.max(n.radius + 55, 75);
    const padTop = n.radius + 20;
    const padBottom = n.radius + 36;
    if (n.x - padX < minX) minX = n.x - padX;
    if (n.x + padX > maxX) maxX = n.x + padX;
    if (n.y - padTop < minY) minY = n.y - padTop;
    if (n.y + padBottom > maxY) maxY = n.y + padBottom;
  }

  const graphW = Math.max(100, maxX - minX);
  const graphH = Math.max(100, maxY - minY);
  const margin = 48;
  const zoom = Math.min(
    1.15,
    Math.max(0.25, Math.min((WIDTH - margin * 2) / graphW, (HEIGHT - margin * 2) / graphH))
  );
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  return {
    zoom,
    pan: {
      x: WIDTH / 2 - cx * zoom,
      y: HEIGHT / 2 - cy * zoom,
    },
  };
}

function curvedArcPath(x1: number, y1: number, x2: number, y2: number): string {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.sqrt(dx * dx + dy * dy) || 1;
  const offset = Math.min(60, dist * 0.16);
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
    const laidOut = runForceLayout(nodes, edges);
    setSimNodes(laidOut);
    const fitted = computeFitTransform(laidOut);
    setZoom(fitted.zoom);
    setPan(fitted.pan);
  }, [nodes, edges]);

  const resetView = useCallback(() => {
    const fitted = computeFitTransform(simNodes);
    setZoom(fitted.zoom);
    setPan(fitted.pan);
  }, [simNodes]);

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

  const clientToSvg = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0, scaleX: 1, scaleY: 1 };
    const rect = svg.getBoundingClientRect();
    const scaleX = WIDTH / rect.width;
    const scaleY = HEIGHT / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
      scaleX,
      scaleY,
    };
  };

  const zoomAroundCenter = (factor: number) => {
    setZoom((prevZoom) => {
      const nextZoom = Math.min(3.5, Math.max(0.2, Number((prevZoom * factor).toFixed(3))));
      const ratio = nextZoom / prevZoom;
      setPan((prevPan) => ({
        x: WIDTH / 2 - (WIDTH / 2 - prevPan.x) * ratio,
        y: HEIGHT / 2 - (HEIGHT / 2 - prevPan.y) * ratio,
      }));
      return nextZoom;
    });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingNodeId) {
      const svgPt = clientToSvg(e.clientX, e.clientY);
      const gx = (svgPt.x - pan.x) / zoom;
      const gy = (svgPt.y - pan.y) / zoom;
      setSimNodes((prev) =>
        prev.map((n) => (n.id === draggingNodeId ? { ...n, x: gx, y: gy } : n))
      );
    } else if (panStart) {
      const svg = svgRef.current;
      const rect = svg?.getBoundingClientRect();
      const scaleX = rect ? WIDTH / rect.width : 1;
      const scaleY = rect ? HEIGHT / rect.height : 1;
      const dx = (e.clientX - panStart.x) * scaleX;
      const dy = (e.clientY - panStart.y) * scaleY;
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
    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    const svgPt = clientToSvg(e.clientX, e.clientY);
    setZoom((prevZoom) => {
      const nextZoom = Math.min(3.5, Math.max(0.2, Number((prevZoom * factor).toFixed(3))));
      const ratio = nextZoom / prevZoom;
      setPan((prevPan) => ({
        x: svgPt.x - (svgPt.x - prevPan.x) * ratio,
        y: svgPt.y - (svgPt.y - prevPan.y) * ratio,
      }));
      return nextZoom;
    });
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
          onClick={() => zoomAroundCenter(1.25)}
          title="Przybliż"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#0C0E17]/85 text-neutral-200 backdrop-blur transition hover:border-white/50 hover:text-white"
        >
          <ZoomIn className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => zoomAroundCenter(0.8)}
          title="Oddal"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#0C0E17]/85 text-neutral-200 backdrop-blur transition hover:border-white/50 hover:text-white"
        >
          <ZoomOut className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={resetView}
          title="Dopasuj mapę do ekranu"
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
        Przeciągnij tło, aby przesuwać mapę &bull; Przeciągnij okładkę, aby przestawić węzeł &bull; Scroll = zoom
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-full w-full cursor-grab select-none active:cursor-grabbing"
        onPointerDown={(e) => {
          setPanStart({ x: e.clientX, y: e.clientY });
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

                <circle
                  r={node.radius}
                  fill="#151722"
                  stroke={isPrimaryFocus ? "#FFFFFF" : ringColor}
                  strokeWidth={isPrimaryFocus ? 2.8 : 2}
                />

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
