"""The owner's settings for the customer assistant, sent by the server with every request (`request.settings`).

The agent never reads them itself: the customer graph has no database access. A server that sends none gets the safe
defaults (each tier's own model, no customer memory, no reflexes), and so does a value that does not validate.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, ValidationError
from pydantic.alias_generators import to_camel


class _Settings(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, frozen=True, extra="ignore")


class TierModels(_Settings):
    fast: str | None = None
    large: str | None = None


class AssistantSettings(_Settings):
    models: TierModels = TierModels()
    daily_budget_vnd: int | None = Field(default=None, ge=0, description="None: no daily limit is set")
    spent_today_vnd: int = Field(default=0, ge=0, description="Counted by the server from the model call records")

    @property
    def over_budget(self) -> bool:
        return self.daily_budget_vnd is not None and self.spent_today_vnd >= self.daily_budget_vnd


def assistant_settings(request: Mapping[str, Any]) -> tuple[AssistantSettings, bool]:
    """The settings, and whether the request's were usable (False: the defaults apply and the caller logs it)."""
    raw = request.get("settings")
    if raw is None:
        return AssistantSettings(), True
    try:
        return AssistantSettings.model_validate(raw), True
    except ValidationError:
        return AssistantSettings(), False
