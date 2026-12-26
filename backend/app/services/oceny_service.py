from datetime import datetime, timezone
import logging

from fastapi import HTTPException, status

from app.db.mongo import get_mongo_db
from app.db.neo4j import get_neo4j_driver
from app.db.postgres import get_pg_connection
from app.schemas.oceny import (
    MovieRatingsSummary,
    RatingItemResponse,
    RatingUpsertRequest,
    SubcategoryRatings,
)

logger = logging.getLogger("mymovielib.oceny")


def ensure_mongo_ratings_schema() -> None:
    """Update MongoDB oceny_komentarze validator to allow 0-10 ratings on existing volumes."""
    try:
        db = get_mongo_db()
        validator = {
            "$jsonSchema": {
                "bsonType": "object",
                "required": ["id_movie", "id_user", "oceny", "created_at"],
                "properties": {
                    "id_movie": {"bsonType": "int"},
                    "id_user": {"bsonType": "int"},
                    "oceny": {
                        "bsonType": "object",
                        "required": ["postacie", "fabula", "muzyka", "sceneria"],
                        "properties": {
                            "postacie": {"bsonType": ["int", "double"], "minimum": 0, "maximum": 10},
                            "fabula": {"bsonType": ["int", "double"], "minimum": 0, "maximum": 10},
                            "muzyka": {"bsonType": ["int", "double"], "minimum": 0, "maximum": 10},
                            "sceneria": {"bsonType": ["int", "double"], "minimum": 0, "maximum": 10},
                        },
                    },
                    "komentarz": {"bsonType": "string"},
                    "created_at": {"bsonType": "date"},
                },
            }
        }
        db.command("collMod", "oceny_komentarze", validator=validator)
    except Exception as exc:
        logger.debug("Skipped collMod on oceny_komentarze: %s", exc)


def compute_overall_rating(oceny: dict) -> float:
    values = [
        float(oceny.get("postacie", 0)),
        float(oceny.get("fabula", 0)),
        float(oceny.get("muzyka", 0)),
        float(oceny.get("sceneria", 0)),
    ]
    return round(sum(values) / 4.0, 1)


def get_avg_ratings_map(movie_ids: list[int] | None = None) -> dict[int, float]:
    db = get_mongo_db()
    pipeline: list[dict] = []
    if movie_ids is not None:
        if not movie_ids:
            return {}
        pipeline.append({"$match": {"id_movie": {"$in": movie_ids}}})

    pipeline.extend(
        [
            {
                "$project": {
                    "id_movie": 1,
                    "score": {
                        "$avg": [
                            "$oceny.postacie",
                            "$oceny.fabula",
                            "$oceny.muzyka",
                            "$oceny.sceneria",
                        ]
                    },
                }
            },
            {"$group": {"_id": "$id_movie", "avg_rating": {"$avg": "$score"}}},
        ]
    )

    result: dict[int, float] = {}
    for row in db.oceny_komentarze.aggregate(pipeline):
        if row.get("avg_rating") is not None:
            result[int(row["_id"])] = round(float(row["avg_rating"]), 1)
    return result


def get_user_ratings_map(user_id: int, movie_ids: list[int] | None = None) -> dict[int, dict]:
    db = get_mongo_db()
    query: dict = {"id_user": user_id}
    if movie_ids is not None:
        if not movie_ids:
            return {}
        query["id_movie"] = {"$in": movie_ids}

    result: dict[int, dict] = {}
    for doc in db.oceny_komentarze.find(query, {"_id": 0}):
        oceny = doc.get("oceny") or {}
        result[int(doc["id_movie"])] = {
            "ocena_ogolna": doc.get("ocena_ogolna")
            if doc.get("ocena_ogolna") is not None
            else compute_overall_rating(oceny),
            "oceny": oceny,
            "komentarz": doc.get("komentarz") or "",
            "updated_at": doc.get("updated_at") or doc.get("created_at"),
        }
    return result


