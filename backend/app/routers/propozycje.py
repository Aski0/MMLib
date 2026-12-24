from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.db.postgres import get_pg_connection

router = APIRouter()


class ProposalCreate(BaseModel):
    id_user: int
    title: str = Field(..., min_length=1, max_length=255)
    media_type: Literal["FILM", "SERIAL", "ANIME", "DOKUMENT"]
    release_year: int | None = Field(default=None, ge=1888, le=2100)
    description: str | None = None


@router.get("/")
def list_proposals():
    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id_propozycji, id_user, title, media_type, release_year, description, status, created_at
                FROM propozycje_filmu
                ORDER BY created_at DESC;
                """
            )
            return {"items": cur.fetchall()}


@router.post("/", status_code=201)
def create_proposal(payload: ProposalCreate):
    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO propozycje_filmu (id_user, title, media_type, release_year, description)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING id_propozycji, status, created_at;
                """,
                (
                    payload.id_user,
                    payload.title,
                    payload.media_type,
                    payload.release_year,
                    payload.description,
                ),
            )
            created = cur.fetchone()
            conn.commit()
            return created
