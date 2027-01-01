"""The owner's settings for the customer assistant, sent by the server with every request (`request.settings`).

The agent never reads them itself: the customer graph has no database access. A server that sends none (today's web)
gets each tier's own model, no customer memory and no reflexes, and so does a value that does not validate. Once
settings are sent, customer memory is on except for what the admin switched off.
"""

from __future__ import annotations

from collections.abc import Mapping
from enum import StrEnum
from typing import Any

from pydantic import Field, ValidationError

from shop_agent.domain.customer.model import CamelModel


class TierModels(CamelModel):
    fast: str | None = None
    large: str | None = None


class DataCategory(StrEnum):
    """What the admin switches off or on, one by one."""

    ORDERS = "orders"
    WISHLIST = "wishlist"
    VIEWED = "viewed"
    POINTS = "points"
    ADDRESSES = "addresses"
    REVIEWS = "reviews"
    RETURNS = "returns"
    HABITS = "habits"
    PREFERENCES = "preferences"


class MemorySettings(CamelModel):
    """Customer memory, on unless the admin switched it (`enabled`, the kill switch) or a category off. A category name
    that is not known makes the settings invalid, so a misspelt switch turns memory off instead of being ignored."""

    enabled: bool = True
    categories: dict[DataCategory, bool] = Field(default_factory=dict)
    retention_days: int | None = Field(
        default=None, ge=1, description="None: kept until deleted by the customer or admin"
    )

    def allows(self, category: DataCategory) -> bool:
        return self.enabled and self.categories.get(category, True)


class Step(StrEnum):
    """What the owner can switch off or have skipped when it is slow."""

    REFLEXES = "reflexes"
    DECISION_MODEL = "decisionModel"
    LARGE_MODEL = "largeModel"


class StepSettings(CamelModel):
    enabled: bool = True
    skip_above_ms: int | None = Field(default=None, ge=1, description="Skip the step while its p95 is above this")
    p95_ms: int | None = Field(default=None, ge=0, description="Counted by the server from the model call records")


class AssistantSettings(CamelModel):
    models: TierModels = TierModels()
    memory: MemorySettings = MemorySettings()
    reflexes_enabled: bool = Field(default=False, description="The global switch of learned answers")
    steps: dict[Step, StepSettings] = Field(default_factory=dict)
    daily_budget_vnd: int | None = Field(default=None, ge=0, description="None: no daily limit is set")
    spent_today_vnd: int = Field(default=0, ge=0, description="Counted by the server from the model call records")

    @property
    def over_budget(self) -> bool:
        return self.daily_budget_vnd is not None and self.spent_today_vnd >= self.daily_budget_vnd

    def runs(self, step: Step) -> bool:
        if step is Step.REFLEXES and not self.reflexes_enabled:
            return False
        chosen = self.steps.get(step, StepSettings())
        slow = chosen.skip_above_ms is not None and chosen.p95_ms is not None and chosen.p95_ms > chosen.skip_above_ms
        return chosen.enabled and not slow


NOT_SENT = AssistantSettings(memory=MemorySettings(enabled=False))


def assistant_settings(request: Mapping[str, Any]) -> tuple[AssistantSettings, bool]:
    """The settings, and whether the request's were usable (False: the defaults apply and the caller logs it)."""
    raw = request.get("settings")
    if raw is None:
        return NOT_SENT, True
    try:
        return AssistantSettings.model_validate(raw), True
    except ValidationError:
        return NOT_SENT, False
