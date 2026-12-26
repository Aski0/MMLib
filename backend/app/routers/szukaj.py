from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query

from app.db.mongo import get_mongo_db
from app.db.postgres import get_pg_connection
from app.routers.auth import get_optional_user
from app.routers.filmy import _visibility_filter
from app.schemas.auth import UserPublic
from app.services.oceny_service import get_avg_ratings_map

router = APIRouter()


@router.get("/")
def search_movies(
    fraza: str = Query(..., min_length=1),
    current_user: UserPublic | None = Depends(get_optional_user),
):
    db = get_mongo_db()
    visibility = _visibility_filter(current_user)
    query_filter = (
        {"$and": [{"$text": {"$search": fraza}}, visibility]}
        if visibility
        else {"$text": {"$search": fraza}}
    )
    results = list(
        db.filmy.find(
            query_filter,
            {"_id": 0, "score": {"$meta": "textScore"}},
        )
        .sort([("score", {"$meta": "textScore"})])
        .limit(20)
    )

    avg_map = get_avg_ratings_map([doc["id_movie"] for doc in results if "id_movie" in doc])
    for doc in results:
        doc["avg_rating"] = avg_map.get(doc.get("id_movie"))
        doc.setdefault("is_public", True)

    db.dziennik_zdarzen.insert_one(
        {
            "event": "SEARCH",
            "query": fraza,
            "results_count": len(results),
            "created_at": datetime.now(timezone.utc),
        }
    )

    pending_proposals = []
    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id_propozycji, title, media_type, release_year, status
                FROM propozycje_filmu
                WHERE status = 'PENDING' AND title ILIKE %s
                LIMIT 10;
                """,
                (f"%{fraza}%",),
            )
            pending_proposals = cur.fetchall()

    return {
        "query": fraza,
        "results": results,
        "pending_proposals": pending_proposals,
    }
