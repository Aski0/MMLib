"""Consistent test data generator (Faker) across PostgreSQL, MongoDB, and Neo4j."""

from datetime import datetime, timezone
from pathlib import Path
import random
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))

from faker import Faker

from app.db.mongo import get_mongo_db
from app.db.neo4j import get_neo4j_driver
from app.db.postgres import get_pg_connection

fake = Faker("pl_PL")
MEDIA_TYPES = ["FILM", "SERIAL", "ANIME", "DOKUMENT"]
SAMPLE_TAGS = ["sci-fi", "dramat", "akcja", "fantasy", "komedia", "thriller", "animacja", "kryminał"]


def seed(users_count: int = 5, movies_count: int = 10) -> None:
    user_ids: list[int] = []
    movies: list[dict] = []

    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            for idx in range(users_count):
                username = f"user_{idx + 1}_{fake.user_name()}"[:60]
                email = f"user_{idx + 1}_{fake.email()}"
                role = "ADMIN" if idx == 0 else "USER"
                cur.execute(
                    """
                    INSERT INTO uzytkownicy (username, email, password_hash, role)
                    VALUES (%s, %s, %s, %s)
                    ON CONFLICT (email) DO NOTHING
                    RETURNING id_user;
                    """,
                    (username, email, "hashed_demo_password", role),
                )
                row = cur.fetchone()
                if row:
                    user_ids.append(row["id_user"])

            for _ in range(movies_count):
                title = fake.sentence(nb_words=3).rstrip(".")
                media_type = random.choice(MEDIA_TYPES)
                release_year = random.randint(1985, 2026)
                cur.execute(
                    """
                    INSERT INTO filmy (title, media_type, release_year)
                    VALUES (%s, %s, %s)
                    RETURNING id_movie;
                    """,
                    (title, media_type, release_year),
                )
                movie_id = cur.fetchone()["id_movie"]
                movies.append(
                    {
                        "id_movie": movie_id,
                        "movieTitle": title,
                        "mediaType": media_type,
                        "releaseYear": release_year,
                        "description": fake.paragraph(nb_sentences=3),
                        "movieTags": random.sample(SAMPLE_TAGS, k=3),
                        "cast": [fake.name() for _ in range(3)],
                    }
                )

            for uid in user_ids:
                for movie in random.sample(movies, k=min(4, len(movies))):
                    status = random.choice(["to_watch", "already_watched"])
                    cur.execute(
                        """
                        INSERT INTO lista_uzytkownika (id_user, id_movie, status)
                        VALUES (%s, %s, %s)
                        ON CONFLICT (id_user, id_movie) DO NOTHING;
                        """,
                        (uid, movie["id_movie"], status),
                    )
            conn.commit()

    mongo_db = get_mongo_db()
    for movie in movies:
        mongo_db.filmy.update_one(
            {"id_movie": movie["id_movie"]},
            {"$set": movie},
            upsert=True,
        )
        for uid in random.sample(user_ids, k=min(2, len(user_ids))):
            mongo_db.oceny_komentarze.update_one(
                {"id_movie": movie["id_movie"], "id_user": uid},
                {
                    "$set": {
                        "id_movie": movie["id_movie"],
                        "id_user": uid,
                        "oceny": {
                            "postacie": random.randint(5, 10),
                            "fabula": random.randint(5, 10),
                            "muzyka": random.randint(5, 10),
                            "sceneria": random.randint(5, 10),
                        },
                        "komentarz": fake.sentence(nb_words=10),
                        "created_at": datetime.now(timezone.utc),
                    }
                },
                upsert=True,
            )

    neo4j_driver = get_neo4j_driver()
    with neo4j_driver.session() as session:
        for uid in user_ids:
            session.run("MERGE (:Uzytkownik {id_user: $id_user})", id_user=uid)
        for movie in movies:
            session.run(
                "MERGE (f:Film {id_movie: $id_movie}) SET f.title = $title, f.media_type = $media_type",
                id_movie=movie["id_movie"],
                title=movie["movieTitle"],
                media_type=movie["mediaType"],
            )
            for tag in movie["movieTags"]:
                session.run(
                    """
                    MERGE (f:Film {id_movie: $id_movie})
                    MERGE (t:Tag {name: $tag})
                    MERGE (f)-[:MA_TAG]->(t)
                    """,
                    id_movie=movie["id_movie"],
                    tag=tag,
                )

    print(f"Seeded {len(user_ids)} users and {len(movies)} movies across PostgreSQL, MongoDB, and Neo4j.")


if __name__ == "__main__":
    seed()
