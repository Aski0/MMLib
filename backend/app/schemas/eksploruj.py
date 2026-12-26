from pydantic import BaseModel


class GraphNode(BaseModel):
    id: str
    movie_id: int
    label: str
    media_type: str = "FILM"
    release_year: int | None = None
    poster_url: str | None = None
    avg_rating: float | None = None
    popularity_pct: float = 0.0
    primary_tag: str | None = None


class GraphEdge(BaseModel):
    id: str
    source: str
    target: str
    strength: float = 1.0  # normalized 0..100% shared audience strength


class GraphStats(BaseModel):
    films: int
    co_watched_links: int
    min_threshold_pct: float = 5.0


class ExploreGraphResponse(BaseModel):
    nodes: list[GraphNode]
    edges: list[GraphEdge]
    stats: GraphStats
