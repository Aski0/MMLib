from fastapi import APIRouter, Depends

from app.routers.auth import get_current_user
from app.schemas.auth import UserPublic
from app.schemas.listy import ListStatusUpdateRequest, UserListsResponse
from app.services.listy_service import (
    get_user_lists,
    remove_user_list_item,
    upsert_user_list_item,
)

router = APIRouter()


@router.get("/moje", response_model=UserListsResponse)
def list_my_movies(current_user: UserPublic = Depends(get_current_user)):
    return get_user_lists(current_user.id_user)


@router.put("/{movie_id}")
def set_movie_list_status(
    movie_id: int,
    payload: ListStatusUpdateRequest,
    current_user: UserPublic = Depends(get_current_user),
):
    return upsert_user_list_item(current_user.id_user, movie_id, payload.status)


@router.delete("/{movie_id}")
def delete_movie_from_list(
    movie_id: int,
    current_user: UserPublic = Depends(get_current_user),
):
    return remove_user_list_item(current_user.id_user, movie_id)
