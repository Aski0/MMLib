"""Load catalog.json and synthetic_activity.json consistently into PostgreSQL, MongoDB, and Neo4j.

Usage:
    backend\\.venv\\Scripts\\python.exe scripts/seed_data/load_databases.py
    backend\\.venv\\Scripts\\python.exe scripts/seed_data/load_databases.py --reset
"""

from __future__ import annotations

import argparse
from datetime import datetime
import json
from pathlib import Path
import sys

ROOT_DIR = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT_DIR / "backend"))

from app.db.mongo import get_mongo_db  # noqa: E402
from app.db.neo4j import get_neo4j_driver  # noqa: E402
from app.db.postgres import get_pg_connection  # noqa: E402
from app.services.auth_service import ensure_auth_schema  # noqa: E402
from app.services.oceny_service import ensure_mongo_ratings_schema  # noqa: E402
from app.services.propozycje_service import ensure_proposals_schema  # noqa: E402

DATA_DIR = Path(__file__).resolve().parent / "data"
CATALOG_FILE = DATA_DIR / "catalog.json"
ACTIVITY_FILE = DATA_DIR / "synthetic_activity.json"


def reset_all_databases() -> None:
    print("Czyszczenie istniejących danych testowych w PostgreSQL, MongoDB i Neo4j...")
    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                TRUNCATE TABLE
                    propozycje_wiadomosci,
                    propozycje_filmu,
                    lista_uzytkownika,
                    outbox_events,
                    filmy
                RESTART IDENTITY CASCADE;
                """
            )
            # Keep non-demo real accounts intact, only remove synthetic demo accounts
            cur.execute("DELETE FROM uzytkownicy WHERE email LIKE '%@mymovielib.local';")
            conn.commit()

    mongo_db = get_mongo_db()
    mongo_db.filmy.delete_many({})
    mongo_db.oceny_komentarze.delete_many({})

    driver = get_neo4j_driver()
    with driver.session() as session:
        session.run("MATCH (n) DETACH DELETE n")


def main() -> None:
    parser = argparse.ArgumentParser(description="Załaduj dane z JSON do PostgreSQL, MongoDB i Neo4j.")
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Wyczyść wcześniejsze filmy/oceny/graf i konta demo przed załadowaniem (zachowuje Twoje prywatne konto)",
    )
    args = parser.parse_args()

    if not CATALOG_FILE.exists() or not ACTIVITY_FILE.exists():
        raise SystemExit(
            "Brak plików danych. Uruchom najpierw fetch_catalog.py oraz generate_users_activity.py."
        )

    ensure_auth_schema()
    ensure_mongo_ratings_schema()
    ensure_proposals_schema()

    if args.reset:
        reset_all_databases()

    catalog: list[dict] = json.loads(CATALOG_FILE.read_text(encoding="utf-8"))
    activity: dict = json.loads(ACTIVITY_FILE.read_text(encoding="utf-8"))

    user_id_map: dict[int, int] = {}
    movie_id_map: dict[int, int] = {}

    print("1/3 Ładowanie do PostgreSQL...")
    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            for u in activity["users"]:
                cur.execute(
                    """
                    INSERT INTO uzytkownicy (username, email, password_hash, role, auth_provider)
                    VALUES (%s, %s, %s, %s, 'LOCAL')
                    ON CONFLICT (email) DO UPDATE SET username = EXCLUDED.username
                    RETURNING id_user;
                    """,
                    (u["username"], u["email"], u["password_hash"], u["role"]),
                )
                user_id_map[u["temp_id"]] = cur.fetchone()["id_user"]

            for idx, m in enumerate(catalog):
                cur.execute(
                    """
                    INSERT INTO filmy (title, media_type, release_year, is_public)
                    VALUES (%s, %s, %s, TRUE)
                    RETURNING id_movie;
                    """,
                    (m["title"], m["media_type"], m.get("release_year")),
                )
                movie_id_map[idx] = cur.fetchone()["id_movie"]

            for entry in activity["list_entries"]:
                uid = user_id_map[entry["user_temp_id"]]
                mid = movie_id_map[entry["movie_idx"]]
                cur.execute(
                    """
                    INSERT INTO lista_uzytkownika (id_user, id_movie, status, updated_at)
                    VALUES (%s, %s, %s, %s)
                    ON CONFLICT (id_user, id_movie) DO UPDATE SET status = EXCLUDED.status;
                    """,
                    (uid, mid, entry["status"], entry["updated_at"]),
                )
            conn.commit()

    print("2/3 Ładowanie do MongoDB...")
    mongo_db = get_mongo_db()
    for idx, m in enumerate(catalog):
        mid = movie_id_map[idx]
        doc: dict = {
            "id_movie": mid,
            "movieTitle": m["title"],
            "mediaType": m["media_type"],
            "description": m.get("description") or "",
            "movieTags": m.get("tags") or [],
            "cast": m.get("cast") or [],
            "is_public": True,
        }
        if m.get("release_year") is not None:
            doc["releaseYear"] = int(m["release_year"])
        if m.get("poster_url"):
            doc["posterUrl"] = m["poster_url"]

        mongo_db.filmy.update_one({"id_movie": mid}, {"$set": doc}, upsert=True)

    for r in activity["ratings"]:
        uid = user_id_map[r["user_temp_id"]]
        mid = movie_id_map[r["movie_idx"]]
        dt = datetime.fromisoformat(r["created_at"])
        mongo_db.oceny_komentarze.update_one(
            {"id_movie": mid, "id_user": uid},
            {
                "$set": {
                    "id_movie": mid,
                    "id_user": uid,
                    "username": r["username"],
                    "oceny": r["oceny"],
                    "ocena_ogolna": r["ocena_ogolna"],
                    "komentarz": r.get("komentarz") or "",
                    "created_at": dt,
                    "updated_at": dt,
                }
            },
            upsert=True,
        )

    print("3/3 Ładowanie grafu do Neo4j...")
    driver = get_neo4j_driver()
    with driver.session() as session:
        for idx, m in enumerate(catalog):
            mid = movie_id_map[idx]
            session.run(
                """
                MERGE (f:Film {id_movie: $id_movie})
                SET f.title = $title,
                    f.media_type = $media_type,
                    f.release_year = $release_year,
                    f.is_public = true
                """,
                id_movie=mid,
                title=m["title"],
                media_type=m["media_type"],
                release_year=m.get("release_year"),
            )
            for tag in m.get("tags") or []:
                session.run(
                    """
                    MATCH (f:Film {id_movie: $id_movie})
                    MERGE (t:Tag {name: $tag})
                    MERGE (f)-[:MA_TAG]->(t)
                    """,
                    id_movie=mid,
                    tag=tag,
                )

        for entry in activity["list_entries"]:
            uid = user_id_map[entry["user_temp_id"]]
            mid = movie_id_map[entry["movie_idx"]]
            rel = "OBEJRZAL" if entry["status"] == "already_watched" else "DO_OBEJRZENIA"
            session.run(
                f"""
                MERGE (u:Uzytkownik {{id_user: $id_user}})
                WITH u
                MATCH (f:Film {{id_movie: $id_movie}})
                MERGE (u)-[:{rel}]->(f)
                """,
                id_user=uid,
                id_movie=mid,
            )

    print(
        f"Gotowe! Załadowano {len(catalog)} produkcji, {len(user_id_map)} użytkowników demo, "
        f"{len(activity['list_entries'])} pozycji na listach i {len(activity['ratings'])} ocen."
    )


if __name__ == "__main__":
    main()
