"""What is let through about a customer: the profile block of a turn, and the facts learned from what they said."""

from __future__ import annotations

import unicodedata
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest

from shop_agent.domain.customer.memory import (
    MAX_BLOCK_CHARS,
    CustomerProfile,
    Fact,
    FactKind,
    kept,
    merge,
    profile_block,
    refusal,
)
from shop_agent.domain.customer.sensitive import sensitive_kind
from shop_agent.domain.customer.settings import DataCategory, MemorySettings, assistant_settings

NOW = datetime(2026, 12, 22, 12, 0, tzinfo=UTC)
ALL_ON = MemorySettings(enabled=True, categories={category: True for category in DataCategory})


def fact(text: str = "Thích dòng RG", quote: str = "mình thích dòng RG", days_old: int = 0, **values: Any) -> Fact:
    return Fact.model_validate(
        {
            "kind": FactKind.INTEREST,
            "text": text,
            "quote": quote,
            "learned_at": NOW - timedelta(days=days_old),
            **values,
        }
    )


PROFILE = CustomerProfile.model_validate(
    {
        "orders": [
            {
                "id": 885,
                "status": "DELIVERED",
                "total": 1_450_000,
                "createdAt": "2026-12-01T18:30:00Z",
                "items": ["MG Barbatos"],
            }
        ],
        "wishlist": ["RG Nu Gundam"],
        "viewed": ["PG Unleashed RX-78"],
        "points": 120,
        "addresses": ["12 Lê Lợi, Quận 1, TP.HCM"],
        "reviews": ["RG Hi-Nu: 5 sao"],
        "returns": ["Đơn #700: thiếu phụ kiện"],
        "habits": {
            "lines": ["Gundam UC"],
            "grades": ["RG", "MG"],
            "priceBand": {"minVnd": 800_000, "maxVnd": 1_500_000},
            "condition": "new",
            "daysBetweenOrders": 45,
            "lastPurchaseAt": "2026-12-01T18:30:00Z",
        },
        "preferences": [fact().model_dump(mode="json", by_alias=True)],
    }
)
EXPECTED = {
    DataCategory.ORDERS: "Order #885 on 2026-12-02: DELIVERED, 1.450.000 ₫, MG Barbatos",
    DataCategory.WISHLIST: "RG Nu Gundam",
    DataCategory.VIEWED: "PG Unleashed RX-78",
    DataCategory.POINTS: "Loyalty points: 120",
    DataCategory.ADDRESSES: "12 Lê Lợi",
    DataCategory.REVIEWS: "RG Hi-Nu: 5 sao",
    DataCategory.RETURNS: "thiếu phụ kiện",
    DataCategory.HABITS: "Usual price: 800.000 ₫ to 1.500.000 ₫",
    DataCategory.PREFERENCES: "Said (interest): Thích dòng RG",
}


def test_every_category_has_its_switch() -> None:
    assert set(EXPECTED) == set(DataCategory)
    everything = profile_block(PROFILE, ALL_ON, NOW)
    for category, text in EXPECTED.items():
        assert text in everything
        without = ALL_ON.model_copy(update={"categories": {**ALL_ON.categories, category: False}})
        assert text not in profile_block(PROFILE, without, NOW)
        alone = MemorySettings(categories={other: other is category for other in DataCategory})
        block = profile_block(PROFILE, alone, NOW)
        assert text in block and not any(other in block for c, other in EXPECTED.items() if c is not category)


def test_the_kill_switch_and_missing_settings_send_nothing() -> None:
    assert profile_block(PROFILE, ALL_ON.model_copy(update={"enabled": False}), NOW) == ""
    assert profile_block(PROFILE, assistant_settings({})[0].memory, NOW) == ""  # today's web sends no settings


def test_once_settings_are_sent_everything_is_on_but_what_the_admin_switched_off() -> None:
    settings, valid = assistant_settings({"settings": {}})
    assert valid and profile_block(PROFILE, settings.memory, NOW) == profile_block(PROFILE, ALL_ON, NOW)
    settings, _ = assistant_settings({"settings": {"memory": {"categories": {"orders": False}}}})
    block = profile_block(PROFILE, settings.memory, NOW)
    assert "Order #885" not in block and "Loyalty points" in block
    settings, valid = assistant_settings({"settings": {"memory": {"categories": {"order": False}}}})
    assert not valid and not settings.memory.enabled  # a misspelt switch must not leave its category on


