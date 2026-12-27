"""What every `ReflexStore` must do: run against the in-memory one (unit) and the agent's database (`-m db`)."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta
from typing import Any

from shop_agent.domain.customer.reflexes import Outcome, Reflex, ReflexStatus, ReflexStore, Turn

NOW = datetime(2026, 12, 22, 12, 0, tzinfo=UTC)


def reflex(**values: Any) -> Reflex:
    return Reflex.model_validate(
        {
            "locale": "vi",
            "intent": "orders",
            "template": "Đơn #{order_id} tổng {order_total}.",
            "examples": ["đơn #1 bao nhiêu tiền"],
            "embedding_model": "test:model",
            "embedding": [1.0, 0.0, 0.0],
            **values,
        }
    )


async def check_store(store: ReflexStore) -> None:
    near, far = reflex(status=ReflexStatus.ON), reflex(embedding=[0.0, 1.0, 0.0])
    others = [
        reflex(embedding=[1.0, 0.1, 0.0], status=ReflexStatus.OFF),
        reflex(embedding=[1.0, 0.1, 0.0], owner_off=True),
        reflex(embedding=[1.0, 0.1, 0.0], locale="en"),
        reflex(embedding=[1.0, 0.1], embedding_model="other:model"),  # another size: never compared
    ]
    for item in (near, far, *others):
        await store.add(item)
    assert await store.get(near.id) == near and await store.get("missing") is None
    found = await store.nearest([1.0, 0.1, 0.0], "vi", "test:model")
    assert found is not None and found[0] == near and 0.99 < found[1] < 1
    assert await store.nearest([1.0, 0.0, 0.0], "vi", "unknown:model") is None

    await asyncio.gather(*(store.count(near.id, "hits") for _ in range(8)))
    counted = await store.get(near.id)
    assert counted is not None and counted.hits == 8
    assert await store.count("missing", "hits") is None
    # The owner switches it off while a new status is being worked out: the switch stays, and only one status wins.
    switched = await store.switch(near.id, on=False)
    assert switched is not None and switched.owner_off and switched.status is ReflexStatus.ON
    demotion = counted.model_copy(update={"status": ReflexStatus.SHADOW, "hits": 0, "demotions": 1})
    await store.advance(demotion, ReflexStatus.ON)
    await store.advance(demotion.model_copy(update={"status": ReflexStatus.OFF}), ReflexStatus.ON)
    demoted = await store.get(near.id)
    assert demoted is not None and demoted.owner_off
    assert (demoted.status, demoted.hits, demoted.demotions) == (ReflexStatus.SHADOW, 0, 1)
    again = await store.switch(near.id, on=True)
    assert again is not None and (again.owner_off, again.status, again.demotions) == (False, ReflexStatus.SHADOW, 0)
    assert await store.switch("missing", on=True) is None
    assert {item.id for item in await store.all()} == {near.id, far.id, *(item.id for item in others)}

    old = Turn(at=NOW - timedelta(days=40), locale="vi", question="cũ", tier="fast")
    new = Turn(
        at=NOW, locale="vi", question="mới", tier="reflex", reflex_id=near.id, matched_reflex=far.id, visitor="v1"
    )
    await store.log_turn(old)
    await store.log_turn(new)
    assert await store.turns(NOW - timedelta(days=30)) == [new]
    assert await store.matches_by(far.id, "v1") == 1 and await store.matches_by(far.id, "v2") == 0
    recorded = await store.set_outcome(new.id, Outcome.COMPLAINED)
    assert recorded is not None and recorded.outcome is Outcome.COMPLAINED and recorded.reflex_id == near.id
    assert await store.set_outcome(new.id, Outcome.CONFIRMED) is None  # reported once
    assert await store.set_outcome("missing", Outcome.CONFIRMED) is None
    assert await store.prune_turns(NOW - timedelta(days=30)) == 1
    assert [turn.id for turn in await store.turns(NOW - timedelta(days=60))] == [new.id]


async def check_taught(store: ReflexStore) -> None:
    learned = reflex(status=ReflexStatus.ON)
    await store.add(learned)
    hours = reflex(id="taught:vi:hours", template="Mở cửa {shop_hours}.", status=ReflexStatus.ON, taught=True)
    place = reflex(id="taught:vi:place", template="Ở {shop_address}.", status=ReflexStatus.ON, taught=True)
    await store.teach({hours.id: (hours, [[0.0, 1.0, 0.0], [0.0, 0.9, 0.4]]), place.id: (place, [[0.0, 0.0, 1.0]])})
    found = await store.nearest_taught([0.0, 1.0, 0.1], "vi", "test:model")
    assert [item.id for item, _ in found] == [hours.id, place.id] and found[0][1] > 0.99 > found[1][1]
    assert await store.nearest_taught([0.0, 1.0, 0.1], "en", "test:model") == []
    # The two kinds are looked for apart: they are compared in different ways.
    nearest = await store.nearest([0.0, 1.0, 0.0], "vi", "test:model")
    assert nearest is not None and nearest[0].id == learned.id

    await store.count(hours.id, "hits")
    await store.switch(hours.id, on=False)
    changed = hours.model_copy(update={"template": "Từ {shop_hours}."})
    await store.teach({changed.id: (changed, [[0.0, 1.0, 0.0]])})  # the other one is not in the file any more
    now = await store.get(hours.id)
    assert now is not None and (now.template, now.hits, now.owner_off) == ("Từ {shop_hours}.", 1, True)
    assert await store.get(place.id) is None and await store.get(learned.id) == learned
    assert await store.nearest_taught([0.0, 1.0, 0.0], "vi", "test:model") == []
    again = await store.switch(hours.id, on=True)
    assert again is not None and again.status is ReflexStatus.ON
