from fastapi import APIRouter

from app.deps import UserDep
from app.models import Yeast
from app.services.yeasts import CATALOG

router = APIRouter(prefix="/yeasts", tags=["yeasts"])


@router.get("")
def list_yeasts(user: UserDep) -> list[Yeast]:
    return CATALOG