SENSITIVE = [
    ("CCCD của mình là 079204012345", "government id"),
    ("số của mình 079 204 012 345", "government id"),
    ("Hộ chiếu C1234567", "government id"),
    ("thẻ 4111 1111 1111 1111", "card number"),
    ("STK 0071000123456 Vietcombank", "bank account"),
    ("chuyển VCB 0071000123456", "bank account"),
    ("mật khẩu của mình là gundam78", "password or one-time code"),
    ("OTP 449211", "password or one-time code"),
    ("token eyJhbGciOiJIUzI1NiJ9.e30", "token or secret"),
    (unicodedata.normalize("NFD", "mật khẩu là gundam78"), "password or one-time code"),
    ("mat  khau la gundam78", "password or one-time code"),
    ("mk: gundam78", "password or one-time code"),
    ("pass là gundam78", "password or one-time code"),
    ("mã xác thực 482913", "password or one-time code"),
    ("thẻ 4111.1111.1111.1111", "card number"),
    ("thẻ 4111 1111\n1111  1111 hạn 12 27", "card number"),
    ("079-203-001-234", "government id"),
    ("ho chieu C1234567", "government id"),
    ("vietcombank của mình là 0123 456 789", "bank account"),
    ("MB 0123456789", "bank account"),
    ("key sk-abcdef1234567890abcd", "token or secret"),
]


@pytest.mark.parametrize(("text", "kind"), SENSITIVE)
def test_sensitive_data_is_neither_sent_nor_stored(text: str, kind: str) -> None:
    assert sensitive_kind(text) == kind
    profile = CustomerProfile(wishlist=[text], preferences=[fact(text=text)], points=5)
    assert profile_block(profile, ALL_ON, NOW) == "Loyalty points: 5"
    assert refusal(fact(text="Thích RG", quote=text), [text]) == kind


@pytest.mark.parametrize(
    "text",
    [
        "Ngân sách khoảng 1.500.000đ",
        "MG 1/100 RX-93-2 Hi-Nu",
        "Kit có đèn LED dùng pin",
        "Đơn #1234567890",
        "RX-78 Mk II",
        "Pass lại kit cũ",
    ],
)
def test_ordinary_shop_talk_is_not_sensitive(text: str) -> None:
    assert sensitive_kind(text) is None


def test_a_fact_needs_the_customers_own_words() -> None:
    said = ["Chào shop, mình thích dòng RG, tầm 1.500.000đ."]
    assert refusal(fact(), said) is None
    assert refusal(fact("Ngân sách 1500000", "tầm 1.500.000đ", kind=FactKind.BUDGET), said) is None
    assert refusal(fact("Ngân sách 5.000.000", "tầm 1.500.000đ", kind=FactKind.BUDGET), said) == (
        "a number the customer did not give"
    )
    assert refusal(fact(quote="mình thích dòng MG"), said) == "the customer did not say it"
    assert refusal(fact(quote="..."), said) == "the customer did not say it"
    contact = "gọi mình 0912 345 678 nhé"
    assert refusal(fact("Muốn được gọi", contact), [contact]) == "contact details"


@pytest.mark.parametrize(
    "said",
    ["Mình bị tiểu đường nên ráp chậm", "Nhà mình theo đạo Phật", "Mình là đảng viên", "I have depression, kits help"],
)
def test_health_religion_and_politics_are_not_remembered(said: str) -> None:
    assert refusal(fact("Ráp kit để thư giãn", said), [said]) == "health, religion or politics"


def test_facts_expire_with_the_owners_retention() -> None:
    old, fresh = fact("Thích PG", days_old=91), fact(days_old=10)
    assert kept([old, fresh], 90, NOW) == [fresh]
    assert kept([old, fresh], None, NOW) == [fresh, old]
    block = profile_block(CustomerProfile(preferences=[old]), ALL_ON.model_copy(update={"retention_days": 90}), NOW)
    assert block == ""


def test_merging_forgets_what_was_taken_back_and_repeats_nothing() -> None:
    known = [fact("Thích RG", days_old=5), fact("Ngân sách 1 triệu", days_old=6)]
    new = fact("Thích MG")
    assert merge(known, [new, fact("thích rg!")], forgotten=[1, 99]) == [new, known[0]]


def test_the_block_stays_short() -> None:
    profile = CustomerProfile(preferences=[fact(f"Thích mẫu số {n} " + "x" * 120) for n in range(30)])
    block = profile_block(profile, ALL_ON, NOW)
    assert 0 < len(block) <= MAX_BLOCK_CHARS and "\n" in block
