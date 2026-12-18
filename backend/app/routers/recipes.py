from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from sqlmodel import col, select

from app.deps import SessionDep, UserDep, owned
from app.models import Recipe, RecipeCreate, RecipeDetail, RecipePublic
from app.services.brewing import recipe_numbers

router = APIRouter(prefix="/recipes", tags=["recipes"])


@router.get("")
def list_recipes(
    session: SessionDep, user: UserDep, limit: Annotated[int, Query(ge=1, le=500)] = 100
) -> list[RecipePublic]:
    query = owned(select(Recipe), col(Recipe.owner_id), user)
    newest_first = (col(Recipe.created_at).desc(), col(Recipe.id).desc())
    recipes = session.exec(query.order_by(*newest_first).limit(limit)).all()
    return [RecipePublic.model_validate(recipe) for recipe in recipes]


@router.post("", status_code=status.HTTP_201_CREATED)
def create_recipe(payload: RecipeCreate, session: SessionDep, user: UserDep) -> RecipePublic:
    # JSON mode: the ingredient columns take plain values, not pydantic objects or enums.
    recipe = Recipe.model_validate(payload.model_dump(mode="json"), update={"owner_id": user.id})
    session.add(recipe)
    session.commit()
    session.refresh(recipe)
    return RecipePublic.model_validate(recipe)


@router.get("/{recipe_id}")
def get_recipe(recipe_id: int, session: SessionDep, user: UserDep) -> RecipeDetail:
    query = owned(select(Recipe).where(Recipe.id == recipe_id), col(Recipe.owner_id), user)
    recipe = session.exec(query).first()
    if recipe is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Recipe not found")
    public = RecipePublic.model_validate(recipe)
    return RecipeDetail(**public.model_dump(), numbers=recipe_numbers(public))
