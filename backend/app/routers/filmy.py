from fastapi import APIRouter, Depends, HTTPException, Query

from app.db.mongo import get_mongo_db
from app.db.neo4j import get_neo4j_driver
from app.db.postgres import get_pg_connection
from app.routers.auth import get_optional_user
from app.schemas.auth import UserPublic
from app.services.oceny_service import get_avg_ratings_map, get_movie_ratings

router = APIRouter()


def _visibility_filter(current_user: UserPublic | None) -> dict:
    if current_user is None:
        return {"is_public": {"$ne": False}}
    if current_user.role == "ADMIN":
        return {}
    return {
        "$or": [
            {"is_public": {"$ne": False}},
            {"created_by": current_user.id_user},
        ]
    }


@router.get("/")
def list_movies(
    limit: int = Query(default=200, ge=1, le=2000),
    current_user: UserPublic | None = Depends(get_optional_user),
):
    db = get_mongo_db()
    docs = list(db.filmy.find(_visibility_filter(current_user), {"_id": 0}).limit(limit))
    avg_map = get_avg_ratings_map([doc["id_movie"] for doc in docs if "id_movie" in doc])
    for doc in docs:
        doc["avg_rating"] = avg_map.get(doc.get("id_movie"))
        doc.setdefault("is_public", True)
    return {"items": docs}


@router.get("/{movie_id}")
def get_movie_details(
    movie_id: int,
    user_id: int | None = None,
    current_user: UserPublic | None = Depends(get_optional_user),
):
    db = get_mongo_db()
    movie = db.filmy.find_one({"id_movie": movie_id}, {"_id": 0})
    if not movie:
        raise HTTPException(status_code=404, detail="Tytuł nie został znaleziony.")

    if movie.get("is_public") is False:
        allowed = current_user is not None and (
            current_user.role == "ADMIN" or current_user.id_user == movie.get("created_by")
        )
        if not allowed:
            raise HTTPException(status_code=404, detail="Tytuł nie został znaleziony.")

    movie.setdefault("is_public", True)
    ratings_summary = get_movie_ratings(movie_id)
    movie["avg_rating"] = ratings_summary.avg_rating

    effective_user_id = current_user.id_user if current_user else user_id
    user_list_status = None
    if effective_user_id is not None:
        with get_pg_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT status FROM lista_uzytkownika WHERE id_user = %s AND id_movie = %s;",
                    (effective_user_id, movie_id),
                )
                row = cur.fetchone()
                if row:
                    user_list_status = row["status"]

    recommendations = []
    try:
        driver = get_neo4j_driver()
        with driver.session() as session:
            result = session.run(
                """
                MATCH (f:Film {id_movie: $movie_id})<-[:OBEJRZAL]-(u:Uzytkownik)-[:OBEJRZAL]->(rec:Film)
                WHERE rec.id_movie <> $movie_id
                RETURN rec.id_movie AS id_movie, rec.title AS title, count(u) AS score
                ORDER BY score DESC
                LIMIT 5
                """,
                movie_id=movie_id,
            )
            recommendations = [record.data() for record in result]
    except Exception:
        recommendations = []

    return {
        "movie": movie,
        "ratings": [item.model_dump() for item in ratings_summary.items],
        "avg_rating": ratings_summary.avg_rating,
        "ratings_count": ratings_summary.ratings_count,
        "user_list_status": user_list_status,
        "recommendations": recommendations,
    }
