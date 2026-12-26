from datetime import datetime
from typing import Literal

from pydantic import BaseModel

ListStatus = Literal["to_watch", "already_watched"]


class ListStatusUpdateRequest(BaseModel):
    status: ListStatus


class UserRatingSummary(BaseModel):
    ocena_ogolna: float
    oceny: dict[str, float]
    komentarz: str = ""
    updated_at: datetime | None = None


class UserListMovieItem(BaseModel):
    id_movie: int
    movieTitle: str
    mediaType: Literal["FILM", "SERIAL", "ANIME", "DOKUMENT"]
    releaseYear: int | None = None
    description: str | None = None
    posterUrl: str | None = None
    movieTags: list[str] = []
    cast: list[str] = []
    avg_rating: float | None = None
    list_status: ListStatus
    user_rating: UserRatingSummary | None = None
    updated_at: datetime


class UserListsResponse(BaseModel):
    to_watch: list[UserListMovieItem]
    already_watched: list[UserListMovieItem]
    counts: dict[str, int]
