"""Redacts personal data in what an agent reads and writes (`domain/pii.py` has the patterns)."""

from __future__ import annotations

from langchain.agents.middleware import PIIMiddleware


def redact(pii_type: str, detector: str | None = None) -> PIIMiddleware:
    """Redact this kind of personal data in what the agent reads (input, tool results) and writes."""
    return PIIMiddleware(
        pii_type, strategy="redact", detector=detector, apply_to_tool_results=True, apply_to_output=True
    )
