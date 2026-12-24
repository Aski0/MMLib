from fastapi import APIRouter, HTTPException, Query

from app.db.mongo import get_mongo_db
from app.db.neo4j import get_neo4j_driver
from app.db.postgres import get_pg_connection

router = APIRouter()


@router.get("/")
def list_movies(limit: int = Query(default=20, ge=1, le=100)):
    db = get_mongo_db()
    docs = list(db.filmy.find({}, {"_id": 0}).limit(limit))
    return {"items": docs}


@router.get("/{movie_id}")
def get_movie_details(movie_id: int, user_id: int | None = None):
    db = get_mongo_db()
    movie = db.filmy.find_one({"id_movie": movie_id}, {"_id": 0})
    if not movie:
        raise HTTPException(status_code=404, detail="Tytuł nie został znaleziony.")

    ratings = list(db.oceny_komentarze.find({"id_movie": movie_id}, {"_id": 0}))

    user_list_status = None
    if user_id is not None:
        with get_pg_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT status FROM lista_uzytkownika WHERE id_user = %s AND id_movie = %s;",
                    (user_id, movie_id),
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
        "ratings": ratings,
        "user_list_status": user_list_status,
        "recommendations": recommendations,
    }
