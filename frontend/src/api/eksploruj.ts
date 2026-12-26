import { apiRequest } from "./client";

export interface GraphNode {
  id: string;
  movie_id: number;
  label: string;
  media_type: string;
  release_year?: number | null;
  poster_url?: string | null;
  avg_rating?: number | null;
  popularity_pct: number;
  primary_tag?: string | null;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  strength: number;
}

export interface GraphStats {
  films: number;
  co_watched_links: number;
  min_threshold_pct: number;
}

export interface ExploreGraphResponse {
  nodes: GraphNode[];
  edges: GraphEdge[];
  stats: GraphStats;
}

export const eksplorujApi = {
  getGraph: (resync = false, minPct = 1) =>
    apiRequest<ExploreGraphResponse>(
      `/api/eksploruj/graf?resync=${String(resync)}&min_pct=${encodeURIComponent(String(minPct))}`
    ),
};
