"""What the shop's agents never read or store about anyone: government ids, bank and card numbers, passwords, codes,
tokens and secrets. It errs on refusing: a harmless line that looks like one of these is dropped too."""

from __future__ import annotations

import re

# Words that announce a secret, not a secret. "pin" alone is a battery.
_ANNOUNCES_SECRET = (
    r"mật khẩu|mat khau|password|passcode|passwd|mã otp|ma otp|\botp\b|\bcvv2?\b|\bcvc\b|mã pin|\bpin code\b"  # noqa: S105
)
_PATTERNS: dict[str, re.Pattern[str]] = {
    "password or one-time code": re.compile(_ANNOUNCES_SECRET, re.IGNORECASE),
    "token or secret": re.compile(
        r"\beyJ[\w-]{8,}|\b(sk|pk|rk|whsec)[-_][\w-]{12,}|\bgh[opsur]_\w{20,}|\bAKIA[0-9A-Z]{12,}|\bAIza[\w-]{20,}"
        r"|\bbearer\s+\S{8,}|-----BEGIN|\b(?=\w*\d)(?=\w*[A-Za-z])\w{32,}\b",
        re.IGNORECASE,
    ),
    "government id": re.compile(
        r"(?<!\d)0\d{2}[ .]?\d{3}[ .]?\d{3}[ .]?\d{3}(?!\d)"  # a citizen id (CCCD) is 12 digits and starts with 0
        r"|(cccd|cmnd|căn cước|can cuoc|chứng minh (nhân dân|thư)|hộ chiếu|passport|citizen id|national id)",
        re.IGNORECASE,
    ),
    "bank account": re.compile(
        r"(stk|số tài khoản|so tai khoan|tài khoản ngân hàng|bank account|account (number|no))"
        r"|\b(vcb|vietcombank|tcb|techcombank|mb ?bank|acb|bidv|vietinbank|tpbank|vpbank|sacombank|momo)\W{0,3}\d{6,}",
        re.IGNORECASE,
    ),
}
_CARD = re.compile(r"(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)")


def _luhn(digits: str) -> bool:
    doubled = [int(d) if i % 2 == 0 else sum(divmod(int(d) * 2, 10)) for i, d in enumerate(reversed(digits))]
    return sum(doubled) % 10 == 0


def sensitive_kind(text: str) -> str | None:
    """What makes this text unfit to store or send, or None."""
    for kind, pattern in _PATTERNS.items():
        if pattern.search(text):
            return kind
    cards = (re.sub(r"\D", "", match.group()) for match in _CARD.finditer(text))
    return "card number" if any(_luhn(card) for card in cards) else None
