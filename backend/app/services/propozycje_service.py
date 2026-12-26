import json
import logging

from fastapi import HTTPException, status

from app.db.mongo import get_mongo_db
from app.db.neo4j import get_neo4j_driver
from app.db.postgres import get_pg_connection
from app.schemas.auth import UserPublic
from app.schemas.propozycje import (
    ChatMessageItem,
    ProposalDetailResponse,
    ProposalItem,
    ProposalPayload,
    ProposalStatus,
)

logger = logging.getLogger("mymovielib.propozycje")


def ensure_proposals_schema() -> None:
    """Safely migrate existing PostgreSQL tables to support private/public movies and proposal chat."""
    try:
        with get_pg_connection(connect_timeout=3) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "ALTER TABLE filmy ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT TRUE;"
                )
                cur.execute(
                    "ALTER TABLE filmy ADD COLUMN IF NOT EXISTS created_by INT REFERENCES uzytkownicy(id_user) ON DELETE SET NULL;"
                )
                cur.execute(
                    "ALTER TABLE propozycje_filmu ADD COLUMN IF NOT EXISTS id_movie INT REFERENCES filmy(id_movie) ON DELETE SET NULL;"
                )
                cur.execute(
                    "ALTER TABLE propozycje_filmu ADD COLUMN IF NOT EXISTS poster_url TEXT;"
                )
                cur.execute(
                    "ALTER TABLE propozycje_filmu ADD COLUMN IF NOT EXISTS cast_members JSONB NOT NULL DEFAULT '[]'::jsonb;"
                )
                cur.execute(
                    "ALTER TABLE propozycje_filmu ADD COLUMN IF NOT EXISTS tags JSONB NOT NULL DEFAULT '[]'::jsonb;"
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS propozycje_wiadomosci (
                        id_message    SERIAL PRIMARY KEY,
                        id_propozycji INT         NOT NULL REFERENCES propozycje_filmu(id_propozycji) ON DELETE CASCADE,
                        sender_id     INT         NOT NULL REFERENCES uzytkownicy(id_user) ON DELETE CASCADE,
                        sender_role   VARCHAR(16) NOT NULL CHECK (sender_role IN ('USER', 'ADMIN')),
                        message       TEXT        NOT NULL,
                        created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
                    );
                    """
                )
            conn.commit()
    except Exception as exc:
        logger.warning("Could not ensure proposals schema on startup: %s", exc)


def _clean_list(items: list[str]) -> list[str]:
    return [item.strip() for item in items if item and item.strip()]


def _upsert_mongo_movie(
    movie_id: int,
    payload: ProposalPayload,
    *,
    is_public: bool,
    created_by: int,
    proposal_id: int,
    proposal_status: ProposalStatus,
) -> None:
    db = get_mongo_db()
    doc: dict = {
        "id_movie": movie_id,
        "movieTitle": payload.title.strip(),
        "mediaType": payload.media_type,
        "description": payload.description.strip(),
        "movieTags": _clean_list(payload.tags),
        "cast": _clean_list(payload.cast),
        "is_public": is_public,
        "created_by": created_by,
        "id_propozycji": proposal_id,
        "proposal_status": proposal_status,
    }
    if payload.release_year is not None:
        doc["releaseYear"] = int(payload.release_year)
    if payload.poster_url.strip():
        doc["posterUrl"] = payload.poster_url.strip()

    update_ops: dict = {"$set": doc}
    unset_fields: dict = {}
    if payload.release_year is None:
        unset_fields["releaseYear"] = ""
    if not payload.poster_url.strip():
        unset_fields["posterUrl"] = ""
    if unset_fields:
        update_ops["$unset"] = unset_fields

    db.filmy.update_one({"id_movie": movie_id}, update_ops, upsert=True)


def _sync_movie_to_neo4j(movie_id: int, payload: ProposalPayload) -> None:
    try:
        driver = get_neo4j_driver()
        with driver.session() as session:
            session.run(
                "MERGE (f:Film {id_movie: $id_movie}) SET f.title = $title, f.media_type = $media_type",
                id_movie=movie_id,
                title=payload.title.strip(),
                media_type=payload.media_type,
            )
            for tag in _clean_list(payload.tags):
                session.run(
                    """
                    MERGE (f:Film {id_movie: $id_movie})
                    MERGE (t:Tag {name: $tag})
                    MERGE (f)-[:MA_TAG]->(t)
                    """,
                    id_movie=movie_id,
                    tag=tag,
                )
    except Exception as exc:
        logger.debug("Skipped Neo4j sync for approved movie %s: %s", movie_id, exc)


def _row_to_proposal_item(row: dict) -> ProposalItem:
    return ProposalItem(
        id_propozycji=row["id_propozycji"],
        id_user=row["id_user"],
        author_username=row["author_username"],
        id_movie=row.get("id_movie"),
        title=row["title"],
        media_type=row["media_type"],
        release_year=row.get("release_year"),
        description=row.get("description") or "",
        poster_url=row.get("poster_url") or "",
        cast=list(row.get("cast_members") or []),
        tags=list(row.get("tags") or []),
        status=row["status"],
        is_public=bool(row.get("is_public", row["status"] == "APPROVED")),
        messages_count=int(row.get("messages_count") or 0),
        created_at=row["created_at"],
        reviewed_at=row.get("reviewed_at"),
    )


def create_proposal(user: UserPublic, payload: ProposalPayload) -> ProposalDetailResponse:
    title = payload.title.strip()
    cast_clean = _clean_list(payload.cast)
    tags_clean = _clean_list(payload.tags)

    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            # 1. Create private movie entry (is_public = FALSE, visible only to author & admins)
            cur.execute(
                """
                INSERT INTO filmy (title, media_type, release_year, is_public, created_by)
                VALUES (%s, %s, %s, FALSE, %s)
                RETURNING id_movie;
                """,
                (title, payload.media_type, payload.release_year, user.id_user),
            )
            movie_id = cur.fetchone()["id_movie"]

            # 2. Create proposal record linked to the private movie
            cur.execute(
                """
                INSERT INTO propozycje_filmu
                    (id_user, id_movie, title, media_type, release_year, description, poster_url, cast_members, tags, status)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s::jsonb, 'PENDING')
                RETURNING id_propozycji;
                """,
                (
                    user.id_user,
                    movie_id,
                    title,
                    payload.media_type,
                    payload.release_year,
                    payload.description.strip(),
                    payload.poster_url.strip(),
                    json.dumps(cast_clean),
                    json.dumps(tags_clean),
                ),
            )
            proposal_id = cur.fetchone()["id_propozycji"]
            conn.commit()

    # 3. Mirror full private document to MongoDB
    _upsert_mongo_movie(
        movie_id,
        payload,
        is_public=False,
        created_by=user.id_user,
        proposal_id=proposal_id,
        proposal_status="PENDING",
    )

    return get_proposal_detail(proposal_id, user)


def list_proposals_for_user(user_id: int) -> list[ProposalItem]:
    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT
                    p.*,
                    u.username AS author_username,
                    COALESCE(f.is_public, FALSE) AS is_public,
                    (SELECT COUNT(*) FROM propozycje_wiadomosci w WHERE w.id_propozycji = p.id_propozycji) AS messages_count
                FROM propozycje_filmu p
                JOIN uzytkownicy u ON u.id_user = p.id_user
                LEFT JOIN filmy f ON f.id_movie = p.id_movie
                WHERE p.id_user = %s
                ORDER BY p.created_at DESC;
                """,
                (user_id,),
            )
            rows = cur.fetchall()
    return [_row_to_proposal_item(r) for r in rows]


