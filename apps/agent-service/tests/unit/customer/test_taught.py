"""The answers for customers that a person wrote: what the files may hold, and when one of them is given."""

from __future__ import annotations

from typing import Any

import pytest
import yaml

from shop_agent.agents.shopping.reflexes import TAUGHT_DIR
from shop_agent.domain.customer import reflexes, taught
from shop_agent.domain.customer.reflexes import Reflex, ReflexStatus
from shop_agent.domain.customer.slots import SLOTS, Locale, fill, slots_of
from shop_agent.domain.customer.text import asked
from shop_agent.testing.reflex_store import MemoryReflexStore
from tests.support.reflex_store import check_taught, reflex

# As the server sends it (apps/server, growth/mcp/tools/store-policies.ts).
FACTS = {
    "address": "730/126 Lê Đức Thọ, An Hội Đông, Gò Vấp, Thành phố Hồ Chí Minh",
    "hours": "08:00 – 22:00",  # noqa: RUF001
    "phone": "0373 725 104",
    "email": "contact@modeluniverse.vn",
    "depositPercent": 10,
    "cancelFeePercent": 50,
    "cancelFeeLeastVnd": 50_000,
    "paymentLinkMinutes": 30,
    "returnHours": 24,
    "freeShipping": [{"minOrderVnd": 500_000, "maxShippingVnd": 10_000}],
    "holdPercent": 20,
    "holdSteps": [{"fromPercent": 20, "days": 10}, {"fromPercent": 70, "days": 45}],
    "holdDaysMost": 45,
    "buybackPercent": 83,
    "pawnPercent": 50,
    "pawnDailyPercent": 0.3,
    "pointVnd": 40_000,
    "tiers": [{"name": "DIAMOND", "points": 10_000, "percent": 2}, {"name": "BRONZE", "points": 150, "percent": 0.5}],
    "reviewPoints": 15,
    "reviewPhotoPoints": 40,
    "reviewDays": 14,
}
POLICIES = {"observations": [{"tool": {"kind": "store_policies"}, "data": {"facts": FACTS}}]}
PRODUCT = {
    "id": 7,
    "name": "MNP-XH05",
    "brand": "Motor Nuclear",
    "scale": "1/100",
    "assemblyState": "unassembled",
    "salePrice": 1_500_000,
    "stock": 3,
}
ON_ITS_PAGE = [{"kind": "current_product", "data": {"productId": 7}}, *POLICIES["observations"]]


def on_a_product(**facts: Any) -> dict[str, Any]:
    return {"observations": ON_ITS_PAGE, "catalog": [{**PRODUCT, **facts}]}


ON_A_PRODUCT = on_a_product()
LOCALES: tuple[Locale, ...] = ("vi", "en")


def answers(locale: Locale) -> dict[str, tuple[Reflex, list[str]]]:
    return taught.read(yaml.safe_load((TAUGHT_DIR / f"{locale}.yaml").read_text("utf-8")), locale, "test:model")


async def test_the_fake_store() -> None:
    await check_taught(MemoryReflexStore())


@pytest.mark.parametrize("locale", LOCALES)
def test_every_answer_of_the_files_can_be_given(locale: Locale) -> None:
    seen: dict[str, str] = {}
    for name, (answer, phrases) in answers(locale).items():
        assert len(answer.examples) >= 3 and answer.status is ReflexStatus.ON and answer.taught
        for phrase in phrases:
            assert seen.setdefault(phrase, name) == name, f"{phrase!r} belongs to {seen[phrase]} and {name}"
        if not answer.template:
            continue
        text = fill(answer.template, ON_A_PRODUCT, locale)
        assert text is not None and "{" not in text, name
        assert reflexes.missing_reads(answer, ON_A_PRODUCT) == []
        about_a_product = "product_details" in reflexes.reads_of(answer.template)
        assert reflexes.missing_reads(answer, POLICIES) == (None if about_a_product else [])
        for example in answer.examples:
            assert taught.can_be_taught(example), example


def test_an_answer_writes_down_no_number_that_the_shop_can_tell() -> None:
    for name, (answer, _) in {**answers("vi"), **answers("en")}.items():
        for value in ("0373", "Lê Đức Thọ", "08:00", "22:00", "%", "24 giờ", "24 hours", "30 phút", "30 minutes", "₫"):
            assert value not in answer.template.replace("}%", "}"), f"{name} says {value} itself"


def test_the_page_of_a_product_answers_for_itself() -> None:
    def told(name: str, **facts: Any) -> str | None:
        answer, _ = answers("vi")[f"taught-vi-{name}"]
        return fill(answer.template, on_a_product(**facts), "vi")

    assert told("product_stock") == "Còn bạn nhé: shop còn 3 bộ MNP-XH05, giá 1.500.000 ₫."
    assert told("product_stock", stock=0) is None  # a model says what else there is
    assert told("product_built") == "MNP-XH05: chưa lắp, bạn tự ráp."
    assert told("product_built", assemblyState="painted") is None


