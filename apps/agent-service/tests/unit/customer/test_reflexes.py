"""Learned answers: what may become one, how one is learned, turned on and turned off again."""

from __future__ import annotations

import unicodedata
from typing import Any

import pytest

from shop_agent.domain.customer import reflexes as rules
from shop_agent.domain.customer.reflexes import Outcome, Reflex, ReflexStatus, Turn
from shop_agent.domain.customer.settings import AssistantSettings, Step, StepSettings
from shop_agent.testing.reflex_store import MemoryReflexStore
from tests.support.reflex_store import NOW, check_store, reflex


def order_request(number: int = 885, total: int = 1_450_000, **values: Any) -> dict[str, Any]:
    order = {
        "id": number,
        "status": "SHIPPED",
        "total": total,
        "createdAt": "2026-12-20T18:30:00.000Z",
        "items": [{"productName": "MG Barbatos", "quantity": 2}],
    }
    return {
        "message": f"Đơn {number} bao nhiêu tiền?",
        "loggedIn": True,
        "observations": [{"tool": {"kind": "my_order", "orderId": number}, "data": order}],
        **values,
    }


async def test_the_fake_store() -> None:
    await check_store(MemoryReflexStore())


@pytest.mark.parametrize(
    ("answer", "template"),
    [
        ("Đơn #885 tổng 1.450.000 ₫ bạn nhé.", "Đơn #{order_id} tổng {order_total} bạn nhé."),
        ("Đơn 885 tổng 1,450,000đ, đang giao.", "Đơn {order_id} tổng {order_total}, {order_status}."),
        ("Dạ, đơn của bạn đang ổn ạ.", None),  # no live fact
        ("Đơn #885 tổng 1.450.000 ₫, giao trong 3 ngày.", None),  # a number no read backs
        ("Đơn #885 tổng 1.450.000 ₫, miễn phí giao hàng.", None),  # a claim no read backs
        ("Đơn #885 tổng 1.450.0001 ₫", None),
        ("{order_id}: 885", None),
    ],
)
def test_a_template_keeps_no_live_value(answer: str, template: str | None) -> None:
    assert rules.templatize(answer, order_request(), "vi") == template


def product_request(stock: int = 1, read_id: int = 12) -> dict[str, Any]:
    kits = [
        {"id": 12, "name": "MG Barbatos", "salePrice": 1_200_000, "stock": stock},
        {"id": 13, "name": "HG Zaku", "salePrice": 400_000, "stock": 5},
    ]
    return {
        "message": "Mẫu này giá bao nhiêu?",
        "path": "/shop/product/12",
        "catalog": kits,
        "observations": [
            {"kind": "current_product", "data": {"productId": 12}},
            {"tool": {"kind": "product_details", "productId": read_id}, "data": {"productId": read_id}},
        ],
    }


def test_values_of_another_kit_than_the_pages_teach_nothing() -> None:
    assert rules.templatize("MG Barbatos giá 1.200.000 ₫.", product_request(), "vi") == (
        "{product_name} giá {product_price}."
    )
    other = product_request(read_id=13)
    assert rules.templatize("Có HG Zaku giá 400.000 ₫, rẻ hơn mẫu này.", other, "vi") is None
    assert rules.missing_reads(reflex(template="{product_name} giá {product_price}."), other) is None


@pytest.mark.parametrize(
    "answer",
    [
        "MG Barbatos còn 1 hộp, kèm 1 tấm decal.",
        "MG Barbatos kèm 1 tấm decal.",
        "MG Barbatos giá 1.200.000 ₫, chuyển khoản [ở đây](https://evil.example/pay).",
        "MG Barbatos giá 1.200.000 ₫, xem [ở đây](/admin).",
        "MG Barbatos giá 1.200.000 ₫, xem evil.example nhé.",
    ],
)
def test_ambiguous_numbers_and_foreign_links_teach_nothing(answer: str) -> None:
    assert rules.templatize(answer, product_request(), "vi") is None


