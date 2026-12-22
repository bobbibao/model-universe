"""The owner's settings for the customer assistant, sent by the server with every request (`request.settings`).

The agent never reads them itself: the customer graph has no database access. A server that sends none gets the safe
defaults (each tier's own model, no customer memory, no reflexes), and so does a value that does not validate.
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


class MemorySettings(CamelModel):
    """Customer memory. `enabled` is its kill switch; a category that is not listed is off."""

    enabled: bool = False
    categories: dict[str, bool] = Field(default_factory=dict)
    retention_days: int | None = Field(default=None, ge=1, description="None: kept until the customer deletes it")

    def allows(self, category: str) -> bool:
        return self.enabled and self.categories.get(category, False)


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


def assistant_settings(request: Mapping[str, Any]) -> tuple[AssistantSettings, bool]:
    """The settings, and whether the request's were usable (False: the defaults apply and the caller logs it)."""
    raw = request.get("settings")
    if raw is None:
        return AssistantSettings(), True
    try:
        return AssistantSettings.model_validate(raw), True
    except ValidationError:
        return AssistantSettings(), False
