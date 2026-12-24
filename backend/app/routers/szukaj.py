from datetime import datetime, timezone

from fastapi import APIRouter, Query

from app.db.mongo import get_mongo_db
from app.db.postgres import get_pg_connection

router = APIRouter()


@router.get("/")
def search_movies(fraza: str = Query(..., min_length=1)):
    db = get_mongo_db()
    results = list(
        db.filmy.find(
            {"$text": {"$search": fraza}},
            {"_id": 0, "score": {"$meta": "textScore"}},
        )
        .sort([("score", {"$meta": "textScore"})])
        .limit(20)
    )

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
