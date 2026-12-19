from fastapi import APIRouter

from app.deps import UserDep
from app.models import Hop
from app.services.hops import CATALOG

router = APIRouter(prefix="/hops", tags=["hops"])


@router.get("")
def list_hops(user: UserDep) -> list[Hop]:
    return CATALOG
