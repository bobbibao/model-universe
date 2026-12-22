"""The customer graph sends its reply while it is written, when the server asks for it."""

from __future__ import annotations

import json
from typing import Any
from unittest.mock import AsyncMock

import pytest

from shop_agent import decision, llm
from shop_agent.graphs.shopping.customer_assistant import graph
from shop_agent.testing.scripted import ScriptedChatModel
from tests.unit.customer.test_live_reply import shown

ANSWER = "Mẫu MG Barbatos đang còn hàng, bạn xem thử nhé."
WRITTEN = {"reads": [], "actions": [], "productIds": [3, 99], "answer": ANSWER}
REQUEST = {"message": "Gợi ý mẫu dễ ráp", "readsAllowed": True, "catalog": [{"id": 3, "name": "MG Barbatos"}]}


class BreaksHalfway(ScriptedChatModel):
    def _stream(self, *args: Any, **kwargs: Any) -> Any:
        for n, chunk in enumerate(super()._stream(*args, **kwargs)):
            if n == 7:
                raise TimeoutError
            yield chunk


def scripted(**answer: Any) -> dict[str, Any]:
    return {"customer-assistant": [{"structured": answer}]}


@pytest.fixture(autouse=True)
def models(monkeypatch: pytest.MonkeyPatch) -> dict[str, Any]:
    chosen: dict[str, Any] = {"shopper": ScriptedChatModel(scripts=scripted(**WRITTEN))}
    monkeypatch.setattr(llm, "chat_model", lambda role: chosen[str(role)])
    monkeypatch.setattr(llm, "model_name", lambda role: f"model-of-{role}")
    monkeypatch.setattr(decision, "decide", AsyncMock(return_value=None))
    return chosen


async def run(**request: Any) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    events: list[dict[str, Any]] = []
    final: dict[str, Any] = {}
    async for mode, data in graph.astream({"request": {**REQUEST, **request}}, stream_mode=["custom", "values"]):
        if mode == "custom":
            events.append(data)
        else:
            final = data
    return events, final["decision"]


async def test_products_come_first_and_the_text_in_pieces() -> None:
    events, decided = await run(stream=True)
    assert events[0] == {"type": "products", "productIds": [3]}
    assert len(events) > 3 and shown(events) == (decided["productIds"], decided["answer"]) == ([3], ANSWER)
    assert decided["usage"]["output"] > 0


async def test_todays_web_gets_the_same_decision_and_no_events() -> None:
    _, streamed = await run(stream=True)
    events, decided = await run()
    assert events == [] and decided == streamed


async def test_a_model_that_fails_halfway_is_replaced(models: dict[str, Any]) -> None:
    models["shopper"] = BreaksHalfway(scripts=scripted(**WRITTEN))
    models["advisor"] = ScriptedChatModel(scripts=scripted(**{**WRITTEN, "answer": "Mình gợi ý MG Barbatos."}))
    events, decided = await run(stream=True)
    before = events[: events.index({"type": "restart"})]
    assert ANSWER.startswith(shown(before)[1]) and shown(before)[1]
    assert decided["tier"] == "large" and shown(events) == ([3], "Mình gợi ý MG Barbatos.")


async def test_an_answer_without_a_model_is_sent_the_same_way() -> None:
    events, decided = await run(stream=True, message="Xin chào")
    assert decided["tier"] == "code" and events == [{"type": "answer", "delta": decided["answer"]}]


async def test_the_model_never_sees_the_switch(monkeypatch: pytest.MonkeyPatch, models: dict[str, Any]) -> None:
    seen: list[str] = []
    original = ScriptedChatModel._generate

    def generate(self: Any, messages: Any, *args: Any, **kwargs: Any) -> Any:
        seen.append(messages[-1].content)
        return original(self, messages, *args, **kwargs)

    monkeypatch.setattr(ScriptedChatModel, "_generate", generate)
    await run(stream=True)
    assert "stream" not in json.loads(seen[0])
