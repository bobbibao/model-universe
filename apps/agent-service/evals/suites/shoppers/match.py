"""How well the taught answers (data/reflexes/) recognise the questions of `questions.yaml`, with an embedding model.

    python -m evals.suites.shoppers.match --profile local-large [--more variants.yaml] [--show]

Needs the embedding model, no chat model. A question of a topic without an answer of its own belongs to a model. Measure
again for every embedding model and set `taught_question` of its profile: from there on nearly every answer is the right
one.
"""

from __future__ import annotations

import argparse
import asyncio
import os
from collections.abc import Sequence
from math import sumprod
from pathlib import Path
from typing import Any

import yaml

from shop_agent import llm
from shop_agent.agents.shopping.reflexes import TAUGHT_DIR
from shop_agent.domain.customer import taught
from shop_agent.domain.customer.reflexes import Reflex
from shop_agent.domain.customer.text import asked

QUESTIONS = Path(__file__).with_name("questions.yaml")


def _questions(file: Path, locale: str) -> list[tuple[str, str]]:
    topics: dict[str, Any] = (yaml.safe_load(file.read_text("utf-8")) or {}).get(locale) or {}
    return [
        (topic, line.strip()) for topic, about in topics.items() for line in about["ask"].splitlines() if line.strip()
    ]


async def _embed(texts: Sequence[str]) -> list[list[float]]:
    found: list[list[float]] = []
    for start in range(0, len(texts), 64):
        found += await llm.reflex_embeddings().aembed_documents(list(texts[start : start + 64]))
    return found


async def measure(locale: str, more: Path | None, show: bool) -> None:
    spec = llm.reflex_embedding_spec()
    entries = yaml.safe_load((TAUGHT_DIR / f"{locale}.yaml").read_text("utf-8"))
    answers = taught.read(entries, "en" if locale == "en" else "vi", spec.ref)
    owned = [(reflex, phrase) for reflex, phrases in answers.values() for phrase in phrases]
    vectors = await _embed([phrase for _, phrase in owned])
    known = {line.lower() for reflex, _ in answers.values() for line in reflex.examples}
    questions = [
        (topic, text)
        for file in (QUESTIONS, more)
        if file
        for topic, text in _questions(file, locale)
        if text.lower() not in known  # a sentence it was taught proves nothing
    ]
    right = wrong = missed = left = taken = 0
    for (topic, text), vector in zip(questions, await _embed([asked(q) for _, q in questions]), strict=True):
        best: dict[str, tuple[Reflex, float]] = {}
        for (reflex, _), phrase in zip(owned, vectors, strict=True):
            near = sumprod(vector, phrase)
            if reflex.id not in best or near > best[reflex.id][1]:
                best[reflex.id] = (reflex, near)
        nearest = sorted(best.values(), key=lambda found: -found[1])[:2]
        chosen = taught.chosen(nearest, spec.taught_question) if taught.can_be_taught(text) else None
        name = chosen.id.split("-", 2)[-1] if chosen else None
        if topic in entries:
            right += name == topic
            missed += name is None
            wrong += name not in {topic, None}
        else:
            left += name is None
            taken += name is not None
        if show and name not in {topic, None}:
            print(f"  {nearest[0][1]:.2f} {text!r}: {topic}, answered with {name}")
    print(
        f"{locale}: {right + wrong + missed} questions with an answer of their own: {right} right, {wrong} with "
        f"another one, {missed} left to a model. {left + taken} for a model: {taken} answered instead."
    )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--profile", required=True)
    parser.add_argument("--more", type=Path)
    parser.add_argument("--show", action="store_true")
    options = parser.parse_args()
    os.environ["REFLEX_EMBEDDING_PROFILE"] = options.profile

    async def both() -> None:
        for locale in ("vi", "en"):
            await measure(locale, options.more, options.show)

    asyncio.run(both())


if __name__ == "__main__":
    main()
