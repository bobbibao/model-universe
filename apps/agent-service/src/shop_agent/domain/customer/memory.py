"""What the assistant may know about the signed-in customer: the profile block of a turn, and the facts it learns.

The server owns all of it. With each turn it sends the owner's switches (`settings.memory`) and the customer's profile,
read live; after the reply its worker runs the `customer_memory` graph and stores the facts that come back, where the
customer can view and delete them. This module decides what is let through, in both directions.
"""

from __future__ import annotations

import re
from collections.abc import Iterable, Sequence
from datetime import datetime, timedelta
from enum import StrEnum
from typing import Literal

from pydantic import AwareDatetime, Field

from shop_agent.domain.customer.model import CamelModel
from shop_agent.domain.customer.sensitive import private_topic, sensitive_kind
from shop_agent.domain.customer.settings import MemorySettings
from shop_agent.domain.customer.slots import VIETNAM
from shop_agent.domain.customer.text import composed
from shop_agent.domain.money import format_vnd
from shop_agent.domain.pii import redact

MAX_BLOCK_CHARS = 1600
MAX_LINE_CHARS = 240
MAX_FACTS = 30


class DataCategory(StrEnum):
    """What the owner switches on or off, one by one."""

    ORDERS = "orders"
    WISHLIST = "wishlist"
    VIEWED = "viewed"
    POINTS = "points"
    ADDRESSES = "addresses"
    REVIEWS = "reviews"
    RETURNS = "returns"
    HABITS = "habits"
    PREFERENCES = "preferences"


class FactKind(StrEnum):
    INTEREST = "interest"
    BUDGET = "budget"
    GOAL = "goal"
    AVOID = "avoid"


class Fact(CamelModel):
    """Something the customer said about themselves. `quote` is their own words, so every fact can be checked."""

    kind: FactKind
    text: str = Field(min_length=1, max_length=160)
    quote: str = Field(min_length=1, max_length=300)
    learned_at: AwareDatetime


class OrderSummary(CamelModel):
    id: int
    status: str
    total: int
    created_at: AwareDatetime
    items: list[str] = Field(default_factory=list)


class PriceBand(CamelModel):
    min_vnd: int = Field(ge=0)
    max_vnd: int = Field(ge=0)


class Habits(CamelModel):
    """Computed by code from the customer's orders, never by a model."""

    lines: list[str] = Field(default_factory=list)
    grades: list[str] = Field(default_factory=list)
    price_band: PriceBand | None = None
    condition: Literal["new", "preowned", "both"] | None = None
    days_between_orders: int | None = Field(default=None, ge=0)
    last_purchase_at: AwareDatetime | None = None


class CustomerProfile(CamelModel):
    orders: list[OrderSummary] = Field(default_factory=list)
    wishlist: list[str] = Field(default_factory=list)
    viewed: list[str] = Field(default_factory=list)
    points: int | None = None
    addresses: list[str] = Field(default_factory=list)
    reviews: list[str] = Field(default_factory=list)
    returns: list[str] = Field(default_factory=list)
    habits: Habits | None = None
    preferences: list[Fact] = Field(default_factory=list)


def _day(moment: datetime) -> str:
    return moment.astimezone(VIETNAM).strftime("%Y-%m-%d")


def _habit_lines(habits: Habits) -> Iterable[str]:
    if habits.lines:
        yield "Usually buys: " + ", ".join(habits.lines[:5])
    if habits.grades:
        yield "Usual grades: " + ", ".join(habits.grades[:5])
    if habits.price_band:
        band = habits.price_band
        yield f"Usual price: {format_vnd(band.min_vnd)} to {format_vnd(band.max_vnd)}"
    if habits.condition:
        yield f"Buys kits in condition: {'new and preowned' if habits.condition == 'both' else habits.condition}"
    if habits.days_between_orders is not None:
        yield f"Orders about every {habits.days_between_orders} days"
    if habits.last_purchase_at:
        yield f"Last purchase: {_day(habits.last_purchase_at)}"


