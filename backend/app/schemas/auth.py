from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class UserPublic(BaseModel):
    id_user: int
    username: str
    email: str
    role: Literal["USER", "ADMIN"]
    auth_provider: Literal["LOCAL", "GOOGLE"] = "LOCAL"
    created_at: datetime


class RegisterRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=64)
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)


class LoginRequest(BaseModel):
    identifier: str = Field(..., min_length=3, max_length=255, description="Email lub nazwa użytkownika")
    password: str = Field(..., min_length=1, max_length=128)


class GoogleAuthRequest(BaseModel):
    credential: str | None = Field(default=None, description="Google Identity Services ID token (JWT)")
    # Used only in local dev/demo mode when GOOGLE_CLIENT_ID is not configured
    demo_email: str | None = Field(default=None, max_length=255)
    demo_name: str | None = Field(default=None, max_length=64)


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublic


class AuthConfigResponse(BaseModel):
    google_client_id: str | None
    google_demo_mode: bool
