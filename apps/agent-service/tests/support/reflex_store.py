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
        await store.save(item)
    assert await store.get(near.id) == near and await store.get("missing") is None
    found = await store.nearest([1.0, 0.1, 0.0], "vi", "test:model")
    assert found is not None and found[0] == near and 0.99 < found[1] < 1
    assert await store.nearest([1.0, 0.0, 0.0], "vi", "unknown:model") is None

    await asyncio.gather(*(store.count(near.id, "hits") for _ in range(8)))
    counted = await store.get(near.id)
    assert counted is not None and counted.hits == 8
    assert await store.count("missing", "hits") is None
    await store.save(counted.model_copy(update={"status": ReflexStatus.SHADOW, "hits": 0, "demotions": 1}))
    demoted = await store.get(near.id)
    assert demoted is not None and (demoted.status, demoted.hits, demoted.demotions) == (ReflexStatus.SHADOW, 0, 1)
    assert {item.id for item in await store.all()} == {near.id, far.id, *(item.id for item in others)}

    old = Turn(at=NOW - timedelta(days=40), locale="vi", question="cũ", tier="fast")
    new = Turn(at=NOW, locale="vi", question="mới", tier="reflex", reflex_id=near.id, template=None)
    await store.log_turn(old)
    await store.log_turn(new)
    assert await store.turns(NOW - timedelta(days=30)) == [new]
    recorded = await store.set_outcome(new.id, Outcome.COMPLAINED)
    assert recorded is not None and recorded.outcome is Outcome.COMPLAINED and recorded.reflex_id == near.id
    assert await store.set_outcome(new.id, Outcome.CONFIRMED) is None  # reported once
    assert await store.set_outcome("missing", Outcome.CONFIRMED) is None
    assert await store.prune_turns(NOW - timedelta(days=30)) == 1
    assert [turn.id for turn in await store.turns(NOW - timedelta(days=60))] == [new.id]
