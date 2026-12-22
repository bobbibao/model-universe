"""How close the embedding model of learned answers puts two customer questions (`shop_agent.llm.reflex_embeddings`)."""

from __future__ import annotations

from math import sqrt, sumprod
from typing import Any

from langchain_core.messages import HumanMessage

from evals.evaluators import CaseOutput
from shop_agent import llm
from shop_agent.domain.customer.reflexes import question_key


async def run_case(case: dict[str, Any], profile: str) -> CaseOutput:
    threshold = llm.reflex_embedding_spec().same_question
    pair = [question_key(question) for question in case["questions"]]
    a, b = [await llm.reflex_embeddings().aembed_query(question) for question in pair]
    similarity = sumprod(a, b) / sqrt(sumprod(a, a) * sumprod(b, b))
    return CaseOutput(
        messages=[HumanMessage("\n".join(pair))],
        structured={"same": similarity >= threshold},
        final_text=f"{profile}: similarity {similarity:.3f}, threshold {threshold}",
    )
