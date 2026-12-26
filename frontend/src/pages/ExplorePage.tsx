import { useQuery } from "@tanstack/react-query";
import { Compass, Film, RefreshCw, Search as SearchIcon, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { eksplorujApi, type GraphNode } from "../api/eksploruj";
import AppShell from "../components/layout/AppShell";
import RatingStars from "../components/RatingStars";
import PillButton from "../components/ui/PillButton";
import ForceGraph, { mediaTypeColor } from "../features/explore/ForceGraph";

export default function ExplorePage() {
  const navigate = useNavigate();
  const mapWrapperRef = useRef<HTMLDivElement | null>(null);

  const [resyncNonce, setResyncNonce] = useState(0);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ["explore-graph", resyncNonce],
    queryFn: () => eksplorujApi.getGraph(resyncNonce > 0, 1),
    retry: false,
  });

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isFullscreen]);

  const toggleFullscreen = async () => {
    if (!isFullscreen) {
      setIsFullscreen(true);
      try {
        if (mapWrapperRef.current && document.fullscreenEnabled) {
          await mapWrapperRef.current.requestFullscreen();
        }
      } catch {
        // Fallback to fixed inset-0 overlay
      }
    } else {
      setIsFullscreen(false);
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        }
      } catch {
        // ignore
      }
    }
  };

  const nodes = data?.nodes ?? [];
  const edges = data?.edges ?? [];

  const activeNode = useMemo(() => {
    if (selectedNode && nodes.some((n) => n.id === selectedNode.id)) {
      return selectedNode;
    }
    return nodes[0] ?? null;
  }, [selectedNode, nodes]);

  const coWatchedNeighbors = useMemo(() => {
    if (!activeNode) return [];
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const list: Array<{ node: GraphNode; strength: number }> = [];
    for (const edge of edges) {
      if (edge.source === activeNode.id || edge.target === activeNode.id) {
        const otherId = edge.source === activeNode.id ? edge.target : edge.source;
        const other = byId.get(otherId);
        if (other) list.push({ node: other, strength: edge.strength });
      }
    }
    return list.sort((a, b) => b.strength - a.strength);
  }, [activeNode, nodes, edges]);

  const handleFindTitle = (value: string) => {
    setSearchTerm(value);
    const q = value.trim().toLowerCase();
    if (!q) return;
    const match = nodes.find((n) => n.label.toLowerCase().includes(q));
    if (match) setSelectedNode(match);
  };

  const inspectorCard = (darkOverlay: boolean) => (
    <aside
      className={
        darkOverlay
          ? "w-80 max-h-[82vh] overflow-y-auto rounded-xl border border-white/15 bg-[#0B0D14]/90 p-4 text-white shadow-2xl backdrop-blur"
          : "space-y-4 border border-black bg-white p-4"
      }
    >
      {!activeNode ? (
        <div className="py-8 text-center text-xs text-neutral-500">
          <Compass className="mx-auto mb-2 h-8 w-8 opacity-50" />
          Kliknij dowolny tytuł na mapie, aby zobaczyć co oglądali również inni.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-start gap-3 border-b border-neutral-500/30 pb-3">
            <div className="flex h-16 w-12 shrink-0 items-center justify-center overflow-hidden border border-neutral-600 bg-neutral-900">
              {activeNode.poster_url ? (
                <img
                  src={activeNode.poster_url}
                  alt={activeNode.label}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Film className="h-5 w-5 text-neutral-400" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <span
                className="block text-[10px] font-semibold uppercase"
                style={{ color: mediaTypeColor(activeNode.media_type) }}
              >
                {activeNode.media_type}{" "}
                {activeNode.release_year ? `• ${activeNode.release_year}` : ""}
              </span>
              <h2
                className={`break-words text-sm font-semibold uppercase leading-tight ${
                  darkOverlay ? "text-white" : "text-black"
                }`}
              >
                {activeNode.label}
              </h2>
              {activeNode.avg_rating != null && (
                <div className="mt-1">
                  <RatingStars value={activeNode.avg_rating} />
                </div>
              )}
            </div>
          </div>

          <PillButton
            type="button"
            variant="solid"
            fullWidth
            onClick={() => {
              if (isFullscreen) toggleFullscreen();
              navigate(`/movies/${activeNode.movie_id}`);
            }}
          >
            Otwórz kartę tytułu
          </PillButton>

          <div className="space-y-2">
            <h3
              className={`text-[11px] font-semibold uppercase tracking-wide ${
                darkOverlay ? "text-neutral-300" : "text-neutral-600"
              }`}
            >
              Oglądali ten tytuł, oglądali również:
            </h3>

            <div className="max-h-[300px] space-y-1.5 overflow-y-auto pr-1">
              {coWatchedNeighbors.map(({ node }) => (
                <button
                  key={`${activeNode.id}-${node.id}`}
                  type="button"
                  onClick={() => setSelectedNode(node)}
                  className={`flex w-full items-center justify-between gap-2 border px-3 py-2 text-left text-xs transition ${
                    darkOverlay
                      ? "border-white/15 bg-white/5 text-white hover:border-[#E11D48] hover:bg-white/10"
                      : "border-neutral-300 bg-neutral-50 text-black hover:border-[#8B0000] hover:bg-white"
                  }`}
                >
                  <span className="truncate font-medium">{node.label}</span>
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: mediaTypeColor(node.media_type) }}
                  />
                </button>
              ))}

              {coWatchedNeighbors.length === 0 && (
                <p className="text-xs text-neutral-500">
                  Ten tytuł nie ma jeszcze powiązań powyżej progu 1%.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </aside>
  );

  return (
    <AppShell title="Eksploruj – Mapa współoglądania tytułów (Neo4j)">
      <div className="space-y-4">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border border-neutral-300 bg-neutral-50 p-3">
          <div className="relative w-full max-w-xs">
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => handleFindTitle(e.target.value)}
              placeholder="Znajdź tytuł na mapie..."
              className="w-full rounded-full border border-[#8B0000] bg-white py-1.5 pl-4 pr-9 text-xs text-black placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#8B0000]/25"
            />
            <SearchIcon className="pointer-events-none absolute right-3 top-2 h-4 w-4 text-[#8B0000]" />
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-700">
            <span>
              Tytuły na mapie: <strong className="text-black">{data?.stats.films ?? 0}</strong>
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-neutral-600">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
              Próg widoczności: &gt; {data?.stats.min_threshold_pct ?? 1}% widowni
            </span>
          </div>

          <PillButton
            type="button"
            variant="outline"
            disabled={isFetching}
            onClick={() => setResyncNonce((n) => n + 1)}
            className="py-1.5 text-[11px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            <span>Odśwież graf</span>
          </PillButton>
        </div>

        {isLoading && (
          <p className="py-12 text-center text-xs text-neutral-600">
            Budowanie mapy współoglądania z Neo4j...
          </p>
        )}

        {error && (
          <p className="border border-[#8B0000] bg-red-50 p-3 text-xs text-[#8B0000]">
            Nie udało się pobrać grafu z Neo4j. Sprawdź czy backend oraz kontener Neo4j działają.
          </p>
        )}

        {!isLoading && !error && (
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div
              ref={mapWrapperRef}
              className={
                isFullscreen
                  ? "fixed inset-0 z-50 flex flex-col bg-[#08090F]"
                  : "space-y-2"
              }
            >
              <ForceGraph
                nodes={nodes}
                edges={edges}
                selectedNodeId={activeNode?.id ?? null}
                onSelectNode={setSelectedNode}
                isFullscreen={isFullscreen}
                onToggleFullscreen={toggleFullscreen}
                overlaySlot={
                  isFullscreen ? (
                    <div className="absolute left-4 top-4 z-20">{inspectorCard(true)}</div>
                  ) : null
                }
              />

              {!isFullscreen && (
                <div className="flex flex-wrap items-center gap-4 border border-neutral-300 bg-neutral-50 px-3 py-2 text-[11px] text-neutral-700">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-full bg-[#E11D48]" />
                    Film
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-full bg-[#A855F7]" />
                    Serial
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-full bg-[#38BDF8]" />
                    Anime
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-full bg-[#10B981]" />
                    Dokument
                  </span>
                  <span className="ml-auto text-[10px] text-neutral-500">
                    Rozmiar okręgu = popularność &bull; Uwzględniane pozycje &gt; 1%
                  </span>
                </div>
              )}
            </div>

            {!isFullscreen && inspectorCard(false)}
          </div>
        )}
      </div>
    </AppShell>
  );
}
