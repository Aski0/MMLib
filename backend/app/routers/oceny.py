from fastapi import APIRouter, Depends

from app.routers.auth import get_current_user
from app.schemas.auth import UserPublic
from app.schemas.oceny import MovieRatingsSummary, RatingItemResponse, RatingUpsertRequest
from app.services.oceny_service import delete_rating, get_movie_ratings, upsert_rating

router = APIRouter()


@router.get("/{movie_id}", response_model=MovieRatingsSummary)
def list_movie_ratings(movie_id: int):
    return get_movie_ratings(movie_id)


@router.put("/{movie_id}", response_model=RatingItemResponse)
def save_movie_rating(
    movie_id: int,
    payload: RatingUpsertRequest,
    current_user: UserPublic = Depends(get_current_user),
):
    return upsert_rating(current_user.id_user, current_user.username, movie_id, payload)


@router.delete("/{movie_id}")
def remove_movie_rating(
    movie_id: int,
    current_user: UserPublic = Depends(get_current_user),
):
    return delete_rating(current_user.id_user, movie_id)
