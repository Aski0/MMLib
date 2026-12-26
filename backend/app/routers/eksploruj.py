from fastapi import APIRouter, Query

from app.schemas.eksploruj import ExploreGraphResponse
from app.services.eksploruj_service import get_explore_graph

router = APIRouter()


@router.get("/graf", response_model=ExploreGraphResponse)
def explore_graph(
    min_pct: float = Query(
        default=5.0,
        ge=0.0,
        le=100.0,
        description="Minimalny próg procentowy popularności tytułu (domyślnie 5%)",
    ),
    resync: bool = Query(
        default=False,
        description="Wymuś synchronizację publicznych tytułów i list z PostgreSQL/MongoDB do Neo4j",
    ),
):
    return get_explore_graph(resync=resync, min_pct=min_pct)
