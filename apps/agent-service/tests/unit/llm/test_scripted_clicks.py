"""The scripted answers of the click tests keep to what a model may do: read first, name only what was read, propose."""

import json
from typing import Any

import pytest
from langchain_core.messages import HumanMessage

from shop_agent.agents.shopping.decisions import Decision
from shop_agent.testing.script_fns import copilot_answer
from shop_agent.testing.shopper import answer


def ask(message: str, **request: Any) -> Decision:
    asked = HumanMessage(json.dumps({"message": message, "readsAllowed": True, **request}))
    return Decision.model_validate(answer(messages=[asked], metadata={}, tools=None)["structured"])


def test_shopper_reads_before_it_recommends_and_leaves_out_what_is_sold_out() -> None:
    first = ask("Tìm mô hình dưới 5 triệu")
    assert (first.reads[0].kind, first.reads[0].maxPrice, first.answer) == ("search_products", 5_000_000, "")
    catalog = [{"id": 1, "name": "Còn", "stock": 2}, {"id": 2, "name": "Hết", "stock": 0}]
    then = ask("Tìm mô hình dưới 5 triệu", observations=[{"tool": "search_products"}], catalog=catalog)
    assert then.productIds == [1]
    assert "Hết" not in then.answer


@pytest.mark.parametrize(
    ("message", "kind"),
    [
        ("Đề xuất thêm 1 mô hình #7 (Mẫu) vào giỏ của tôi.", "cart_add"),
        ("Lưu mô hình #7 (Mẫu) vào danh sách yêu thích", "wishlist_add"),
        ("Soạn giúp tôi lời nhắn cho cửa hàng", "contact"),
    ],
)
def test_shopper_proposes_what_was_asked_and_says_that_nothing_happened(message: str, kind: str) -> None:
    turn = ask(message)
    assert [action.kind for action in turn.actions] == [kind]
    assert "chưa thay đổi gì" in turn.answer


def test_copilot_takes_the_product_from_the_question() -> None:
    step = copilot_answer(messages=[HumanMessage("Giảm giá 5% cho mẫu MU-AB-1 trong 7 ngày.")], metadata={}, tools=None)
    assert isinstance(step, dict)
    assert step["tool_calls"][0] == {
        "name": "apply_discount",
        "args": {"skus": ["MU-AB-1"], "percent": 5, "duration_days": 7},
    }
