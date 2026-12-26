import logging

from app.db.mongo import get_mongo_db
from app.db.neo4j import get_neo4j_driver
from app.db.postgres import get_pg_connection
from app.schemas.eksploruj import ExploreGraphResponse, GraphEdge, GraphNode, GraphStats
from app.services.oceny_service import get_avg_ratings_map

logger = logging.getLogger("mymovielib.eksploruj")


def sync_graph_to_neo4j() -> None:
    """Sync public movies and anonymous user list relationships (OBEJRZAL / DO_OBEJRZENIA) to Neo4j."""
    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id_movie, title, media_type, release_year
                FROM filmy
                WHERE is_public = TRUE;
                """
            )
            public_movies = cur.fetchall()

            cur.execute(
                """
                SELECT l.id_user, l.id_movie, l.status
                FROM lista_uzytkownika l
                JOIN filmy f ON f.id_movie = l.id_movie
                WHERE f.is_public = TRUE;
                """
            )
            list_rows = cur.fetchall()

    movie_ids = [m["id_movie"] for m in public_movies]
    mongo_by_id: dict[int, dict] = {}
    if movie_ids:
        db = get_mongo_db()
        for doc in db.filmy.find({"id_movie": {"$in": movie_ids}}, {"_id": 0}):
            mongo_by_id[doc["id_movie"]] = doc

    driver = get_neo4j_driver()
    with driver.session() as session:
        for m in public_movies:
            mid = m["id_movie"]
            doc = mongo_by_id.get(mid, {})
            session.run(
                """
                MERGE (f:Film {id_movie: $id_movie})
                SET f.title = $title,
                    f.media_type = $media_type,
                    f.release_year = $release_year,
                    f.is_public = true
                """,
                id_movie=mid,
                title=doc.get("movieTitle") or m["title"],
                media_type=doc.get("mediaType") or m["media_type"],
                release_year=doc.get("releaseYear") or m["release_year"],
            )

        for row in list_rows:
            rel_type = "OBEJRZAL" if row["status"] == "already_watched" else "DO_OBEJRZENIA"
            session.run(
                f"""
                MERGE (u:Uzytkownik {{id_user: $id_user}})
                WITH u
                MATCH (f:Film {{id_movie: $id_movie}})
                MERGE (u)-[:{rel_type}]->(f)
                """,
                id_user=row["id_user"],
                id_movie=row["id_movie"],
            )


def get_explore_graph(*, resync: bool = False, min_pct: float = 1.0) -> ExploreGraphResponse:
    """Build an anonymized title-to-title co-watched graph excluding titles below min_pct% of users."""
    driver = get_neo4j_driver()

    if resync:
        sync_graph_to_neo4j()
    else:
        with driver.session() as session:
            check = session.run(
                "MATCH ()-[r:OBEJRZAL|DO_OBEJRZENIA]->() RETURN count(r) AS c"
            ).single()
            if not check or check["c"] == 0:
                sync_graph_to_neo4j()

    nodes: list[GraphNode] = []
    edges: list[GraphEdge] = []

    with driver.session() as session:
        # Total distinct users participating in lists (denominator for the 5% threshold)
        total_rec = session.run(
            "MATCH (u:Uzytkownik)-[:OBEJRZAL|DO_OBEJRZENIA]->(:Film) RETURN count(DISTINCT u) AS total"
        ).single()
        total_users = int(total_rec["total"]) if total_rec and total_rec["total"] else 0

        film_records = session.run(
            """
            MATCH (f:Film)
            WHERE coalesce(f.is_public, true) = true
            OPTIONAL MATCH (u:Uzytkownik)-[:OBEJRZAL|DO_OBEJRZENIA]->(f)
            RETURN f.id_movie AS id_movie,
                   f.title AS title,
                   f.media_type AS media_type,
                   f.release_year AS release_year,
                   count(DISTINCT u) AS audience_count
            ORDER BY audience_count DESC, id_movie ASC
            LIMIT 100
            """
        )
        raw_rows = [r.data() for r in film_records]

        # Apply the > min_pct% threshold (strictly above 1% by default)
        qualified_rows: list[tuple[dict, float]] = []
        for r in raw_rows:
            if r.get("id_movie") is None:
                continue
            audience = int(r.get("audience_count") or 0)
            pct = round((audience / total_users) * 100.0, 2) if total_users > 0 else 0.0
            if pct > min_pct:
                qualified_rows.append((r, round(pct, 1)))

        movie_ids = [r["id_movie"] for r, _ in qualified_rows]

        mongo_by_id: dict[int, dict] = {}
        if movie_ids:
            db = get_mongo_db()
            for doc in db.filmy.find({"id_movie": {"$in": movie_ids}}, {"_id": 0}):
                mongo_by_id[doc["id_movie"]] = doc

        avg_map = get_avg_ratings_map(movie_ids)

        for r, pct in qualified_rows:
            mid = r["id_movie"]
            doc = mongo_by_id.get(mid, {})
            tags = doc.get("movieTags") or []
            nodes.append(
                GraphNode(
                    id=f"film-{mid}",
                    movie_id=mid,
                    label=doc.get("movieTitle") or r.get("title") or f"Film #{mid}",
                    media_type=doc.get("mediaType") or r.get("media_type") or "FILM",
                    release_year=doc.get("releaseYear") or r.get("release_year"),
                    poster_url=doc.get("posterUrl") or None,
                    avg_rating=avg_map.get(mid),
                    popularity_pct=pct,
                    primary_tag=str(tags[0]).lower() if tags else None,
                )
            )

        # Title-to-title co-watched connections expressed as anonymous percentage strength
        if movie_ids and total_users > 0:
            co_records = session.run(
                """
                MATCH (f1:Film)<-[:OBEJRZAL|DO_OBEJRZENIA]-(u:Uzytkownik)-[:OBEJRZAL|DO_OBEJRZENIA]->(f2:Film)
                WHERE f1.id_movie IN $ids AND f2.id_movie IN $ids AND f1.id_movie < f2.id_movie
                WITH f1, f2, count(DISTINCT u) AS shared
                WHERE shared >= 1
                RETURN f1.id_movie AS m1, f2.id_movie AS m2, shared
                ORDER BY shared DESC
                LIMIT 250
                """,
                ids=movie_ids,
            )
            for r in co_records:
                strength_pct = round((int(r["shared"]) / total_users) * 100.0, 2)
                if strength_pct > min_pct:
                    edges.append(
                        GraphEdge(
                            id=f"co-{r['m1']}-{r['m2']}",
                            source=f"film-{r['m1']}",
                            target=f"film-{r['m2']}",
                            strength=round(strength_pct, 1),
                        )
                    )

    stats = GraphStats(
        films=len(nodes),
        co_watched_links=len(edges),
        min_threshold_pct=min_pct,
    )
    return ExploreGraphResponse(nodes=nodes, edges=edges, stats=stats)
