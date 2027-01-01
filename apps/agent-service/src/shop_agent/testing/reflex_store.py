"""A `ReflexStore` in memory, for tests."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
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
        self.phrases: dict[str, list[list[float]]] = {}

    async def nearest(self, vector: Sequence[float], locale: Locale, model: str) -> tuple[Reflex, float] | None:
        usable = [
            (reflex, _cosine(vector, reflex.embedding))
            for reflex in self.reflexes.values()
            if reflex.locale == locale
            and reflex.embedding_model == model
            and reflex.status is not ReflexStatus.OFF
            and not reflex.owner_off
            and not reflex.taught
        ]
        return max(usable, key=lambda found: found[1]) if usable else None

    async def nearest_taught(self, vector: Sequence[float], locale: Locale, model: str) -> list[tuple[Reflex, float]]:
        usable = [
            (reflex, max(_cosine(vector, phrase) for phrase in self.phrases[reflex.id]))
            for reflex in self.reflexes.values()
            if reflex.taught
            and reflex.locale == locale
            and reflex.embedding_model == model
            and reflex.status is ReflexStatus.ON
            and not reflex.owner_off
        ]
        return sorted(usable, key=lambda found: -found[1])[:2]

    async def teach(self, taught: Mapping[str, tuple[Reflex, list[list[float]]]]) -> None:
        for gone in [r.id for r in self.reflexes.values() if r.taught and r.id not in taught]:
            del self.reflexes[gone], self.phrases[gone]
        for reflex, phrases in taught.values():
            old = self.reflexes.get(reflex.id)
            kept = old.model_dump(include={"status", "owner_off", "hits", "unhelped", "demotions"}) if old else {}
            self.reflexes[reflex.id] = reflex.model_copy(update=kept)
            self.phrases[reflex.id] = phrases

    async def get(self, reflex_id: str) -> Reflex | None:
        return self.reflexes.get(reflex_id)

    async def all(self) -> list[Reflex]:
        return sorted(self.reflexes.values(), key=lambda reflex: (-reflex.hits, reflex.id))

    async def add(self, reflex: Reflex) -> None:
        self.reflexes[reflex.id] = reflex

    async def advance(self, changed: Reflex, was: ReflexStatus) -> None:
        current = self.reflexes.get(changed.id)
        if current is not None and current.status is was:
            self.reflexes[changed.id] = changed.model_copy(update={"owner_off": current.owner_off})

    async def switch(self, reflex_id: str, *, on: bool) -> Reflex | None:
        reflex = self.reflexes.get(reflex_id)
        if reflex is None:
            return None
        changed: dict[str, object] = {"owner_off": not on}
        if on and (reflex.owner_off or reflex.status is ReflexStatus.OFF):
            counters = dict.fromkeys(("matches", "misses", "hits", "unhelped", "demotions"), 0)
            changed |= {"status": ReflexStatus.ON if reflex.taught else ReflexStatus.SHADOW, **counters}
        self.reflexes[reflex_id] = reflex.model_copy(update=changed)
        return self.reflexes[reflex_id]

    async def count(self, reflex_id: str, counter: str) -> Reflex | None:
        reflex = self.reflexes.get(reflex_id)
        if reflex is None:
            return None
        counted = reflex.model_copy(update={counter: getattr(reflex, counter) + 1})
        self.reflexes[reflex_id] = counted
        return counted

    async def log_turn(self, turn: Turn) -> None:
        self.log[turn.id] = turn

    async def matches_by(self, reflex_id: str, visitor: str) -> int:
        return sum(turn.matched_reflex == reflex_id and turn.visitor == visitor for turn in self.log.values())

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
