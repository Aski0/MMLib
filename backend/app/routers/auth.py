from fastapi import APIRouter, Depends, Header, HTTPException, status

from app.config import settings
from app.core.security import decode_access_token
from app.schemas.auth import (
    AuthConfigResponse,
    AuthResponse,
    GoogleAuthRequest,
    LoginRequest,
    RegisterRequest,
    UserPublic,
)
from app.services.auth_service import (
    authenticate_google_user,
    authenticate_local_user,
    get_user_by_id,
    register_local_user,
)

router = APIRouter()


def get_current_user(authorization: str | None = Header(default=None)) -> UserPublic:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Brak tokenu autoryzacyjnego.",
        )
    token = authorization.removeprefix("Bearer ").strip()
    payload = decode_access_token(token)
    if not payload or not payload.get("sub"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token jest nieprawidłowy lub wygasł.",
        )
    user = get_user_by_id(int(payload["sub"]))
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Użytkownik nie istnieje.",
        )
    return user


def get_optional_user(authorization: str | None = Header(default=None)) -> UserPublic | None:
    if not authorization or not authorization.startswith("Bearer "):
        return None
    token = authorization.removeprefix("Bearer ").strip()
    payload = decode_access_token(token)
    if not payload or not payload.get("sub"):
        return None
    return get_user_by_id(int(payload["sub"]))


def require_admin(current_user: UserPublic = Depends(get_current_user)) -> UserPublic:
    if current_user.role != "ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Dostęp tylko dla administratora.",
        )
    return current_user


@router.get("/config", response_model=AuthConfigResponse)
def auth_config():
    client_id = settings.google_client_id.strip() or None
    return AuthConfigResponse(
        google_client_id=client_id,
        google_demo_mode=client_id is None,
    )


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest):
    return register_local_user(payload)


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest):
    return authenticate_local_user(payload)


@router.post("/google", response_model=AuthResponse)
def google_auth(payload: GoogleAuthRequest):
    return authenticate_google_user(payload)


@router.get("/me", response_model=UserPublic)
def me(current_user: UserPublic = Depends(get_current_user)):
    return current_user
