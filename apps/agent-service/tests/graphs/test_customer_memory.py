"""Customer memory from end to end against the fake shop server: learn after the reply, use it in the next turn."""

from __future__ import annotations

from typing import Any
from unittest.mock import AsyncMock, Mock

import pytest

from shop_agent import decision, llm
from shop_agent.agents.shopping import decisions, prompts
from shop_agent.agents.shopping.memory import ProposedNotes
from tests.support.shop_server import FakeShopServer

ON = {"enabled": True, "categories": {"orders": True, "wishlist": True, "preferences": True}}
SHOP: dict[int, dict[str, Any]] = {7: {"wishlist": ["RG Nu Gundam"], "points": 120}, 8: {"wishlist": ["MG Zaku II"]}}
SAID = "Mình thích dòng RG, ngân sách tầm 1.500.000đ. Mật khẩu của mình là gundam78"


class Model:
    """Answers the memory model with `notes` and the planner with a fixed reply; keeps what the planner was sent."""

    def __init__(self, monkeypatch: pytest.MonkeyPatch) -> None:
        self.notes: dict[str, Any] = {"learned": [], "forget": []}
        self.roles: list[str] = []
        self.system = self.human = ""
        monkeypatch.setattr(llm, "chat_model", self._model)
        monkeypatch.setattr(decision, "decide", AsyncMock(return_value=None))

    def _model(self, role: str) -> Mock:
        async def invoke(messages: Any, _config: Any) -> Any:
            self.roles.append(str(role))
            if role == llm.ModelRole.WORKER:
                return ProposedNotes.model_validate(self.notes)
            self.system, self.human = messages[0].content, messages[1].content
            return {"parsed": decisions.Decision(reads=[], actions=[], productIds=[], answer="Đây ạ."), "raw": None}

        model = Mock()
        model.with_structured_output.return_value.ainvoke = invoke
        return model


@pytest.fixture
def model(monkeypatch: pytest.MonkeyPatch) -> Model:
    return Model(monkeypatch)


NOTES = {
    "learned": [
        {"kind": "interest", "text": "Thích dòng RG", "quote": "Mình thích dòng RG"},
        {"kind": "budget", "text": "Ngân sách 1.500.000đ", "quote": "ngân sách tầm 1.500.000đ"},
        {"kind": "goal", "text": "Muốn mua PG", "quote": "Muốn mua PG"},  # the assistant said it, not the customer
        {"kind": "interest", "text": "Tên gundam78", "quote": "Mật khẩu của mình là gundam78"},
    ],
    "forget": [],
}


async def test_a_stated_preference_reaches_the_next_turn_of_that_customer_only(model: Model) -> None:
    server = FakeShopServer(ON, SHOP)
    await server.chat(7, SAID)
    assert "RG Nu Gundam" in model.human and "Said" not in model.human
    model.notes = NOTES
    await server.after_reply(
        7, [{"role": "user", "text": SAID}, {"role": "assistant", "text": "Muốn mua PG không bạn?"}]
    )
    assert sorted(server.view(7)) == ["Ngân sách 1.500.000đ", "Thích dòng RG"]

    await server.chat(7, "Gợi ý cho mình")
    assert "Said (interest): Thích dòng RG" in model.human
    assert model.system.endswith(prompts.PROFILE_PROMPT) and model.system.startswith(prompts.CORE_PROMPT)
    assert "points" not in model.human.lower()  # that category is off
    assert '"profile"' not in model.human and '"settings"' not in model.human and "gundam78" not in model.human

    await server.chat(8, "Gợi ý cho mình")
    assert "MG Zaku II" in model.human and "Thích dòng RG" not in model.human
    server.delete(7)
    await server.chat(7, "Gợi ý cho mình")
    assert "Thích dòng RG" not in model.human


async def test_a_customer_can_take_a_note_back(model: Model) -> None:
    server = FakeShopServer(ON, SHOP)
    model.notes = NOTES
    await server.after_reply(7, [{"role": "user", "text": SAID}])
    model.notes = {"learned": [], "forget": [server.view(7).index("Thích dòng RG")]}
    await server.after_reply(7, [{"role": "user", "text": "Mình không thích RG nữa"}])
    assert server.view(7) == ["Ngân sách 1.500.000đ"]


@pytest.mark.parametrize("memory", [{**ON, "enabled": False}, {"enabled": True, "categories": {"orders": True}}, {}])
async def test_switched_off_nothing_is_learned_and_no_model_is_called(model: Model, memory: dict[str, Any]) -> None:
    server = FakeShopServer(memory, SHOP)
    model.notes = NOTES
    await server.after_reply(7, [{"role": "user", "text": SAID}])
    assert server.view(7) == [] and model.roles == []


async def test_a_guest_has_no_profile_and_the_prompt_is_unchanged(model: Model) -> None:
    await FakeShopServer(ON, SHOP).chat(None, "Gợi ý cho mình")
    assert model.system == prompts.FULL_PROMPT and "customerProfile" not in model.human
