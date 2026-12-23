"""What one model call used and cost, in whole VND (never an estimate by a model: tokens times the price table)."""

from __future__ import annotations

import math
from datetime import datetime
from enum import StrEnum
from typing import NamedTuple, Protocol

from pydantic import BaseModel, ConfigDict, Field


class Tier(StrEnum):
    """What answered, cheapest first. A customer message goes to the first tier that can answer it."""

    REFLEX = "reflex"  # a learned answer path: code runs its reads and fills its template
    CODE = "code"  # greetings, an order's status, the shopper's own cart
    DECISION = "decision"  # intent and yes/no checks
    FAST = "fast"  # lookups, short answers, cart and checkout proposals
    LARGE = "large"  # advice and comparisons in several steps


class ModelPrice(NamedTuple):
    """USD per million tokens, as providers list it. `cached` is the rate of input tokens read from the prompt cache."""

    input: float
    output: float
    cached: float
    verified: bool = False  # read on the provider's own pricing page


class ModelCall(BaseModel):
    model_config = ConfigDict(frozen=True)

    at: datetime
    graph: str = Field(description="The graph id, or `unknown` for a call made outside a graph (CLI, evals)")
    role: str
    tier: Tier
    model: str
    thread_id: str | None = None
    input_tokens: int = Field(ge=0, description="All input tokens, the cached ones included")
    cached_tokens: int = Field(ge=0)
    output_tokens: int = Field(ge=0)
    latency_ms: int = Field(ge=0)
    first_token_ms: int | None = Field(default=None, description="None when the answer was not streamed")
    cost_vnd: int = Field(ge=0)
    priced: bool = Field(description="False when the price table has no entry: the cost is unknown, not zero")
    price_verified: bool = Field(description="The price was read on the provider's own pricing page")
    ok: bool = True


class ModelCallLog(Protocol):
    """Where model calls are recorded. It must not block or raise: a lost record never costs a customer an answer."""

    def record(self, call: ModelCall) -> None: ...


def cost_vnd(price: ModelPrice, usd_vnd: int, *, input_tokens: int, cached_tokens: int, output_tokens: int) -> int:
    """Rounded up to a whole VND, so the sum of many small calls never understates what the provider bills."""
    cached = min(cached_tokens, input_tokens)
    usd_millionths = (input_tokens - cached) * price.input + cached * price.cached + output_tokens * price.output
    return math.ceil(round(usd_millionths * usd_vnd / 1_000_000, 6))
