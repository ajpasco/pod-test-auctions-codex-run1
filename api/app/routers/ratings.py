from datetime import datetime

from pydantic import BaseModel, Field

from app.routers.stubs import feature_router, unavailable

router = feature_router("ratings")


class RatingInput(BaseModel):
    stars: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=500)


class PublicRating(RatingInput):
    author_display_name: str | None
    created_at: datetime


class PublicProfile(BaseModel):
    display_name: str
    rating_average: float | None
    rating_count: int
    unpaid_orders: int
    ratings: list[PublicRating]


@router.get("/profiles/{user_id}", operation_id="getProfile")
async def profile(user_id: int) -> PublicProfile:
    unavailable()


@router.post("/orders/{order_id}/ratings", operation_id="createRating")
async def create_rating(order_id: int, _input: RatingInput) -> PublicRating:
    unavailable()
