import json
import logging
import re
import secrets
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import urlopen

from fastapi import HTTPException, status

from app.config import settings
from app.core.security import create_access_token, hash_password, verify_password
from app.db.neo4j import get_neo4j_driver
from app.db.postgres import get_pg_connection
from app.schemas.auth import AuthResponse, GoogleAuthRequest, LoginRequest, RegisterRequest, UserPublic

logger = logging.getLogger("mymovielib.auth")
EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def ensure_auth_schema() -> None:
    """Safely add Google OAuth columns to existing PostgreSQL uzytkownicy table."""
    try:
        with get_pg_connection(connect_timeout=3) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    ALTER TABLE uzytkownicy
                    ADD COLUMN IF NOT EXISTS auth_provider VARCHAR(32) NOT NULL DEFAULT 'LOCAL';
                    """
                )
                cur.execute(
                    """
                    ALTER TABLE uzytkownicy
                    ADD COLUMN IF NOT EXISTS google_sub VARCHAR(255) UNIQUE;
                    """
                )
            conn.commit()
    except Exception as exc:
        logger.warning("Could not ensure auth schema on startup (DB may still be booting): %s", exc)


def _sync_user_to_neo4j(user_id: int, username: str) -> None:
    try:
        driver = get_neo4j_driver()
        with driver.session() as session:
            session.run(
                "MERGE (u:Uzytkownik {id_user: $id_user}) SET u.username = $username",
                id_user=user_id,
                username=username,
            )
    except Exception as exc:
        logger.debug("Deferred Neo4j user sync for user %s: %s", user_id, exc)


def _build_auth_response(user_row: dict) -> AuthResponse:
    user = UserPublic(
        id_user=user_row["id_user"],
        username=user_row["username"],
        email=user_row["email"],
        role=user_row["role"],
        auth_provider=user_row.get("auth_provider") or "LOCAL",
        created_at=user_row["created_at"],
    )
    token = create_access_token(
        subject=str(user.id_user),
        extra_claims={"username": user.username, "role": user.role},
    )
    return AuthResponse(access_token=token, user=user)


def register_local_user(payload: RegisterRequest) -> AuthResponse:
    username = payload.username.strip()
    email = payload.email.strip().lower()

    if not EMAIL_REGEX.match(email):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Podaj poprawny adres e-mail.")

    password_hash = hash_password(payload.password)

    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id_user, username, email FROM uzytkownicy WHERE LOWER(email) = %s OR LOWER(username) = %s;",
                (email, username.lower()),
            )
            existing = cur.fetchone()
            if existing:
                if existing["email"].lower() == email:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Konto z tym adresem e-mail już istnieje.",
                    )
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Ta nazwa użytkownika jest już zajęta.",
                )

            cur.execute(
                """
                INSERT INTO uzytkownicy (username, email, password_hash, role, auth_provider)
                VALUES (%s, %s, %s, 'USER', 'LOCAL')
                RETURNING id_user, username, email, role, auth_provider, created_at;
                """,
                (username, email, password_hash),
            )
            user_row = cur.fetchone()

            cur.execute(
                """
                INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload)
                VALUES ('UZYTKOWNIK', %s, 'USER_CREATED', %s::jsonb);
                """,
                (
                    user_row["id_user"],
                    json.dumps({"id_user": user_row["id_user"], "username": user_row["username"]}),
                ),
            )
            conn.commit()

    _sync_user_to_neo4j(user_row["id_user"], user_row["username"])
    return _build_auth_response(user_row)


def authenticate_local_user(payload: LoginRequest) -> AuthResponse:
    identifier = payload.identifier.strip().lower()

    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id_user, username, email, password_hash, role, auth_provider, created_at
                FROM uzytkownicy
                WHERE LOWER(email) = %s OR LOWER(username) = %s;
                """,
                (identifier, identifier),
            )
            user_row = cur.fetchone()

    if not user_row or not verify_password(payload.password, user_row["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Nieprawidłowy e-mail / nazwa użytkownika lub hasło.",
        )

    return _build_auth_response(user_row)


def _verify_google_id_token(id_token: str) -> dict:
    query = urlencode({"id_token": id_token})
    url = f"https://oauth2.googleapis.com/tokeninfo?{query}"
    try:
        with urlopen(url, timeout=5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except (HTTPError, URLError, TimeoutError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Nie udało się zweryfikować tokenu Google: {exc}",
        ) from exc

    if settings.google_client_id and data.get("aud") != settings.google_client_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token Google pochodzi z innej aplikacji (niezgodne GOOGLE_CLIENT_ID).",
        )
    if str(data.get("email_verified", "")).lower() != "true":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Adres e-mail konta Google nie jest zweryfikowany.",
        )
    return data


