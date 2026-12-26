from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

MediaType = Literal["FILM", "SERIAL", "ANIME", "DOKUMENT"]
ProposalStatus = Literal["PENDING", "APPROVED", "REJECTED"]


class ProposalPayload(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    media_type: MediaType
    release_year: int | None = Field(default=None, ge=1888, le=2100)
    description: str = Field(default="", max_length=4000)
    poster_url: str = Field(default="", max_length=1000)
    cast: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)


class ProposalUpdateRequest(ProposalPayload):
    resubmit: bool = False


class ProposalDecisionRequest(BaseModel):
    note: str = Field(default="", max_length=2000)
    # Admin can optionally update fields at the same time as approving
    proposal: ProposalPayload | None = None


class ProposalRejectRequest(BaseModel):
    reason: str = Field(..., min_length=2, max_length=2000)


class ChatMessageCreate(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)


class ChatMessageItem(BaseModel):
    id_message: int
    id_propozycji: int
    sender_id: int
    sender_username: str
    sender_role: Literal["USER", "ADMIN"]
    message: str
    created_at: datetime


class ProposalItem(BaseModel):
    id_propozycji: int
    id_user: int
    author_username: str
    id_movie: int | None = None
    title: str
    media_type: MediaType
    release_year: int | None = None
    description: str = ""
    poster_url: str = ""
    cast: list[str] = []
    tags: list[str] = []
    status: ProposalStatus
    is_public: bool = False
    messages_count: int = 0
    created_at: datetime
    reviewed_at: datetime | None = None


class ProposalDetailResponse(ProposalItem):
    messages: list[ChatMessageItem] = []
