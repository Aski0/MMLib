from fastapi import APIRouter, HTTPException

from app.db.mongo import get_mongo_db
from app.db.neo4j import get_neo4j_driver
from app.db.postgres import get_pg_connection

router = APIRouter()


@router.get("/{user_id}/profil")
def get_user_profile(user_id: int):
    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id_user, username, email, role, created_at FROM uzytkownicy WHERE id_user = %s;",
                (user_id,),
            )
            user = cur.fetchone()
            if not user:
                raise HTTPException(status_code=404, detail="Użytkownik nie istnieje.")

            cur.execute(
                """
                SELECT l.id_movie, f.title, f.media_type, l.status, l.updated_at
                FROM lista_uzytkownika l
                JOIN filmy f ON f.id_movie = l.id_movie
                WHERE l.id_user = %s
                ORDER BY l.updated_at DESC;
                """,
                (user_id,),
            )
            lists = cur.fetchall()

            cur.execute(
                """
                SELECT id_propozycji, title, media_type, status, created_at
                FROM propozycje_filmu
                WHERE id_user = %s
                ORDER BY created_at DESC;
                """,
                (user_id,),
            )
            proposals = cur.fetchall()

    db = get_mongo_db()
    ratings_history = list(
        db.oceny_komentarze.find({"id_user": user_id}, {"_id": 0})
        .sort("created_at", -1)
        .limit(20)
    )

    recommendations = []
    try:
        driver = get_neo4j_driver()
        with driver.session() as session:
            result = session.run(
                """
                MATCH (u:Uzytkownik {id_user: $user_id})-[:OBEJRZAL]->(f:Film)<-[:OBEJRZAL]-(other:Uzytkownik)-[:OBEJRZAL]->(rec:Film)
                WHERE NOT (u)-[:OBEJRZAL]->(rec)
                RETURN rec.id_movie AS id_movie, rec.title AS title, count(DISTINCT other) AS score
                ORDER BY score DESC
                LIMIT 10
                """,
                user_id=user_id,
            )
            recommendations = [record.data() for record in result]
    except Exception:
        recommendations = []

    return {
        "user": user,
        "lists": lists,
        "proposals": proposals,
        "ratings_history": ratings_history,
        "recommendations": recommendations,
    }