def list_proposals_for_admin(status_filter: str | None = None) -> list[ProposalItem]:
    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            if status_filter and status_filter in ("PENDING", "APPROVED", "REJECTED"):
                cur.execute(
                    """
                    SELECT
                        p.*,
                        u.username AS author_username,
                        COALESCE(f.is_public, FALSE) AS is_public,
                        (SELECT COUNT(*) FROM propozycje_wiadomosci w WHERE w.id_propozycji = p.id_propozycji) AS messages_count
                    FROM propozycje_filmu p
                    JOIN uzytkownicy u ON u.id_user = p.id_user
                    LEFT JOIN filmy f ON f.id_movie = p.id_movie
                    WHERE p.status = %s
                    ORDER BY p.created_at DESC;
                    """,
                    (status_filter,),
                )
            else:
                cur.execute(
                    """
                    SELECT
                        p.*,
                        u.username AS author_username,
                        COALESCE(f.is_public, FALSE) AS is_public,
                        (SELECT COUNT(*) FROM propozycje_wiadomosci w WHERE w.id_propozycji = p.id_propozycji) AS messages_count
                    FROM propozycje_filmu p
                    JOIN uzytkownicy u ON u.id_user = p.id_user
                    LEFT JOIN filmy f ON f.id_movie = p.id_movie
                    ORDER BY
                        CASE p.status WHEN 'PENDING' THEN 0 WHEN 'REJECTED' THEN 1 ELSE 2 END,
                        p.created_at DESC;
                    """
                )
            rows = cur.fetchall()
    return [_row_to_proposal_item(r) for r in rows]