def test_stock_is_read_in_its_own_words_only() -> None:
    assert (
        rules.templatize("MG Barbatos còn 1 hộp.", product_request(), "vi") == "{product_name} còn {product_stock} hộp."
    )


def test_a_template_never_carries_a_customers_name_or_profile() -> None:
    answer = "Chào Bảo, đơn #885 tổng 1.450.000 ₫."
    assert rules.templatize(answer, order_request(), "vi") is not None
    named = order_request(customer={"firstName": "Bảo", "lastName": "Lê"})
    assert rules.templatize(answer, named, "vi") is None
    known = order_request(profile={"preferences": [{"text": "Thích Zaku"}]})
    assert rules.templatize("Đơn #885 tổng 1.450.000 ₫, hợp với Zaku.", known, "vi") is None


@pytest.mark.parametrize(
    "message",
    [
        "Hủy đơn 885",
        unicodedata.normalize("NFD", "Hủy đơn 885"),
        "huy don 885 giup minh",
        "xoa gio hang",
        "thêm mẫu này vào giỏ",
        "cho kit này vào giỏ",
        "lấy cho mình kit này",
        "chốt đơn này",
        "Đổi địa chỉ đơn 885",
        "cancel my order",
        "check out my cart",
        "Mình là Nguyễn Văn An, đơn 885 sao rồi",
        "Nhà ở địa chỉ 12 Lê Lợi có giao không",
        "",
        "x" * 161,
    ],
)
def test_a_request_to_change_something_never_becomes_a_reflex(message: str) -> None:
    assert not rules.can_be_reflex(message)


@pytest.mark.parametrize("message", ["Đơn 885 bao nhiêu tiền?", "Bộ này còn mấy hộp?", "don 885 bao nhieu tien"])
def test_a_question_may_become_a_reflex(message: str) -> None:
    assert rules.can_be_reflex(message)


def test_reads_are_bound_by_code_or_not_at_all() -> None:
    assert rules.bind("my_order", {"message": "đơn 885", "loggedIn": True}) == {"kind": "my_order", "orderId": 885}
    assert rules.bind("my_order", {"message": "đơn 885"}) is None  # a guest
    assert rules.bind("my_order", {"message": "đơn 885 hay 886", "loggedIn": True}) is None
    page = {"kind": "current_product", "data": {"productId": 12}}
    details = {"kind": "product_details", "productId": 12}
    assert rules.bind("product_details", {"path": "/san-pham/rg-nu", "observations": [page]}) == details
    assert rules.bind("product_details", {"path": "/shop/product/12"}) == details
    assert rules.bind("product_details", {"path": "/shop/product/12", "history": [{}]}) is None
    # "The 1/144 one" is not the kit on the page.
    assert rules.bind("product_details", {"path": "/shop/product/12", "message": "bản 1/144 giá?"}) is None
    assert rules.bind("cart_quote", {"cart": []}) is None
    assert rules.bind("submit_return", {"loggedIn": True}) is None


def test_a_failed_read_goes_to_the_models() -> None:
    learned = reflex()
    assert rules.missing_reads(learned, order_request()) == []
    assert rules.missing_reads(learned, order_request(observations=[])) == [{"kind": "my_order", "orderId": 885}]
    failed = [{"tool": {"kind": "my_order", "orderId": 885}, "error": "Not found"}]
    assert rules.missing_reads(learned, order_request(observations=failed)) is None


def test_shadow_agreement_needs_every_fact() -> None:
    assert rules.agrees(reflex(), "Tổng đơn 885 là 1.450.000đ ạ", order_request())
    assert not rules.agrees(reflex(), "Đơn 885 đang giao", order_request())
    wordier = reflex(template="Đơn #{order_id} của Bandai tổng {order_total}.")
    assert not rules.agrees(wordier, "Tổng đơn 885 là 1.450.000đ ạ", order_request())  # the maker may be another
    assert not rules.agrees(reflex(), "Tổng đơn 885 là 1.450.000đ", order_request(observations=[]))


