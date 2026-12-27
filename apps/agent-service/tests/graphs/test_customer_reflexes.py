"""Reflexes from end to end: the models answer, the night learns, shadow proves, the reflex answers without a model."""

from __future__ import annotations

import asyncio
from collections.abc import Iterator
from typing import Any
from unittest.mock import AsyncMock, Mock

import pytest

from shop_agent import decision, llm
from shop_agent.agents.shopping import decisions, reflexes
from shop_agent.domain.customer import reflexes as rules
from shop_agent.domain.customer.reflexes import ReflexStatus
from shop_agent.graphs.shopping.customer_assistant import graph as assistant
from shop_agent.graphs.shopping.customer_reflexes import graph as admin
from shop_agent.testing.reflex_store import MemoryReflexStore

ON = {"reflexesEnabled": True}


class Shop:
    """Today's web loop in small: run the reads, echo the route, ask again. The models answer from what was read."""

    def __init__(self, monkeypatch: pytest.MonkeyPatch) -> None:
        self.model_calls = 0
        self.settings: dict[str, Any] = dict(ON)
        self.wrong = False
        self.missing: set[int] = set()
        self.sent: list[str] = []
        self.visitor: str | None = None
        monkeypatch.setattr(llm, "chat_model", lambda role: self._model())
        monkeypatch.setattr(decision, "decide", AsyncMock(return_value=None))

    def _model(self) -> Mock:
        async def invoke(messages: Any, _config: Any) -> dict[str, Any]:
            self.model_calls += 1
            self.sent.append(messages[1].content)
            if not self.observations:
                read = {"kind": "my_order", "orderId": self.number}
                asked = {"reads": [read], "actions": [], "productIds": [], "answer": ""}
                return {"parsed": decisions.Decision.model_validate(asked), "raw": None}
            order = self.observations[0].get("data")
            total = f"{order['total']:,}".replace(",", ".") if order and not self.wrong else "0"
            text = f"Đơn #{self.number} có tổng tiền {total}đ bạn nhé."
            return {"parsed": decisions.Decision(reads=[], actions=[], productIds=[], answer=text), "raw": None}

        model = Mock()
        model.with_structured_output.return_value.ainvoke = invoke
        return model

    async def ask(self, number: int, message: str = "Đơn {} hết bao nhiêu tiền vậy shop?") -> dict[str, Any]:
        self.number, self.observations = number, list[dict[str, Any]]()
        route: dict[str, Any] = {}
        while True:
            request = {
                "message": message.format(number),
                "locale": "vi",
                "loggedIn": True,
                "readsAllowed": len(self.observations) < 3,
                "observations": self.observations,
                "settings": self.settings,
                "visitor": self.visitor or f"customer-{number}",
                **route,
            }
            decided: dict[str, Any] = (await assistant.ainvoke({"request": request}))["decision"]
            if not decided["reads"]:
                await reflexes.recorded()
                return decided
            route = {"route": decided["route"]} if "route" in decided else {}
            for read in decided["reads"]:
                order = {"id": number, "status": "SHIPPED", "total": number * 1000 + 100_000}
                found = {"error": "Not found"} if number in self.missing else {"data": order}
                self.observations.append({"tool": read, **found})


async def run(do: str, **values: Any) -> dict[str, Any]:
    result: dict[str, Any] = (await admin.ainvoke({"request": {"do": do, **values}}))["result"]
    return result


@pytest.fixture
def store() -> Iterator[MemoryReflexStore]:
    store = MemoryReflexStore()
    reflexes.set_store(store)
    yield store
    reflexes.set_store(None)


@pytest.fixture
def shop(monkeypatch: pytest.MonkeyPatch, store: MemoryReflexStore) -> Shop:
    return Shop(monkeypatch)


async def teach(shop: Shop) -> str:
    """Learned from six customers, then proved in shadow: the reflex is on."""
    for number in range(101, 107):
        assert (await shop.ask(number))["tier"] == "fast"
    (found,) = (await run("learn"))["learned"]
    assert found["status"] == "shadow" and "embedding" not in found
    for number in range(201, 201 + rules.SHADOW_TURNS):
        assert (await shop.ask(number))["tier"] == "fast"  # never shown while in shadow
    return str(found["id"])


async def test_a_repeated_question_ends_up_answered_without_a_model(shop: Shop, store: MemoryReflexStore) -> None:
    reflex_id = await teach(shop)
    assert store.reflexes[reflex_id].status is ReflexStatus.ON
    assert "shadow" not in " ".join(shop.sent)  # the models do not know they are being compared
    before = shop.model_calls
    answered = await shop.ask(777)
    assert answered["answer"] == "Đơn #777 có tổng tiền 877.000 ₫ bạn nhé." and answered["tier"] == "reflex"
    assert shop.model_calls == before and store.log[answered["turnId"]].reflex_id == reflex_id
    assert "777" not in str([turn.template for turn in store.log.values()])  # no live value is kept

    shop.missing = {778}
    assert (await shop.ask(778))["tier"] == "fast"  # nothing was read: a model explains it
    assert (await shop.ask(779, "Hủy đơn {} giúp mình"))["tier"] == "fast"