def test_the_rules_as_people_read_them() -> None:
    shown = {name: fill("{" + name + "}", POLICIES, "vi") for name in SLOTS if SLOTS[name].read == "store_policies"}
    assert shown["pawn_daily"] == "0,3" and shown["point_vnd"] == "40.000 ₫"
    assert shown["freeship_tiers"] == "giảm tới 10.000 ₫ phí ship cho đơn từ 500.000 ₫"
    assert shown["hold_steps"] == "- Cọc từ 20%: giữ 10 ngày\n- Cọc từ 70%: giữ 45 ngày"
    assert shown["tier_lines"] == "- Kim cương, từ 10.000 điểm: thêm 2%\n- Đồng, từ 150 điểm: thêm 0,5%"
    assert (
        fill("{tier_lines}", POLICIES, "en")
        == "- Diamond, from 10,000 points: 2% more\n- Bronze, from 150 points: 0.5% more"
    )
    # A server that does not send them yet: a model answers.
    old = {"observations": [{"tool": {"kind": "store_policies"}, "data": {"payment": "…"}}]}
    assert fill("{deposit_percent}", old, "vi") is None
    assert slots_of("{deposit_percent}%") == ["deposit_percent"]


@pytest.mark.parametrize(
    "entries",
    [
        {"hours": {"asked": "mấy giờ mở cửa", "answer": "Mở {shop_ours}."}},
        {"order": {"asked": "đơn đâu", "answer": "Đơn #{order_id}."}},  # a customer's own data
        {"hours": {"asked": "mấy giờ mở cửa"}},
        {"to_a_model": {"asked": "giá bao nhiêu", "answer": "Không biết."}},
    ],
)
def test_a_file_with_a_mistake_is_refused(entries: dict[str, Any]) -> None:
    with pytest.raises(ValueError, match="no answer, or slots"):
        taught.read(entries, "vi", "test:model")


@pytest.mark.parametrize(
    ("message", "can"),
    [
        ("Shop ở đâu vậy?", True),
        ("hủy đơn có mất tiền không", True),  # a word for a change, but a question about the rule
        ("đơn 600k có freeship không", True),
        ("Hủy đơn 885 giúp mình", False),
        ("don hang 885 toi dau roi", False),
        ("Ship bao nhiêu? Có COD không?", False),
        ("Mình là Lan, địa chỉ shop ở đâu?", True),  # nothing of it is kept
        ("0901234567 gọi mình nhé", False),
        ("a" * 200, False),
    ],
)
def test_what_a_taught_answer_may_be_given_to(message: str, can: bool) -> None:
    assert taught.can_be_taught(message) is can


def test_a_doubtful_question_goes_to_a_model() -> None:
    first, second = reflex(taught=True), reflex(taught=True)
    model = reflex(taught=True, template="")
    assert taught.chosen([(first, 0.9), (second, 0.8)], 0.8) is first
    assert taught.chosen([(first, 0.76), (second, 0.5)], 0.8) is first  # a little farther, but nothing else is near
    assert taught.chosen([(first, 0.76), (second, 0.72)], 0.8) is None
    assert taught.chosen([(first, 0.74), (second, 0.5)], 0.8) is None
    assert taught.chosen([(first, 0.9), (second, 0.88)], 0.8) is None  # two answers are as near
    assert taught.chosen([(model, 0.95), (first, 0.8)], 0.8) is None
    assert taught.chosen([], 0.8) is None


@pytest.mark.parametrize(
    ("typed", "meant"),
    [
        ("đc shop ở đâu z ạ", "địa chỉ ở đâu"),
        ("coc bn v shop", "coc bao nhieu"),  # typed without marks, so the short form too
        ("cọc bn v shop", "cọc bao nhiêu"),
        ("ship tới quận 7 bao nhiu", "ship tới quận 7 bao nhiêu"),
        ("quen pass roi shop oi", "quen mat khau roi"),
        ("đơn của mình tới đâu rồi", "đơn của mình tới đâu rồi"),  # their own, so the word stays
        ("shop ơiiiii", "shop ơi"),
    ],
)
def test_a_question_is_compared_without_the_way_it_was_typed(typed: str, meant: str) -> None:
    assert asked(typed) == meant


async def test_a_taught_answer_that_does_not_help_is_switched_off() -> None:
    answer = reflex(taught=True, status=ReflexStatus.ON, hits=reflexes.MIN_HITS, unhelped=2)
    assert reflexes.next_state(answer).status is ReflexStatus.OFF


def test_in_a_conversation_a_sentence_has_to_be_nearer_and_nothing_is_said_twice() -> None:
    first, second = (reflex(id=name, template=f"Đây là câu trả lời số {name} của shop.") for name in "ab")
    before = [{"role": "user", "text": "chào shop"}, {"role": "assistant", "text": "Chào bạn!"}]
    assert taught.chosen([(first, 0.76), (second, 0.5)], 0.8, before) is None  # "giờ làm sao" is near "giờ làm việc"
    assert taught.chosen([(first, 0.9), (second, 0.5)], 0.8, before) is first
    said = [*before, {"role": "assistant", "text": first.template}]
    assert taught.chosen([(first, 0.9), (second, 0.5)], 0.8, said) is None
    assert taught.chosen([(second, 0.9), (first, 0.5)], 0.8, said) is second


@pytest.mark.parametrize("message", ["thôi hủy đơn đó đi", "cọc bao nhiêu để giữ con này", "can I return that"])
def test_what_points_back_is_for_a_model(message: str) -> None:
    assert taught.can_be_taught(message)
    assert not taught.can_be_taught(message, [{"role": "user", "text": "..."}])


def test_nobody_is_promised_a_deposit_that_the_shop_keeps_in_part() -> None:
    answers_on_it: tuple[tuple[Locale, str], ...] = (
        ("vi", "deposit_refund"),
        ("vi", "cancel_policy"),
        ("en", "cancel_policy"),
    )
    for locale, name in answers_on_it:
        answer, _ = answers(locale)[f"taught-{locale}-{name}"]
        text = fill(answer.template, POLICIES, locale)
        assert text is not None and "50%" in text and "50.000 ₫" in text
