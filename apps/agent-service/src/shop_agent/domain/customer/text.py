"""Vietnamese text as customers type it: with or without marks, composed or not. Rules match the plain form."""

from __future__ import annotations

import unicodedata


def composed(text: str) -> str:
    """Lower case, one form for each accented letter, single spaces."""
    return " ".join(unicodedata.normalize("NFKC", text).lower().split())


def plain(text: str) -> str:
    """`composed`, without marks: "Mật  khẩu" -> "mat khau"."""
    decomposed = unicodedata.normalize("NFKD", composed(text)).replace("đ", "d")
    return "".join(char for char in decomposed if not unicodedata.combining(char))
