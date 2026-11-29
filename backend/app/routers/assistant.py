from fastapi import APIRouter

from app.deps import SettingsDep, UserDep
from app.models import AssistantStatus

router = APIRouter(prefix="/assistant", tags=["assistant"])


@router.get("")
def assistant_status(user: UserDep, settings: SettingsDep) -> AssistantStatus:
    return AssistantStatus(available=settings.assistant_available)