def get_proposal_detail(proposal_id: int, current_user: UserPublic) -> ProposalDetailResponse:
    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT
                    p.*,
                    u.username AS author_username,
                    COALESCE(f.is_public, FALSE) AS is_public,
                    (SELECT COUNT(*) FROM propozycje_wiadomosci w WHERE w.id_propozycji = p.id_propozycji) AS messages_count
                FROM propozycje_filmu p
                JOIN uzytkownicy u ON u.id_user = p.id_user
                LEFT JOIN filmy f ON f.id_movie = p.id_movie
                WHERE p.id_propozycji = %s;
                """,
                (proposal_id,),
            )
            row = cur.fetchone()
            if not row:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Propozycja nie istnieje.")

            if current_user.role != "ADMIN" and row["id_user"] != current_user.id_user:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Brak dostępu do tej propozycji.")

            cur.execute(
                """
                SELECT
                    w.id_message,
                    w.id_propozycji,
                    w.sender_id,
                    u.username AS sender_username,
                    w.sender_role,
                    w.message,
                    w.created_at
                FROM propozycje_wiadomosci w
                JOIN uzytkownicy u ON u.id_user = w.sender_id
                WHERE w.id_propozycji = %s
                ORDER BY w.created_at ASC;
                """,
                (proposal_id,),
            )
            msg_rows = cur.fetchall()

    item = _row_to_proposal_item(row)
    messages = [ChatMessageItem(**m) for m in msg_rows]
    return ProposalDetailResponse(**item.model_dump(), messages=messages)


def update_proposal(
    proposal_id: int,
    current_user: UserPublic,
    payload: ProposalPayload,
    resubmit: bool = False,
) -> ProposalDetailResponse:
    existing = get_proposal_detail(proposal_id, current_user)
    cast_clean = _clean_list(payload.cast)
    tags_clean = _clean_list(payload.tags)

    new_status = existing.status
    if resubmit and existing.status == "REJECTED":
        new_status = "PENDING"

    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE propozycje_filmu
                SET title = %s,
                    media_type = %s,
                    release_year = %s,
                    description = %s,
                    poster_url = %s,
                    cast_members = %s::jsonb,
                    tags = %s::jsonb,
                    status = %s
                WHERE id_propozycji = %s;
                """,
                (
                    payload.title.strip(),
                    payload.media_type,
                    payload.release_year,
                    payload.description.strip(),
                    payload.poster_url.strip(),
                    json.dumps(cast_clean),
                    json.dumps(tags_clean),
                    new_status,
                    proposal_id,
                ),
            )
            if existing.id_movie:
                cur.execute(
                    """
                    UPDATE filmy
                    SET title = %s, media_type = %s, release_year = %s
                    WHERE id_movie = %s;
                    """,
                    (payload.title.strip(), payload.media_type, payload.release_year, existing.id_movie),
                )
            if resubmit and existing.status == "REJECTED":
                cur.execute(
                    """
                    INSERT INTO propozycje_wiadomosci (id_propozycji, sender_id, sender_role, message)
                    VALUES (%s, %s, %s, %s);
                    """,
                    (
                        proposal_id,
                        current_user.id_user,
                        current_user.role,
                        "Zaktualizowałem dane pozycji i wysyłam ponownie do weryfikacji.",
                    ),
                )
            conn.commit()

    if existing.id_movie:
        _upsert_mongo_movie(
            existing.id_movie,
            payload,
            is_public=existing.is_public,
            created_by=existing.id_user,
            proposal_id=proposal_id,
            proposal_status=new_status,
        )

    return get_proposal_detail(proposal_id, current_user)


