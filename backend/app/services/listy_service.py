from fastapi import HTTPException, status

from app.db.mongo import get_mongo_db
from app.db.postgres import get_pg_connection
from app.schemas.listy import ListStatus, UserListMovieItem, UserListsResponse, UserRatingSummary
from app.services.oceny_service import get_avg_ratings_map, get_user_ratings_map


def get_user_lists(user_id: int) -> UserListsResponse:
    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT l.id_movie, f.title, f.media_type, f.release_year, l.status, l.updated_at
                FROM lista_uzytkownika l
                JOIN filmy f ON f.id_movie = l.id_movie
                WHERE l.id_user = %s
                ORDER BY l.updated_at DESC;
                """,
                (user_id,),
            )
            pg_rows = cur.fetchall()

    movie_ids = [row["id_movie"] for row in pg_rows]
    mongo_by_id: dict[int, dict] = {}
    if movie_ids:
        db = get_mongo_db()
        for doc in db.filmy.find({"id_movie": {"$in": movie_ids}}, {"_id": 0}):
            mongo_by_id[doc["id_movie"]] = doc

    avg_map = get_avg_ratings_map(movie_ids)
    user_ratings_map = get_user_ratings_map(user_id, movie_ids)

    to_watch: list[UserListMovieItem] = []
    already_watched: list[UserListMovieItem] = []

    for row in pg_rows:
        mid = row["id_movie"]
        doc = mongo_by_id.get(mid, {})
        ur = user_ratings_map.get(mid)
        item = UserListMovieItem(
            id_movie=mid,
            movieTitle=doc.get("movieTitle") or row["title"],
            mediaType=doc.get("mediaType") or row["media_type"],
            releaseYear=doc.get("releaseYear") or row["release_year"],
            description=doc.get("description"),
            posterUrl=doc.get("posterUrl"),
            movieTags=doc.get("movieTags") or [],
            cast=doc.get("cast") or [],
            avg_rating=avg_map.get(mid),
            list_status=row["status"],
            user_rating=UserRatingSummary(**ur) if ur else None,
            updated_at=row["updated_at"],
        )
        if row["status"] == "to_watch":
            to_watch.append(item)
        else:
            already_watched.append(item)

    return UserListsResponse(
        to_watch=to_watch,
        already_watched=already_watched,
        counts={"to_watch": len(to_watch), "already_watched": len(already_watched)},
    )


def upsert_user_list_item(user_id: int, movie_id: int, list_status: ListStatus) -> dict:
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
                VALUES (%s, %s, %s, NOW())
                ON CONFLICT (id_user, id_movie)
                DO UPDATE SET status = EXCLUDED.status, updated_at = NOW()
                RETURNING id_user, id_movie, status, updated_at;
                """,
                (user_id, movie_id, list_status),
            )
            row = cur.fetchone()
            conn.commit()
    return row


def remove_user_list_item(user_id: int, movie_id: int) -> dict:
    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                DELETE FROM lista_uzytkownika
                WHERE id_user = %s AND id_movie = %s
                RETURNING id_movie;
                """,
                (user_id, movie_id),
            )
            deleted = cur.fetchone() is not None
            conn.commit()
    return {"deleted": deleted, "id_movie": movie_id}
