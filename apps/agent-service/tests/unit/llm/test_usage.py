"""Every model call leaves one record: who called, which tier and model, tokens, latency and cost in whole VND."""

from __future__ import annotations

from collections.abc import Iterator
from datetime import date
from pathlib import Path

import httpx
import pytest
from langchain_core.messages import HumanMessage
from langchain_core.runnables import RunnableConfig

from shop_agent import decision, llm, usage
from shop_agent.config import Settings
from shop_agent.domain.model_calls import ModelCall, ModelPrice, Tier, cost_vnd
from shop_agent.testing.model_call_log import RecordingLog


@pytest.fixture
def calls() -> Iterator[list[ModelCall]]:
    log = RecordingLog()
    previous = usage.set_log(log)
    yield log.calls
    usage.set_log(previous)


@pytest.fixture(autouse=True)
def _scripted_answer(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    (tmp_path / "answers.yaml").write_text("default:\n  - content: hello\n", "utf-8")
    monkeypatch.setenv("SCRIPTED_LLM_DIR", str(tmp_path))
    llm.reset_caches()
    yield
    llm.reset_caches()


def test_cost_is_whole_vnd_rounded_up_and_cached_input_is_cheaper() -> None:
    price = ModelPrice(input=0.30, output=2.50, cached=0.03)
    # 10,000 input (8,000 cached) and 500 output: 0.0006 + 0.00024 + 0.00125 = 0.00209 USD = 55.4 VND
    assert cost_vnd(price, 26_500, input_tokens=10_000, cached_tokens=8_000, output_tokens=500) == 56
    assert cost_vnd(price, 26_500, input_tokens=10_000, cached_tokens=0, output_tokens=500) == 113
    assert cost_vnd(price, 26_500, input_tokens=1, cached_tokens=0, output_tokens=0) == 1
    assert cost_vnd(price, 26_500, input_tokens=0, cached_tokens=0, output_tokens=0) == 0
    assert cost_vnd(ModelPrice(1.0, 1.0, 1.0), 26_000, input_tokens=1_000_000, cached_tokens=0, output_tokens=0) == (
        26_000
    )


async def test_a_chat_call_is_recorded_wherever_it_is_made(calls: list[ModelCall]) -> None:
    config: RunnableConfig = {"metadata": {"graph": "customer_assistant", "thread_id": "t-1", "script_key": "default"}}
    await llm.chat_model(llm.ModelRole.SHOPPER, "scripted").ainvoke([HumanMessage("hi " * 40)], config)
    [call] = calls
    assert (call.graph, call.thread_id, call.role, call.tier) == ("customer_assistant", "t-1", "shopper", Tier.FAST)
    assert call.model == "scripted" and call.input_tokens > 0 and call.output_tokens > 0
    assert call.ok and call.priced and not call.price_verified and call.cost_vnd >= 1


async def test_a_failed_call_is_recorded_as_failed(calls: list[ModelCall]) -> None:
    with pytest.raises(Exception, match="no scripted answers"):
        await llm.chat_model(llm.ModelRole.PLANNER, "scripted").ainvoke(
            [HumanMessage("hi")], {"metadata": {"script_key": "missing"}}
        )
    assert [(c.ok, c.tier, c.cost_vnd, c.graph) for c in calls] == [(False, Tier.LARGE, 0, "unknown")]


async def test_a_broken_log_never_costs_the_answer() -> None:
    class Broken:
        def record(self, call: ModelCall) -> None:
            raise OSError("disk full")

    previous = usage.set_log(Broken())
    try:
        answer = await llm.chat_model(llm.ModelRole.SHOPPER, "scripted").ainvoke(
            [HumanMessage("hi")], {"metadata": {"script_key": "default"}}
        )
        assert answer.content
    finally:
        usage.set_log(previous)


@pytest.mark.parametrize(("status", "ok", "tokens"), [(200, True, 520), (500, False, 0)])
async def test_the_decision_model_is_recorded_too(
    calls: list[ModelCall], monkeypatch: pytest.MonkeyPatch, status: int, ok: bool, tokens: int
) -> None:
    config = Settings(_env_file=None, llm_profile="google", google_api_key="g-key")
    reply = {"answers": {"intent": {"choice": "search"}}, "usage": {"total_input_tokens": 520}}
    transport = httpx.MockTransport(lambda _: httpx.Response(status, json=reply))
    monkeypatch.setattr(
        decision, "_http", lambda route, _: httpx.AsyncClient(base_url=route.base_url, transport=transport)
    )
    question = decision.Choice(instructions="Which?", criteria={"search": None})
    await decision.decide(
        "kits", {"intent": question}, settings=config, metadata={"graph": "customer_assistant", "thread_id": "t-2"}
    )
    [call] = calls
    assert (call.tier, call.model, call.graph, call.ok) == (
        Tier.DECISION,
        "gemini-decision-1",
        "customer_assistant",
        ok,
    )
    assert call.input_tokens == tokens and call.priced and call.price_verified


def test_an_announced_price_applies_from_its_day() -> None:
    google = llm.PROFILES["google"]
    assert google.listed_price("gemini-3.8-flash", date(2026, 12, 31)) == ModelPrice(0.75, 3.75, 0.075, True)
    assert google.listed_price("gemini-3.8-flash", date(2027, 1, 1)) == ModelPrice(1.50, 7.50, 0.15, True)
    assert google.listed_price("gemini-3.5-flash-lite", date(2027, 1, 1)) == ModelPrice(0.30, 2.50, 0.03, True)
    assert llm.PROFILES["anthropic"].listed_price("claude-haiku-4-5") == ModelPrice(1.0, 5.0, 0.10, True)
    assert google.listed_price("unknown") is None