def approve_proposal(
    proposal_id: int,
    admin_user: UserPublic,
    note: str = "",
    updated_payload: ProposalPayload | None = None,
) -> ProposalDetailResponse:
    existing = get_proposal_detail(proposal_id, admin_user)
    effective_payload = updated_payload or ProposalPayload(
        title=existing.title,
        media_type=existing.media_type,
        release_year=existing.release_year,
        description=existing.description,
        poster_url=existing.poster_url,
        cast=existing.cast,
        tags=existing.tags,
    )
    cast_clean = _clean_list(effective_payload.cast)
    tags_clean = _clean_list(effective_payload.tags)

    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            movie_id = existing.id_movie
            if movie_id is None:
                cur.execute(
                    """
                    INSERT INTO filmy (title, media_type, release_year, is_public, created_by)
                    VALUES (%s, %s, %s, TRUE, %s)
                    RETURNING id_movie;
                    """,
                    (
                        effective_payload.title.strip(),
                        effective_payload.media_type,
                        effective_payload.release_year,
                        existing.id_user,
                    ),
                )
                movie_id = cur.fetchone()["id_movie"]
            else:
                cur.execute(
                    """
                    UPDATE filmy
                    SET title = %s, media_type = %s, release_year = %s, is_public = TRUE
                    WHERE id_movie = %s;
                    """,
                    (
                        effective_payload.title.strip(),
                        effective_payload.media_type,
                        effective_payload.release_year,
                        movie_id,
                    ),
                )

            cur.execute(
                """
                UPDATE propozycje_filmu
                SET id_movie = %s,
                    title = %s,
                    media_type = %s,
                    release_year = %s,
                    description = %s,
                    poster_url = %s,
                    cast_members = %s::jsonb,
                    tags = %s::jsonb,
                    status = 'APPROVED',
                    reviewed_at = NOW()
                WHERE id_propozycji = %s;
                """,
                (
                    movie_id,
                    effective_payload.title.strip(),
                    effective_payload.media_type,
                    effective_payload.release_year,
                    effective_payload.description.strip(),
                    effective_payload.poster_url.strip(),
                    json.dumps(cast_clean),
                    json.dumps(tags_clean),
                    proposal_id,
                ),
            )

            chat_text = (
                f"Zatwierdzono i opublikowano dla wszystkich użytkowników. {note.strip()}".strip()
                if note.strip()
                else "Propozycja została zatwierdzona i opublikowana dla wszystkich użytkowników."
            )
            cur.execute(
                """
                INSERT INTO propozycje_wiadomosci (id_propozycji, sender_id, sender_role, message)
                VALUES (%s, %s, 'ADMIN', %s);
                """,
                (proposal_id, admin_user.id_user, chat_text),
            )
            conn.commit()

    _upsert_mongo_movie(
        movie_id,
        effective_payload,
        is_public=True,
        created_by=existing.id_user,
        proposal_id=proposal_id,
        proposal_status="APPROVED",
    )
    _sync_movie_to_neo4j(movie_id, effective_payload)

    return get_proposal_detail(proposal_id, admin_user)


def reject_proposal(
    proposal_id: int,
    admin_user: UserPublic,
    reason: str,
) -> ProposalDetailResponse:
    existing = get_proposal_detail(proposal_id, admin_user)

    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE propozycje_filmu
                SET status = 'REJECTED', reviewed_at = NOW()
                WHERE id_propozycji = %s;
                """,
                (proposal_id,),
            )
            if existing.id_movie:
                cur.execute(
                    "UPDATE filmy SET is_public = FALSE WHERE id_movie = %s;",
                    (existing.id_movie,),
                )
            cur.execute(
                """
                INSERT INTO propozycje_wiadomosci (id_propozycji, sender_id, sender_role, message)
                VALUES (%s, %s, 'ADMIN', %s);
                """,
                (proposal_id, admin_user.id_user, f"Odrzucono: {reason.strip()}"),
            )
            conn.commit()

    if existing.id_movie:
        db = get_mongo_db()
        db.filmy.update_one(
            {"id_movie": existing.id_movie},
            {"$set": {"is_public": False, "proposal_status": "REJECTED"}},
        )

    return get_proposal_detail(proposal_id, admin_user)


def add_proposal_message(
    proposal_id: int,
    current_user: UserPublic,
    message: str,
) -> ChatMessageItem:
    # Verify access (author or admin)
    get_proposal_detail(proposal_id, current_user)

    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO propozycje_wiadomosci (id_propozycji, sender_id, sender_role, message)
                VALUES (%s, %s, %s, %s)
                RETURNING id_message, id_propozycji, sender_id, sender_role, message, created_at;
                """,
                (proposal_id, current_user.id_user, current_user.role, message.strip()),
            )
            row = cur.fetchone()
            conn.commit()

    return ChatMessageItem(
        id_message=row["id_message"],
        id_propozycji=row["id_propozycji"],
        sender_id=row["sender_id"],
        sender_username=current_user.username,
        sender_role=row["sender_role"],
        message=row["message"],
        created_at=row["created_at"],
    )
