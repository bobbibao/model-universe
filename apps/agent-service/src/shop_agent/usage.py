"""Records every model call: graph, tier, model, tokens, latency and cost in whole VND.

`llm` attaches a `CallRecorder` to each chat model it builds, so a call is recorded wherever it is made (agent, graph
node, subagent, fallback); `decision` records its own HTTP calls with `record`. The records go to the configured
`ModelCallLog`: the structured log today, the shop server once it has an endpoint for them.
"""

from __future__ import annotations

import time
from collections.abc import Callable, Iterator, Mapping
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.outputs import ChatGeneration, LLMResult

from shop_agent.config import get_settings
from shop_agent.domain.model_calls import ModelCall, ModelCallLog, ModelPrice, Tier, cost_vnd
from shop_agent.logging import get_logger

logger = get_logger(__name__)

UNKNOWN_GRAPH = "unknown"
PriceOf = Callable[[str], ModelPrice | None]


class StructuredLog:
    """One log line per call."""

    def record(self, call: ModelCall) -> None:
        logger.info("model call", **call.model_dump(mode="json", exclude={"at"}))


_log: ModelCallLog = StructuredLog()


def set_log(log: ModelCallLog) -> ModelCallLog:
    """Use `log` from now on; returns the one it replaces."""
    global _log  # process-wide, like the structured logger it defaults to
    previous, _log = _log, log
    return previous


@dataclass
class Spent:
    vnd: int = 0


_spent: ContextVar[Spent | None] = ContextVar("spent", default=None)


@contextmanager
def spending() -> Iterator[Spent]:
    """Adds up what the calls made inside cost, those of tasks started inside included. A call without a price in the
    table counts as 0."""
    spent = Spent()
    token = _spent.set(spent)
    try:
        yield spent
    finally:
        _spent.reset(token)


def labelled(graph: Any, name: str) -> Any:
    """`graph` with its id on every run, so the calls made inside it are recorded under that id."""
    return graph.with_config(metadata={"graph": name})


def record(
    *,
    role: str,
    tier: Tier,
    model: str,
    price: ModelPrice | None,
    latency_ms: int,
    tokens: tuple[int, int, int] = (0, 0, 0),
    first_token_ms: int | None = None,
    metadata: Mapping[str, Any] | None = None,
    ok: bool = True,
) -> None:
    """`tokens` is (input, cached, output). A failing log is reported and swallowed: it must not fail the answer."""
    metadata = metadata or {}
    input_tokens, cached_tokens, output_tokens = tokens
    cost = 0
    if price is not None:
        cost = cost_vnd(
            price,
            get_settings().llm_usd_vnd,
            input_tokens=input_tokens,
            cached_tokens=cached_tokens,
            output_tokens=output_tokens,
        )
    if (spent := _spent.get()) is not None:
        spent.vnd += cost
    thread_id = metadata.get("thread_id")
    call = ModelCall(
        at=datetime.now(UTC),
        graph=str(metadata.get("graph") or UNKNOWN_GRAPH),
        role=role,
        tier=tier,
        model=model,
        thread_id=str(thread_id) if thread_id else None,
        input_tokens=input_tokens,
        cached_tokens=cached_tokens,
        output_tokens=output_tokens,
        latency_ms=latency_ms,
        first_token_ms=first_token_ms,
        cost_vnd=cost,
        priced=price is not None,
        price_verified=price is not None and price.verified,
        ok=ok,
    )
    try:
        _log.record(call)
    except Exception as exc:
        logger.warning("model call not recorded", error=type(exc).__name__)


def elapsed_ms(started: float) -> int:
    return round((time.monotonic() - started) * 1000)


@dataclass
class _Run:
    started: float
    metadata: dict[str, Any]
    first_token_ms: int | None = None


class CallRecorder(BaseCallbackHandler):
    """Attached to one chat model, so it knows the role, tier and model of every call it sees."""

    run_inline = True  # it only reads counters: no thread hop per call

    def __init__(self, *, role: str, tier: Tier, model: str, price_of: PriceOf) -> None:
        self.role, self.tier, self.model, self.price_of = role, tier, model, price_of
        self._runs: dict[UUID, _Run] = {}

    def on_chat_model_start(
        self,
        serialized: Any,
        messages: Any,
        *,
        run_id: UUID,
        metadata: dict[str, Any] | None = None,
        **_: Any,
    ) -> None:
        self._runs[run_id] = _Run(time.monotonic(), dict(metadata or {}))

    def _first_token(self, run_id: UUID) -> None:
        run = self._runs.get(run_id)
        if run is not None and run.first_token_ms is None:
            run.first_token_ms = elapsed_ms(run.started)

    def on_llm_new_token(self, token: Any, *, run_id: UUID, **_: Any) -> None:
        self._first_token(run_id)

    def on_stream_event(self, event: Any, *, run_id: UUID, **_: Any) -> None:
        if event.get("event") == "content-block-delta":
            self._first_token(run_id)

    def on_llm_end(self, response: LLMResult, *, run_id: UUID, **_: Any) -> None:
        self._finish(run_id, _tokens(response), ok=True)

    def on_llm_error(self, error: BaseException, *, run_id: UUID, **_: Any) -> None:
        self._finish(run_id, (0, 0, 0), ok=False)

    def _finish(self, run_id: UUID, tokens: tuple[int, int, int], *, ok: bool) -> None:
        run = self._runs.pop(run_id, None)
        if run is None:
            return
        record(
            role=self.role,
            tier=self.tier,
            model=self.model,
            price=self.price_of(self.model),
            latency_ms=elapsed_ms(run.started),
            tokens=tokens,
            first_token_ms=run.first_token_ms,
            metadata=run.metadata,
            ok=ok,
        )


def _tokens(response: LLMResult) -> tuple[int, int, int]:
    total = [0, 0, 0]
    for generations in response.generations:
        for generation in generations:
            usage = generation.message.usage_metadata if isinstance(generation, ChatGeneration) else None  # type: ignore[union-attr, attr-defined, unused-ignore]
            if usage:
                total[0] += usage.get("input_tokens") or 0
                total[1] += (usage.get("input_token_details") or {}).get("cache_read") or 0
                total[2] += usage.get("output_tokens") or 0
    return total[0], total[1], total[2]