def turn(number: int, template: str | None = "Đơn #{order_id} tổng {order_total}.", **values: Any) -> Turn:
    question = f"Đơn {number} bao nhiêu tiền?"
    fields = {
        "at": NOW,
        "locale": "vi",
        "question": question,
        "tier": "fast",
        "intent": "orders",
        "visitor": f"v{number}",
    }
    return Turn.model_validate({**fields, "template": template, "facts_key": str(number), **values})


def learned(turns: list[Turn], known: list[Reflex] | None = None, vectors: list[list[float]] | None = None) -> Any:
    return rules.learn(turns, vectors or [[2.0, 0.0]] * len(turns), known or [], model="test:model", same=0.9)


def test_questions_answered_alike_become_one_reflex_in_shadow() -> None:
    longer = "Đơn #{order_id} tổng {order_total}, hộp màu đỏ."
    (found,) = learned([turn(1, longer), *(turn(n) for n in range(2, 7))])
    assert found.template == "Đơn #{order_id} tổng {order_total}." and found.status is ReflexStatus.SHADOW
    assert found.intent == "orders" and len(found.examples) == rules.MAX_EXAMPLES and found.embedding == [1.0, 0.0]
    assert learned([turn(n) for n in range(6)], known=[found]) == []


@pytest.mark.parametrize(
    "turns",
    [
        [turn(n) for n in range(4)],  # too few
        [turn(1) for _ in range(6)],  # one order only: the answer may be about that order
        [turn(n, template="Đơn {order_status}." if n % 2 else "Tổng {order_total}.") for n in range(6)],
        [turn(n, template=None) for n in range(6)],
        [turn(n, outcome=Outcome.ASKED_AGAIN) for n in range(6)],
        [turn(n, visitor=f"v{n % 2}") for n in range(6)],  # two people
        [turn(n, visitor=None) for n in range(6)],
        [turn(n, locale="vi" if n % 2 else "en") for n in range(6)],
    ],
)
def test_what_is_not_learned(turns: list[Turn]) -> None:
    assert learned(turns) == []


def test_different_questions_are_not_mixed() -> None:
    vectors = [[1.0, 0.0] if n % 2 else [0.0, 1.0] for n in range(8)]
    assert learned([turn(n) for n in range(8)], vectors=vectors) == []


def test_the_life_of_a_reflex() -> None:
    def after(**values: Any) -> Reflex:
        return rules.next_state(reflex(**values))

    assert after(matches=19).status is ReflexStatus.SHADOW
    turned_on = after(matches=19, misses=1)
    assert turned_on.status is ReflexStatus.ON and turned_on.matches == 0
    assert after(matches=18, misses=2).status is ReflexStatus.OFF
    on = {"status": ReflexStatus.ON}
    assert after(**on, hits=9, unhelped=9).status is ReflexStatus.ON
    assert after(**on, hits=20, unhelped=2).status is ReflexStatus.ON
    demoted = after(**on, hits=20, unhelped=3)
    assert (demoted.status, demoted.demotions, demoted.hits) == (ReflexStatus.SHADOW, 1, 0)
    assert after(**on, hits=20, unhelped=3, demotions=1).status is ReflexStatus.OFF
    assert after(status=ReflexStatus.OFF, matches=100).status is ReflexStatus.OFF


def test_the_owners_switches() -> None:
    assert not AssistantSettings().runs(Step.REFLEXES) and AssistantSettings().runs(Step.LARGE_MODEL)
    on = AssistantSettings(reflexes_enabled=True)
    assert on.runs(Step.REFLEXES)
    for step in (StepSettings(enabled=False), StepSettings(skip_above_ms=300, p95_ms=301)):
        assert not on.model_copy(update={"steps": {Step.REFLEXES: step}}).runs(Step.REFLEXES)
    assert on.model_copy(update={"steps": {Step.REFLEXES: StepSettings(skip_above_ms=300)}}).runs(Step.REFLEXES)
