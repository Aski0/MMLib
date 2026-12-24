import asyncio
import logging

from app.db.mongo import get_mongo_db
from app.db.neo4j import get_neo4j_driver
from app.db.postgres import get_pg_connection

logger = logging.getLogger("mymovielib.outbox")


def process_outbox_batch(batch_size: int = 20) -> int:
    """Process unprocessed events from PostgreSQL outbox_events and propagate to MongoDB and Neo4j."""
    processed_count = 0
    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id_event, aggregate_type, aggregate_id, event_type, payload
                FROM outbox_events
                WHERE processed = FALSE
                ORDER BY id_event ASC
                LIMIT %s
                FOR UPDATE SKIP LOCKED;
                """,
                (batch_size,),
            )
            events = cur.fetchall()
            if not events:
                return 0

            mongo_db = get_mongo_db()
            neo4j_driver = get_neo4j_driver()

            for event in events:
                event_type = event["event_type"]
                payload = event["payload"]

                if event_type == "MOVIE_CREATED":
                    mongo_db.filmy.update_one(
                        {"id_movie": payload["id_movie"]},
                        {
                            "$setOnInsert": {
                                "id_movie": payload["id_movie"],
                                "movieTitle": payload["title"],
                                "mediaType": payload["media_type"],
                                "releaseYear": payload.get("release_year"),
                                "description": payload.get("description") or "",
                                "movieTags": [],
                                "cast": [],
                            }
                        },
                        upsert=True,
                    )
                    with neo4j_driver.session() as session:
                        session.run(
                            "MERGE (f:Film {id_movie: $id_movie}) SET f.title = $title, f.media_type = $media_type",
                            id_movie=payload["id_movie"],
                            title=payload["title"],
                            media_type=payload["media_type"],
                        )

                elif event_type == "USER_LIST_UPSERTED" and payload.get("status") == "already_watched":
                    with neo4j_driver.session() as session:
                        session.run(
                            """
                            MERGE (u:Uzytkownik {id_user: $id_user})
                            MERGE (f:Film {id_movie: $id_movie})
                            MERGE (u)-[:OBEJRZAL]->(f)
                            """,
                            id_user=payload["id_user"],
                            id_movie=payload["id_movie"],
                        )

                cur.execute(
                    "UPDATE outbox_events SET processed = TRUE, processed_at = NOW() WHERE id_event = %s;",
                    (event["id_event"],),
                )
                processed_count += 1

            conn.commit()
    return processed_count


async def run_outbox_worker(poll_interval_seconds: float = 5.0) -> None:
    """Background polling loop for outbox synchronization."""
    while True:
        try:
            count = await asyncio.to_thread(process_outbox_batch)
            if count > 0:
                logger.info("Synchronized %d outbox event(s).", count)
        except Exception as exc:
            logger.debug("Outbox sync skipped (databases may not be ready yet): %s", exc)
        await asyncio.sleep(poll_interval_seconds)