def _generate_unique_username(cur, base_name: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_]+", "_", base_name).strip("_")[:40] or "user"
    candidate = cleaned
    suffix = 1
    while True:
        cur.execute("SELECT 1 FROM uzytkownicy WHERE LOWER(username) = %s;", (candidate.lower(),))
        if cur.fetchone() is None:
            return candidate
        suffix += 1
        candidate = f"{cleaned}_{suffix}"


def authenticate_google_user(payload: GoogleAuthRequest) -> AuthResponse:
    if payload.credential:
        token_info = _verify_google_id_token(payload.credential)
        google_sub = str(token_info["sub"])
        email = str(token_info["email"]).strip().lower()
        display_name = str(token_info.get("name") or email.split("@")[0])
    elif not settings.google_client_id and payload.demo_email:
        # Local development fallback when GOOGLE_CLIENT_ID is not yet configured
        email = payload.demo_email.strip().lower()
        if not EMAIL_REGEX.match(email):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Podaj poprawny adres e-mail Google.")
        display_name = (payload.demo_name or email.split("@")[0]).strip()
        google_sub = f"demo-google-{email}"
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Brak tokenu Google (credential). Skonfiguruj GOOGLE_CLIENT_ID w backend/.env.",
        )

    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id_user, username, email, role, auth_provider, created_at
                FROM uzytkownicy
                WHERE google_sub = %s OR LOWER(email) = %s;
                """,
                (google_sub, email),
            )
            user_row = cur.fetchone()

            if user_row:
                cur.execute(
                    """
                    UPDATE uzytkownicy
                    SET google_sub = COALESCE(google_sub, %s)
                    WHERE id_user = %s
                    RETURNING id_user, username, email, role, auth_provider, created_at;
                    """,
                    (google_sub, user_row["id_user"]),
                )
                user_row = cur.fetchone()
                conn.commit()
            else:
                username = _generate_unique_username(cur, display_name)
                random_password_hash = hash_password(secrets.token_urlsafe(32))
                cur.execute(
                    """
                    INSERT INTO uzytkownicy (username, email, password_hash, role, auth_provider, google_sub)
                    VALUES (%s, %s, %s, 'USER', 'GOOGLE', %s)
                    RETURNING id_user, username, email, role, auth_provider, created_at;
                    """,
                    (username, email, random_password_hash, google_sub),
                )
                user_row = cur.fetchone()

                cur.execute(
                    """
                    INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload)
                    VALUES ('UZYTKOWNIK', %s, 'USER_CREATED', %s::jsonb);
                    """,
                    (
                        user_row["id_user"],
                        json.dumps({"id_user": user_row["id_user"], "username": user_row["username"]}),
                    ),
                )
                conn.commit()

    _sync_user_to_neo4j(user_row["id_user"], user_row["username"])
    return _build_auth_response(user_row)


def get_user_by_id(user_id: int) -> UserPublic | None:
    with get_pg_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id_user, username, email, role, auth_provider, created_at
                FROM uzytkownicy
                WHERE id_user = %s;
                """,
                (user_id,),
            )
            row = cur.fetchone()
    if not row:
        return None
    return UserPublic(
        id_user=row["id_user"],
        username=row["username"],
        email=row["email"],
        role=row["role"],
        auth_provider=row.get("auth_provider") or "LOCAL",
        created_at=row["created_at"],
    )
