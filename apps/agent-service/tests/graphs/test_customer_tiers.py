"""A customer message goes to the cheapest tier that can answer it (code, decision model, fast model, large model)."""

from __future__ import annotations

import asyncio
import json
from typing import Any
from unittest.mock import AsyncMock, Mock

import pytest
from langchain_core.messages import AIMessage

from shop_agent import decision, llm, usage
from shop_agent.agents.shopping import code_answers, decisions
from shop_agent.config import get_settings
from shop_agent.domain.model_calls import ModelPrice, Tier
from shop_agent.graphs.shopping.customer_assistant import graph

ANSWER = decisions.FinalDecision(actions=[], productIds=[], answer="Đây là gợi ý.")
ORDER = {
    "id": 885,
    "status": "SHIPPED",
    "total": 1_450_000,
    "createdAt": "2026-12-20T18:30:00.000Z",
    "items": [{"productName": "MG Barbatos", "quantity": 2}],
}
CART = {
    "lines": [{"product": {"name": "RG Nu"}, "quantity": 1, "lineTotal": 990_000}],
    "total": 990_000,
    "itemCount": 1,
    "hasIssues": False,
}


class Models:
    """One fake per role, so a test sees which tier was asked."""

    def __init__(self, monkeypatch: pytest.MonkeyPatch, failing: set[str] = frozenset()) -> None:  # type: ignore[assignment]
        self.asked: list[str] = []
        self.failing = failing
        self.sent: list[Any] = []
        monkeypatch.setattr(llm, "chat_model", lambda role: self._model(str(role)))
        monkeypatch.setattr(llm, "chosen_model", lambda role, name: self._model(f"{role}:{name}"))
        monkeypatch.setattr(llm, "model_name", lambda role: f"model-of-{role}")

    def _model(self, name: str) -> Mock:
        async def invoke(messages: Any, _config: Any) -> dict[str, Any]:
            self.asked.append(name)
            self.sent.append(messages)
            if name in self.failing:
                raise TimeoutError
            return {"parsed": ANSWER, "raw": None}

        model = Mock()
        model.with_structured_output.return_value.ainvoke = invoke
        return model


def route_to(monkeypatch: pytest.MonkeyPatch, intent: str | None) -> AsyncMock:
    answers = {"intent": decision.DecisionAnswer(choice=intent, confidence=0.95)} if intent else None
    decide = AsyncMock(return_value=answers)
    monkeypatch.setattr(decision, "decide", decide)
    return decide


async def ask(message: str, **request: Any) -> dict[str, Any]:
    result = await graph.ainvoke({"request": {"message": message, "readsAllowed": True, **request}})
    decided: dict[str, Any] = result["decision"]
    return decided


@pytest.mark.parametrize("message", ["Xin chào", "chào shop ạ!", "Hello", "alo"])
async def test_a_greeting_needs_no_model_at_all(monkeypatch: pytest.MonkeyPatch, message: str) -> None:
    decide, models = route_to(monkeypatch, "other"), Models(monkeypatch)
    answered = await ask(message)
    assert answered["answer"] == code_answers.GREETINGS["vi"] and answered["tier"] == "code"
    decide.assert_not_awaited()
    assert models.asked == []


async def test_an_order_status_is_read_then_answered_by_code(monkeypatch: pytest.MonkeyPatch) -> None:
    decide, models = route_to(monkeypatch, "orders"), Models(monkeypatch)
    message = "Đơn hàng #885 đến đâu rồi?"
    first = await ask(message, loggedIn=True, readsAllowed=True)
    assert first["reads"] == [{"kind": "my_order", "orderId": 885}] and first["answer"] == ""
    seen = [{"tool": first["reads"][0], "data": ORDER}]
    second = await ask(message, loggedIn=True, readsAllowed=True, observations=seen)
    assert second["answer"].startswith("Đơn #885 đặt ngày 21/12/2026 đang giao, tổng 1.450.000 ₫:\n- MG Barbatos x 2")
    assert second["reads"] == [] and second["tier"] == "code"
    decide.assert_not_awaited()
    assert models.asked == []


async def test_the_own_cart_is_answered_by_code(monkeypatch: pytest.MonkeyPatch) -> None:
    route_to(monkeypatch, "cart")
    models = Models(monkeypatch)
    cart = [{"productId": 3, "quantity": 1}]
    first = await ask("Giỏ hàng của mình có gì?", cart=cart, readsAllowed=True)
    assert first["reads"] == [{"kind": "cart_quote"}]
    second = await ask("Giỏ hàng của mình có gì?", cart=cart, observations=[{"tool": first["reads"][0], "data": CART}])
    assert "- RG Nu: 990.000 ₫ x 1" in second["answer"] and models.asked == []


