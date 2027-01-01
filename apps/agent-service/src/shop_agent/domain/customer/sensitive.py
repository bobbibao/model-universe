"""What the shop's agents never read or store about anyone: government ids, bank and card numbers, passwords, codes,
tokens and secrets. It errs on refusing: a harmless line that looks like one of these is dropped too."""

from __future__ import annotations

import re

from shop_agent.domain.customer.text import plain

_BANKS = "vcb|vietcombank|tcb|techcombank|mb|mbbank|acb|bidv|vietinbank|ctg|agribank|tpbank|vpbank|sacombank|momo"
# Matched on the plain form (`text.plain`): no marks, lower case, single spaces.
_PATTERNS: dict[str, re.Pattern[str]] = {
    # "pin" and "pass" alone are a battery and "sell on"; "mk" alone is a mobile suit's mark.
    "password or one-time code": re.compile(
        r"mat khau|password|passcode|passwd|\botp\b|\bcvv2?\b|\bcvc\b|\bma pin\b|\bpin code\b"
        r"|\bma (xac nhan|xac thuc|bao mat)\b|\b(verification|security) code\b|\b(pass|mk|pin) ?(:|=|la\b|is\b)"
    ),
    "token or secret": re.compile(
        r"\beyj[\w-]{8,}|\b(sk|pk|rk|whsec)[-_][\w-]{12,}|\bgh[opsur]_\w{20,}|\bakia[0-9a-z]{12,}|\baiza[\w-]{20,}"
        r"|\bbearer \S{8,}|-----begin|\b(?=\w*\d)(?=\w*[a-z])\w{32,}\b"
    ),
    "government id": re.compile(
        r"(?<!\d)0(?:[ .-]*\d){11}(?!\d)"  # a citizen id (CCCD) is 12 digits and starts with 0
        r"|cccd|cmnd|can cuoc|chung minh (nhan dan|thu)|ho chieu|passport|citizen id|national id"
    ),
    "bank account": re.compile(
        r"\bstk\b|so tai khoan|tai khoan ngan hang|bank account|account (number|no)"
        rf"|\b({_BANKS}|mb bank)\b\D{{0,25}}\d(?:[ .-]*\d){{5,}}"
    ),
}
_LONG_NUMBER = re.compile(r"\d(?:[ .-]*\d){12,}")

# Personal topics a shop has no reason to remember. Words catch the plain cases; the memory prompt asks for the rest.
_PRIVATE_TOPICS = re.compile(
    r"\b(benh|ung thu|tieu duong|tram cam|tu ky|khuyet tat|mang thai|co bau|uong thuoc|dieu tri"
    r"|ton giao|cong giao|phat giao|phat tu|tin lanh|hoi giao|theo dao|di le"
    r"|chinh tri|dang vien|dang phai|bau cu|bieu tinh"
    r"|illness|disease|cancer|diabet\w*|depress\w*|autis\w*|disab\w*|pregnan\w*|medication|diagnos\w*"
    r"|religio\w*|christian|catholic|buddhist|muslim|politic\w*|elections?|communist)\b"
)


def _luhn(digits: str) -> bool:
    doubled = [int(d) if i % 2 == 0 else sum(divmod(int(d) * 2, 10)) for i, d in enumerate(reversed(digits))]
    return sum(doubled) % 10 == 0


def _has_card(text: str) -> bool:
    """A card may stand next to other digits (its expiry date), so every stretch of 13 to 19 digits is checked."""
    for match in _LONG_NUMBER.finditer(text):
        digits = re.sub(r"\D", "", match.group())
        for start in range(len(digits) - 12):
            if any(_luhn(digits[start : start + size]) for size in range(13, min(19, len(digits) - start) + 1)):
                return True
    return False


def private_topic(text: str) -> bool:
    """Whether it says something about health, religion or politics."""
    return bool(_PRIVATE_TOPICS.search(plain(text)))


def sensitive_kind(text: str) -> str | None:
    """What makes this text unfit to store or send, or None."""
    searched = plain(text)
    for kind, pattern in _PATTERNS.items():
        if pattern.search(searched):
            return kind
    return "card number" if _has_card(searched) else None