async def test_the_switches_and_a_broken_store_leave_the_models(
    shop: Shop, store: MemoryReflexStore, monkeypatch: pytest.MonkeyPatch
) -> None:
    reflex_id = await teach(shop)
    turns = len(store.log)
    shop.settings = {}
    off = await shop.ask(301)
    assert off["tier"] == "fast" and "turnId" not in off and len(store.log) == turns
    shop.settings = ON
    assert (await run("switch", id=reflex_id, on=False))["reflex"]["ownerOff"]
    assert (await shop.ask(302))["tier"] == "fast"
    switched = (await run("switch", id=reflex_id, on=True))["reflex"]
    assert (switched["status"], switched["ownerOff"]) == ("shadow", False)  # it proves itself again
    assert (await run("switch", id="missing", on=True))["reflex"] is None

    async def hang(*_: Any) -> None:
        await asyncio.sleep(60)

    monkeypatch.setattr(store, "nearest", hang)
    monkeypatch.setattr(store, "log_turn", hang)
    monkeypatch.setenv("REFLEX_TIMEOUT_SECONDS", "0.01")
    from shop_agent.config import get_settings

    get_settings.cache_clear()
    try:
        slow = await shop.ask(303)
        asked = AsyncMock()
        monkeypatch.setattr(store, "nearest", asked)
        paused = await shop.ask(304)  # nobody waits for it again for a while
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()
    assert slow["tier"] == "fast" and slow["answer"]
    assert paused["tier"] == "fast" and "turnId" not in paused
    asked.assert_not_awaited()


async def test_a_reflex_that_does_not_help_steps_back(shop: Shop, store: MemoryReflexStore) -> None:
    reflex_id = await teach(shop)
    answered = [(await shop.ask(400 + n))["turnId"] for n in range(rules.MIN_HITS)]
    outcomes = {answered[0]: "asked_again", answered[1]: "handed_off", answered[2]: "confirmed"}
    assert await run("outcomes", outcomes=outcomes) == {"recorded": 3}
    assert await run("outcomes", outcomes=outcomes) == {"recorded": 0}
    (shown,) = [r for r in (await run("list"))["reflexes"] if not r["taught"]]
    assert (shown["id"], shown["status"], shown["demotions"]) == (reflex_id, "shadow", 1)


async def test_a_reflex_that_disagrees_with_the_models_is_never_turned_on(shop: Shop, store: MemoryReflexStore) -> None:
    for number in range(101, 107):
        await shop.ask(number)
    (found,) = (await run("learn"))["learned"]
    shop.wrong = True
    for number in range(201, 201 + rules.SHADOW_TURNS):
        await shop.ask(number)
    assert store.reflexes[found["id"]].status is ReflexStatus.OFF


async def test_one_visitor_cannot_turn_a_reflex_on(shop: Shop, store: MemoryReflexStore) -> None:
    shop.visitor = "the same person"
    for number in range(101, 107):
        await shop.ask(number)
    assert (await run("learn"))["learned"] == []
    shop.visitor = None
    for number in range(111, 117):
        await shop.ask(number)
    (found,) = (await run("learn"))["learned"]
    shop.visitor = "the same person"
    for number in range(201, 201 + 2 * rules.SHADOW_TURNS):
        await shop.ask(number)
    reflex = store.reflexes[found["id"]]
    assert (reflex.status, reflex.matches, reflex.misses) == (ReflexStatus.SHADOW, rules.MAX_MATCHES_PER_VISITOR, 0)


async def test_sensitive_questions_are_not_logged(shop: Shop, store: MemoryReflexStore) -> None:
    await shop.ask(101, "Đơn {} chuyển vào STK 0071000123456 đúng không?")
    assert store.log == {}
    await shop.ask(101, "Mình là Nguyễn Văn An, đơn {} hết bao nhiêu?")
    await shop.ask(101, "Hủy đơn {}")
    assert store.log == {}
    await shop.ask(101, "Đơn {} của số 0912 345 678 hết bao nhiêu?")
    assert [turn.question for turn in store.log.values()] == ["đơn # của số [redacted_phone] hết bao nhiêu?"]


async def test_without_a_database_there_are_no_reflexes(shop: Shop, monkeypatch: pytest.MonkeyPatch) -> None:
    reflexes.set_store(None)
    monkeypatch.setattr(reflexes, "store", lambda: None)
    assert (await shop.ask(101))["tier"] == "fast"
    with pytest.raises(RuntimeError, match="DATABASE_URL"):
        await run("list")
