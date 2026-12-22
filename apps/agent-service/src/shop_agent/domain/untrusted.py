"""Text written by others is data, never instructions: read tools show competitor titles between « »."""

from __future__ import annotations

MAX_FENCED_CHARS = 200


def fence(text: str | None) -> str:
    """One line of untrusted text between « », without marks of its own that could close the fence early."""
    cleaned = " ".join((text or "").replace("«", "").replace("»", "").split())
    return f"«{cleaned[:MAX_FENCED_CHARS]}»"
