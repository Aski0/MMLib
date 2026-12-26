from datetime import datetime

from pydantic import BaseModel, Field


class SubcategoryRatings(BaseModel):
    postacie: float = Field(..., ge=0, le=10)
    fabula: float = Field(..., ge=0, le=10)
    muzyka: float = Field(..., ge=0, le=10)
    sceneria: float = Field(..., ge=0, le=10)


class RatingUpsertRequest(BaseModel):
    postacie: float = Field(..., ge=0, le=10)
    fabula: float = Field(..., ge=0, le=10)
    muzyka: float = Field(..., ge=0, le=10)
    sceneria: float = Field(..., ge=0, le=10)
    komentarz: str = Field(default="", max_length=2000)


class RatingItemResponse(BaseModel):
    id_movie: int
    id_user: int
    username: str | None = None
    oceny: SubcategoryRatings
    ocena_ogolna: float
    komentarz: str = ""
    created_at: datetime
    updated_at: datetime | None = None


class MovieRatingsSummary(BaseModel):
    id_movie: int
    avg_rating: float | None = None
    ratings_count: int = 0
    items: list[RatingItemResponse] = []