@pytest.mark.parametrize(
    ("message", "request_"),
    [
        ("Đơn 885 đến đâu rồi, mình muốn đổi địa chỉ", {"loggedIn": True}),  # asks for more than the status
        ("Đơn hàng 885 đâu rồi", {"loggedIn": False}),  # a guest has no orders
        ("Đơn hàng 885 đâu rồi", {"loggedIn": True, "observations": [{"tool": {"kind": "my_order"}, "error": "x"}]}),
        (
            "Giỏ hàng có gì",
            {
                "cart": [{"productId": 3}],
                "observations": [{"tool": {"kind": "cart_quote"}, "data": {**CART, "hasIssues": True}}],
            },
        ),
        (
            "Giỏ hàng có gì",
            {
                "cart": [{"productId": 3}],
                "observations": [{"tool": {"kind": "cart_quote"}, "data": {**CART, "itemCount": 9}}],
            },
        ),
    ],
)
async def test_code_never_guesses(monkeypatch: pytest.MonkeyPatch, message: str, request_: dict[str, Any]) -> None:
    route_to(monkeypatch, None)
    models = Models(monkeypatch)
    answered = await ask(message, **request_)
    assert answered["answer"] == ANSWER.answer and models.asked == ["shopper"] and answered["tier"] == "fast"


async def test_a_request_for_a_person_is_handed_to_staff(monkeypatch: pytest.MonkeyPatch) -> None:
    route_to(monkeypatch, "human")
    models = Models(monkeypatch)
    answered = await ask("Cho mình gặp nhân viên")
    # Marked for the server to count; a model still answers, so the rest of the message and a contact draft are kept.
    assert answered["handoff"] is True and answered["answer"] == ANSWER.answer and models.asked == ["shopper"]


@pytest.mark.parametrize(("intent", "role", "tier"), [("search", "shopper", "fast"), ("compare", "advisor", "large")])
async def test_comparisons_get_the_large_model(
    monkeypatch: pytest.MonkeyPatch, intent: str, role: str, tier: str
) -> None:
    route_to(monkeypatch, intent)
    models = Models(monkeypatch)
    answered = await ask("RG Nu hay MG Nu đáng mua hơn?")
    assert models.asked == [role] and answered["tier"] == tier


async def test_over_the_daily_budget_the_large_model_is_not_used(monkeypatch: pytest.MonkeyPatch) -> None:
    route_to(monkeypatch, "compare")
    models = Models(monkeypatch, failing={"shopper"})
    settings = {"dailyBudgetVnd": 50_000, "spentTodayVnd": 50_000}
    with pytest.raises(TimeoutError):
        await ask("So sánh giúp mình", settings=settings)
    assert models.asked == ["shopper"]  # no fallback to the larger model either
    models.failing = set()
    answered = await ask("So sánh giúp mình", settings=settings)
    assert answered["overBudget"] is True and answered["tier"] == "fast"
    under = await ask("So sánh giúp mình", settings={**settings, "spentTodayVnd": 49_999})
    assert "overBudget" not in under and under["tier"] == "large"


@pytest.mark.parametrize(
    ("intent", "first", "second"), [("search", "shopper", "advisor"), ("compare", "advisor", "shopper")]
)
async def test_each_chat_model_is_the_others_fallback(
    monkeypatch: pytest.MonkeyPatch, intent: str, first: str, second: str
) -> None:
    route_to(monkeypatch, intent)
    models = Models(monkeypatch, failing={first})
    answered = await ask("Tìm giúp mình")
    assert models.asked == [first, second] and answered["answer"] == ANSWER.answer


