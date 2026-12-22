"""A `ReflexStore` in memory, for tests."""

from __future__ import annotations

from collections.abc import Sequence
from datetime import datetime
from math import sqrt, sumprod

from shop_agent.domain.customer.reflexes import Outcome, Reflex, ReflexStatus, Turn
from shop_agent.domain.customer.slots import Locale


def _cosine(a: Sequence[float], b: Sequence[float]) -> float:
    return sumprod(a, b) / (sqrt(sumprod(a, a) * sumprod(b, b)) or 1.0)


class MemoryReflexStore:
    def __init__(self) -> None:
        self.reflexes: dict[str, Reflex] = {}
        self.log: dict[str, Turn] = {}

    async def nearest(self, vector: Sequence[float], locale: Locale, model: str) -> tuple[Reflex, float] | None:
        usable = [
            (reflex, _cosine(vector, reflex.embedding))
            for reflex in self.reflexes.values()
            if reflex.locale == locale
            and reflex.embedding_model == model
            and reflex.status is not ReflexStatus.OFF
            and not reflex.owner_off
        ]
        return max(usable, key=lambda found: found[1]) if usable else None

    async def get(self, reflex_id: str) -> Reflex | None:
        return self.reflexes.get(reflex_id)

    async def all(self) -> list[Reflex]:
        return sorted(self.reflexes.values(), key=lambda reflex: (-reflex.hits, reflex.id))

    async def save(self, reflex: Reflex) -> None:
        self.reflexes[reflex.id] = reflex

    async def count(self, reflex_id: str, counter: str) -> Reflex | None:
        reflex = self.reflexes.get(reflex_id)
        if reflex is None:
            return None
        counted = reflex.model_copy(update={counter: getattr(reflex, counter) + 1})
        self.reflexes[reflex_id] = counted
        return counted

    async def log_turn(self, turn: Turn) -> None:
        self.log[turn.id] = turn

    async def turns(self, since: datetime) -> list[Turn]:
        return sorted((turn for turn in self.log.values() if turn.at >= since), key=lambda turn: (turn.at, turn.id))

    async def set_outcome(self, turn_id: str, outcome: Outcome) -> Turn | None:
        turn = self.log.get(turn_id)
        if turn is None or turn.outcome is not None:
            return None
        self.log[turn_id] = turn.model_copy(update={"outcome": outcome})
        return self.log[turn_id]

    async def prune_turns(self, before: datetime) -> int:
        old = [turn.id for turn in self.log.values() if turn.at < before]
        for turn_id in old:
            del self.log[turn_id]
        return len(old)