def kept(facts: Iterable[Fact], retention_days: int | None, now: datetime) -> list[Fact]:
    """The facts still inside the owner's retention period, newest first."""
    oldest = None if retention_days is None else now - timedelta(days=retention_days)
    current = [fact for fact in facts if oldest is None or fact.learned_at >= oldest]
    return sorted(current, key=lambda fact: fact.learned_at, reverse=True)[:MAX_FACTS]


def _lines(profile: CustomerProfile, memory: MemorySettings, now: datetime) -> Iterable[str]:
    """One line per fact, the most useful first: the block is cut from the end."""
    if memory.allows(DataCategory.PREFERENCES):
        for fact in kept(profile.preferences, memory.retention_days, now):
            yield f"Said ({fact.kind.value}): {fact.text}"
    if memory.allows(DataCategory.HABITS) and profile.habits:
        yield from _habit_lines(profile.habits)
    if memory.allows(DataCategory.ORDERS):
        for order in profile.orders[:3]:
            items = ", ".join(order.items[:4])
            yield f"Order #{order.id} on {_day(order.created_at)}: {order.status}, {format_vnd(order.total)}, {items}"
    if memory.allows(DataCategory.POINTS) and profile.points is not None:
        yield f"Loyalty points: {profile.points}"
    for category, label, values in (
        (DataCategory.WISHLIST, "Wishlist", profile.wishlist),
        (DataCategory.VIEWED, "Recently viewed", profile.viewed),
        (DataCategory.REVIEWS, "Own reviews", profile.reviews),
        (DataCategory.RETURNS, "Returns", profile.returns),
        (DataCategory.ADDRESSES, "Saved address", profile.addresses),
    ):
        if values and memory.allows(category):
            yield f"{label}: " + "; ".join(values[:5])


def profile_block(profile: CustomerProfile, memory: MemorySettings, now: datetime) -> str:
    """The short block a turn carries: only switched-on categories, no line with sensitive data, at most
    `MAX_BLOCK_CHARS`. Empty when customer memory is off."""
    if not memory.enabled:
        return ""
    block: list[str] = []
    size = 0
    for raw in _lines(profile, memory, now):
        # The check runs on the whole line: cutting first could hide half of a card number.
        if sensitive_kind(raw):
            continue
        line = " ".join(raw.split())[:MAX_LINE_CHARS]
        if size + len(line) + 1 > MAX_BLOCK_CHARS:
            break
        block.append(line)
        size += len(line) + 1
    return "\n".join(block)


def _normalized(text: str) -> str:
    return " ".join(re.sub(r"[^\w]+", " ", composed(text)).split())


def _numbers(text: str) -> set[str]:
    return set(re.findall(r"\d+", re.sub(r"(?<=\d)[.,](?=\d{3})", "", text)))


def refusal(fact: Fact, said: Sequence[str]) -> str | None:
    """Why a proposed fact must not be stored, or None. `said` is what the customer wrote (never the assistant)."""
    quote = _normalized(fact.quote)
    if not quote or not any(f" {quote} " in f" {_normalized(message)} " for message in said):
        return "the customer did not say it"
    if not _numbers(fact.text) <= _numbers(fact.quote):
        return "a number the customer did not give"
    both = f"{fact.text}\n{fact.quote}"
    if kind := sensitive_kind(both):
        return kind
    if private_topic(both):
        return "health, religion or politics"
    if redact(both) != both:
        return "contact details"  # these live in the customer's account, where they can change them
    return None


def merge(known: Sequence[Fact], learned: Sequence[Fact], forgotten: Iterable[int]) -> list[Fact]:
    """The new list, newest first: without what the customer took back, and without repeats of a known fact."""
    dropped = set(forgotten)
    result = [fact for index, fact in enumerate(known) if index not in dropped]
    seen = {(fact.kind, _normalized(fact.text)) for fact in result}
    for fact in learned:
        key = (fact.kind, _normalized(fact.text))
        if key not in seen:
            seen.add(key)
            result.append(fact)
    return sorted(result, key=lambda fact: fact.learned_at, reverse=True)[:MAX_FACTS]
