from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db.database import get_db
from app.models.user import User
from app.schemas.community import CommunityCreate, CommunityOut
from app.services import community_service

router = APIRouter(prefix="/communities", tags=["Communities"])


@router.get("/", response_model=list[CommunityOut])
def list_communities(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return community_service.list_communities(db, current_user)


@router.post("/", status_code=status.HTTP_201_CREATED, response_model=CommunityOut)
def create_community(
    body: CommunityCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        community = community_service.create_community(db, current_user, body)
    except community_service.CommunityExists as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except community_service.CommunityNameInvalid as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)) from exc
    return community_service.community_out(db, current_user, community)


@router.post("/{slug}/join", response_model=CommunityOut)
def join_community(
    slug: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    community = community_service.get_community(db, slug)
    if community is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Community not found")
    try:
        community_service.join_community(db, current_user, community)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    return community_service.community_out(db, current_user, community)


@router.delete("/{slug}/join", status_code=status.HTTP_204_NO_CONTENT)
def leave_community(
    slug: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    community = community_service.get_community(db, slug)
    if community is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Community not found")
    if not community_service.leave_community(db, current_user, community):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="You are not in this community")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
