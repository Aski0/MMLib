from fastapi import APIRouter, Depends, Query, status

from app.routers.auth import get_current_user, require_admin
from app.schemas.auth import UserPublic
from app.schemas.propozycje import (
    ChatMessageCreate,
    ChatMessageItem,
    ProposalDecisionRequest,
    ProposalDetailResponse,
    ProposalItem,
    ProposalPayload,
    ProposalRejectRequest,
    ProposalUpdateRequest,
)
from app.services.propozycje_service import (
    add_proposal_message,
    approve_proposal,
    create_proposal,
    get_proposal_detail,
    list_proposals_for_admin,
    list_proposals_for_user,
    reject_proposal,
    update_proposal,
)

router = APIRouter()


@router.get("/moje", response_model=list[ProposalItem])
def get_my_proposals(current_user: UserPublic = Depends(get_current_user)):
    return list_proposals_for_user(current_user.id_user)


@router.get("/admin", response_model=list[ProposalItem])
def get_admin_proposals(
    status_filter: str | None = Query(default=None, alias="status"),
    _admin: UserPublic = Depends(require_admin),
):
    return list_proposals_for_admin(status_filter)


@router.post("/", response_model=ProposalDetailResponse, status_code=status.HTTP_201_CREATED)
def submit_proposal(
    payload: ProposalPayload,
    current_user: UserPublic = Depends(get_current_user),
):
    return create_proposal(current_user, payload)


@router.get("/{proposal_id}", response_model=ProposalDetailResponse)
def read_proposal(
    proposal_id: int,
    current_user: UserPublic = Depends(get_current_user),
):
    return get_proposal_detail(proposal_id, current_user)


@router.put("/{proposal_id}", response_model=ProposalDetailResponse)
def edit_proposal(
    proposal_id: int,
    payload: ProposalUpdateRequest,
    current_user: UserPublic = Depends(get_current_user),
):
    return update_proposal(proposal_id, current_user, payload, resubmit=payload.resubmit)


@router.post("/{proposal_id}/approve", response_model=ProposalDetailResponse)
def admin_approve_proposal(
    proposal_id: int,
    payload: ProposalDecisionRequest,
    admin_user: UserPublic = Depends(require_admin),
):
    return approve_proposal(
        proposal_id,
        admin_user,
        note=payload.note,
        updated_payload=payload.proposal,
    )


@router.post("/{proposal_id}/reject", response_model=ProposalDetailResponse)
def admin_reject_proposal(
    proposal_id: int,
    payload: ProposalRejectRequest,
    admin_user: UserPublic = Depends(require_admin),
):
    return reject_proposal(proposal_id, admin_user, reason=payload.reason)


@router.post("/{proposal_id}/messages", response_model=ChatMessageItem, status_code=status.HTTP_201_CREATED)
def post_proposal_message(
    proposal_id: int,
    payload: ChatMessageCreate,
    current_user: UserPublic = Depends(get_current_user),
):
    return add_proposal_message(proposal_id, current_user, payload.message)
