"""The language agents write to people in (`AGENT_LANGUAGE`), as prompts name it."""

from __future__ import annotations

LANGUAGES = {"vi": "Vietnamese", "en": "English"}


def language_name(code: str) -> str:
    return LANGUAGES.get(code, code)