async def test_a_model_that_forgot_to_answer_is_asked_once_more_for_the_answer_alone(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    route_to(monkeypatch, "search")
    schemas: list[str] = []

    def structured(schema: type, **_options: Any) -> Mock:
        async def invoke(_messages: Any, _config: Any) -> dict[str, Any]:
            schemas.append(schema.__name__)
            has_way_out = "reads" in schema.model_fields  # type: ignore[attr-defined]
            return {
                "parsed": None
                if has_way_out
                else decisions.FinalDecision(actions=[], productIds=[], answer="Có 2 mẫu."),
                "raw": None,
            }

        return Mock(ainvoke=invoke)

    monkeypatch.setattr(llm, "chat_model", lambda _role: Mock(with_structured_output=structured))
    monkeypatch.setattr(llm, "model_name", lambda _role: "the only model")
    answered = await ask("Tìm kit còn hàng", observations=[{"tool": "search_products"}])
    assert schemas == ["Decision", "FinalDecision"]
    assert answered["answer"] == "Có 2 mẫu." and answered["reads"] == []


async def test_a_model_that_prepared_a_message_and_forgot_to_say_so_is_asked_for_the_answer(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    route_to(monkeypatch, "account")
    schemas: list[str] = []
    contact = {"kind": "contact", "message": "Shop còn giữ hàng không?"}

    def structured(schema: type, **_options: Any) -> Mock:
        async def invoke(_messages: Any, _config: Any) -> dict[str, Any]:
            schemas.append(schema.__name__)
            if len(schemas) == 1:
                return {"parsed": None, "raw": AIMessage(json.dumps({"reads": [], "actions": [contact]}))}
            return {"parsed": schema(actions=[contact], productIds=[], answer="Mời bạn xem lại."), "raw": None}

        return Mock(ainvoke=invoke)

    monkeypatch.setattr(llm, "chat_model", lambda _role: Mock(with_structured_output=structured))
    monkeypatch.setattr(llm, "model_name", lambda _role: "the only model")
    answered = await ask("Soạn giúp tôi lời nhắn cho cửa hàng")
    assert schemas == ["Decision", "FinalDecision"]
    assert answered["answer"] == "Mời bạn xem lại." and answered["actions"][0]["kind"] == "contact"


async def test_the_owner_chooses_a_tiers_model_and_the_model_never_sees_the_settings(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    route_to(monkeypatch, "search")
    models = Models(monkeypatch)
    await ask("Tìm kit", settings={"models": {"fast": "gemini-3.8-flash"}, "dailyBudgetVnd": 90_000})
    assert models.asked == ["shopper:gemini-3.8-flash"]
    assert "settings" not in models.sent[0][1].content and "90000" not in models.sent[0][1].content


async def test_unusable_settings_fall_back_to_the_defaults(monkeypatch: pytest.MonkeyPatch) -> None:
    route_to(monkeypatch, "search")
    models = Models(monkeypatch)
    assert (await ask("Tìm kit", settings={"dailyBudgetVnd": "a lot"}))["tier"] == "fast"
    assert models.asked == ["shopper"]


def test_a_tier_only_takes_models_the_profile_uses(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LLM_PROFILE", "google")
    monkeypatch.setenv("GOOGLE_API_KEY", "test")
    from shop_agent.config import get_settings

    get_settings.cache_clear()
    llm.reset_caches()
    try:
        own = llm.chat_model(llm.ModelRole.SHOPPER)
        assert llm.chosen_model(llm.ModelRole.SHOPPER, "gemini-3.5-flash-lite") is own
        assert llm.chosen_model(llm.ModelRole.SHOPPER, "gemini-decision-2") is own  # priced, but not a chat model
        larger = llm.chosen_model(llm.ModelRole.SHOPPER, "gemini-3.8-flash")
        assert larger is not own and str(getattr(larger, "model", "")).endswith("gemini-3.8-flash")
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()
        llm.reset_caches()


async def test_an_order_the_web_may_have_cut_is_left_to_a_model(monkeypatch: pytest.MonkeyPatch) -> None:
    route_to(monkeypatch, None)
    models = Models(monkeypatch)
    items = [{"productName": f"Kit {n}", "quantity": 1} for n in range(8)]  # the web sends eight at most
    read = {"tool": {"kind": "my_order", "orderId": 885}, "data": {**ORDER, "items": items}}
    answered = await ask("Đơn 885", loggedIn=True, observations=[read])
    assert answered["tier"] == "fast" and models.asked == ["shopper"]


async def test_an_english_quantity_is_not_an_order_number(monkeypatch: pytest.MonkeyPatch) -> None:
    route_to(monkeypatch, None)
    Models(monkeypatch)
    assert (await ask("order 2", loggedIn=True, history=[{"role": "assistant", "text": "How many?"}]))["reads"] == []
    assert (await ask("order #2", loggedIn=True))["reads"] == [{"kind": "my_order", "orderId": 2}]


async def test_every_node_tells_what_its_models_cost(monkeypatch: pytest.MonkeyPatch) -> None:
    def cost(output_tokens: int) -> None:
        price = ModelPrice(input=1, output=1_000_000 / get_settings().llm_usd_vnd, cached=1)
        usage.record(role="r", tier=Tier.FAST, model="m", price=price, latency_ms=1, tokens=(0, 0, output_tokens))

    async def decide(*_: Any, **__: Any) -> dict[str, decision.DecisionAnswer]:
        cost(3)
        return {"intent": decision.DecisionAnswer(choice="other", confidence=0.95)}

    async def invoke(_messages: Any, _config: Any) -> dict[str, Any]:
        await asyncio.create_task(asyncio.to_thread(cost, 40))
        return {"parsed": ANSWER, "raw": None}

    model = Mock()
    model.with_structured_output.return_value.ainvoke = invoke
    monkeypatch.setattr(decision, "decide", decide)
    monkeypatch.setattr(llm, "chat_model", lambda _role: model)
    asked = {"request": {"message": "Tư vấn giúp mình", "readsAllowed": True}}
    updates = [update async for update in graph.astream(asked, stream_mode="updates")]
    assert [update[node]["costVnd"] for update in updates for node in update] == [3, 40]

    greeting = [u async for u in graph.astream({"request": {"message": "Xin chào"}}, stream_mode="updates")]
    assert greeting[-1]["plan"]["costVnd"] == 0
