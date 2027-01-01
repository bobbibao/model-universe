"""What a planning round of the customer assistant may return: reads for the web, proposals for the customer."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator

# The parts of what the read store_policies returns (`store-policies.ts` of the server).
PolicyTopic = Literal[
    "contact",
    "ordering",
    "payment",
    "shipping",
    "visit",
    "cancellation",
    "returns",
    "hold",
    "buyback",
    "trade",
    "pawn",
    "selling",
    "points",
    "vouchers",
    "reviews",
    "goods",
    "account",
]


def _unsaid_limit(schema: dict[str, Any]) -> None:
    """The limit of a list stays out of what the model gets: with limits on lists of such objects Gemini refuses the
    whole form ("too many states for serving"). The description says it, and the answer is still checked against it."""
    del schema["maxItems"]


class StoreRead(BaseModel):
    kind: Literal[
        "search_products",
        "catalog_filters",
        "product_details",
        "product_reviews",
        "store_policies",
        "my_orders",
        "my_order",
        "my_wishlist",
        "return_options",
        "review_eligibility",
        "cart_quote",
    ]
    topics: list[PolicyTopic] | None = Field(
        default=None, description="For store_policies: the one or two asked about."
    )
    q: str | None = None
    productId: int | None = None
    orderId: int | None = None
    page: int | None = None
    brand: str | None = None
    category: str | None = None
    scale: str | None = None
    condition: Literal["new", "preowned", "incomplete", "defective"] | None = None
    assembled: bool | None = None
    inStock: bool | None = None
    channel: Literal["web", "outlet"] | None = None
    minPrice: int | None = None
    maxPrice: int | None = None
    sort: Literal["newest", "price_asc", "price_desc", "name", "best_selling", "rating"] | None = None


class ShippingDraft(BaseModel):
    """Checkout fields the customer stated; the web validates them again."""

    recipientName: str | None = None
    phone: str | None = None
    address: str | None = Field(default=None, description="Street address only, without ward/district/city.")
    ward: str | None = None
    district: str | None = None
    city: str | None = None
    note: str | None = None


class ReturnItemDraft(BaseModel):
    """One returned order line; orderItemId comes from an observed return_options line."""

    orderItemId: int = Field(description="lines[].orderItemId from return_options; never an order or product ID.")
    quantity: int = Field(ge=1)
    # The web's RETURN_REASONS.
    reason: Literal[
        "wrong_item",
        "missing_accessories",
        "undisclosed_defect",
        "shipping_damage",
        "defective",
        "not_as_described",
        "changed_mind",
        "other",
    ]


class ActionProposal(BaseModel):
    kind: Literal[
        "navigate",
        "cart_add",
        "cart_update",
        "cart_remove",
        "cart_clear",
        "wishlist_add",
        "wishlist_remove",
        "apply_coupon",
        "contact",
        "review",
        "cancel_order",
        "return_request",
        "update_profile",
        "checkout",
        "logout",
    ]
    productId: int | None = None
    quantity: int | None = None
    path: str | None = None
    code: str | None = None
    orderId: int | None = None
    wishlistItemId: int | None = None
    name: str | None = None
    email: str | None = None
    phone: str | None = None
    company: str | None = None
    message: str | None = Field(default=None, max_length=2000)
    rating: int | None = None
    title: str | None = Field(default=None, max_length=120)
    content: str | None = Field(default=None, max_length=2000)
    firstName: str | None = None
    lastName: str | None = None
    address: str | None = None
    # Typed so every structured-output transport sees the field names; the web validates them again.
    shipping: ShippingDraft | None = None
    returnItems: list[ReturnItemDraft] | None = None
    note: str | None = None


class Decision(BaseModel):
    """A planning round: request reads, or answer (and propose actions) when the observations suffice."""

    reads: list[StoreRead] = Field(
        max_length=4,
        json_schema_extra=_unsaid_limit,
        description="Reads needed to answer the current request, at most 4; never mutations.",
    )
    actions: list[ActionProposal] = Field(
        max_length=4,
        json_schema_extra=_unsaid_limit,
        description=(
            "At most 4 editable proposals for actions explicitly requested by the customer. Nothing runs until the "
            "customer confirms: the answer must say each one is prepared for review, never that it was added, saved or "
            "sent."
        ),
    )
    productIds: list[int] = Field(
        max_length=8,
        json_schema_extra=_unsaid_limit,
        description=(
            "At most 8 recommended catalog product IDs only. Never order, order-line or wishlist record IDs. "
            "Use [] when not recommending products."
        ),
    )
    answer: str = Field(
        default="",
        max_length=12000,
        description="The reply to the customer. Leave it empty when you request reads: you answer after they run.",
    )

    @model_validator(mode="after")
    def _answer_or_reads(self) -> Decision:
        if not self.reads and not self.answer.strip():
            raise ValueError("answer is required when no reads are requested")
        return self


class FinalDecision(BaseModel):
    """The last round (the read budget is spent): answer from the observations, with any proposals."""

    actions: list[ActionProposal] = Field(
        max_length=4,
        json_schema_extra=_unsaid_limit,
        description=(
            "At most 4 editable proposals for actions explicitly requested by the customer. Nothing runs until the "
            "customer confirms: the answer must say each one is prepared for review, never that it was added, saved or "
            "sent."
        ),
    )
    productIds: list[int] = Field(
        max_length=8,
        json_schema_extra=_unsaid_limit,
        description=(
            "At most 8 recommended catalog product IDs only (never order, order-line or wishlist IDs); [] if none."
        ),
    )
    answer: str = Field(min_length=1, max_length=12000)


class ReadDecision(BaseModel):
    """A planning round for a pure information request: no action proposals, so a smaller schema."""

    reads: list[StoreRead] = Field(max_length=4, description="Reads needed to answer; never mutations.")
    productIds: list[int] = Field(max_length=8, description="Recommended observed catalog product IDs; [] if none.")
    answer: str = Field(
        default="",
        max_length=12000,
        description="The reply to the customer. Leave it empty when you request reads: you answer after they run.",
    )

    @model_validator(mode="after")
    def _answer_or_reads(self) -> ReadDecision:
        if not self.reads and not self.answer.strip():
            raise ValueError("answer is required when no reads are requested")
        return self


class FinalReadDecision(BaseModel):
    productIds: list[int] = Field(max_length=8, description="Recommended observed catalog product IDs; [] if none.")
    answer: str = Field(min_length=1, max_length=12000)