def upsert_rating(
    user_id: int,
    username: str,
    movie_id: int,
    payload: RatingUpsertRequest,
) -> RatingItemResponse:
    # Ensure movie exists and mark it as already_watched in PostgreSQL
    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id_movie FROM filmy WHERE id_movie = %s;", (movie_id,))
            if cur.fetchone() is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Tytuł nie istnieje w bazie.",
                )
            cur.execute(
                """
                INSERT INTO lista_uzytkownika (id_user, id_movie, status, updated_at)
                VALUES (%s, %s, 'already_watched', NOW())
                ON CONFLICT (id_user, id_movie)
                DO UPDATE SET status = 'already_watched', updated_at = NOW();
                """,
                (user_id, movie_id),
            )
            conn.commit()

    oceny_dict = {
        "postacie": float(payload.postacie),
        "fabula": float(payload.fabula),
        "muzyka": float(payload.muzyka),
        "sceneria": float(payload.sceneria),
    }
    ocena_ogolna = compute_overall_rating(oceny_dict)
    now = datetime.now(timezone.utc)
    komentarz = payload.komentarz.strip()

    db = get_mongo_db()
    db.oceny_komentarze.update_one(
        {"id_movie": movie_id, "id_user": user_id},
        {
            "$set": {
                "id_movie": movie_id,
                "id_user": user_id,
                "username": username,
                "oceny": oceny_dict,
                "ocena_ogolna": ocena_ogolna,
                "komentarz": komentarz,
                "updated_at": now,
            },
            "$setOnInsert": {"created_at": now},
        },
        upsert=True,
    )

    doc = db.oceny_komentarze.find_one({"id_movie": movie_id, "id_user": user_id}, {"_id": 0})

    # Propagate rating edge to Neo4j (best-effort)
    try:
        driver = get_neo4j_driver()
        with driver.session() as session:
            session.run(
                """
                MERGE (u:Uzytkownik {id_user: $id_user})
                MERGE (f:Film {id_movie: $id_movie})
                MERGE (u)-[:OBEJRZAL]->(f)
                MERGE (u)-[r:OCENIL]->(f)
                SET r.ocena = $ocena
                """,
                id_user=user_id,
                id_movie=movie_id,
                ocena=ocena_ogolna,
            )
    except Exception as exc:
        logger.debug("Skipped Neo4j rating sync: %s", exc)

    return RatingItemResponse(
        id_movie=movie_id,
        id_user=user_id,
        username=username,
        oceny=SubcategoryRatings(**oceny_dict),
        ocena_ogolna=ocena_ogolna,
        komentarz=komentarz,
        created_at=doc["created_at"] if doc else now,
        updated_at=now,
    )


def delete_rating(user_id: int, movie_id: int) -> dict:
    db = get_mongo_db()
    res = db.oceny_komentarze.delete_one({"id_movie": movie_id, "id_user": user_id})
    return {"deleted": res.deleted_count > 0, "id_movie": movie_id}


def get_movie_ratings(movie_id: int) -> MovieRatingsSummary:
    db = get_mongo_db()
    docs = list(
        db.oceny_komentarze.find({"id_movie": movie_id}, {"_id": 0}).sort("updated_at", -1)
    )
    items: list[RatingItemResponse] = []
    scores: list[float] = []
    for doc in docs:
        oceny = doc.get("oceny") or {}
        overall = (
            float(doc["ocena_ogolna"])
            if doc.get("ocena_ogolna") is not None
            else compute_overall_rating(oceny)
        )
        scores.append(overall)
        items.append(
            RatingItemResponse(
                id_movie=doc["id_movie"],
                id_user=doc["id_user"],
                username=doc.get("username") or f"Użytkownik #{doc['id_user']}",
                oceny=SubcategoryRatings(
                    postacie=float(oceny.get("postacie", 0)),
                    fabula=float(oceny.get("fabula", 0)),
                    muzyka=float(oceny.get("muzyka", 0)),
                    sceneria=float(oceny.get("sceneria", 0)),
                ),
                ocena_ogolna=overall,
                komentarz=doc.get("komentarz") or "",
                created_at=doc["created_at"],
                updated_at=doc.get("updated_at"),
            )
        )

    avg = round(sum(scores) / len(scores), 1) if scores else None
    return MovieRatingsSummary(
        id_movie=movie_id,
        avg_rating=avg,
        ratings_count=len(items),
        items=items,
    )
