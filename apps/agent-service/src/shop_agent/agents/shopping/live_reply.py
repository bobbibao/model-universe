"""Sends a reply while the model writes it: the product cards first, then the text.

The server asks for it with `request.stream` and reads LangGraph's `custom` stream mode. The events:

- `{"type": "products", "productIds": [...]}`: at most once, before any text; the server reads price and stock live;
- `{"type": "answer", "delta": "..."}`: the next piece of the answer;
- `{"type": "restart"}`: drop what was shown (the model failed halfway and another one answers).

The decision the graph returns stays the authority: together the events show exactly its answer and products. A round
that asks for reads shows nothing.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.messages import AIMessageChunk
from langchain_core.outputs import ChatGenerationChunk
from langchain_core.utils.json import parse_partial_json

Write = Callable[[dict[str, Any]], None]


def written_so_far(raw: AIMessageChunk) -> dict[str, Any]:
    """The decision as far as the model has written it, as JSON text or as the arguments of a tool call."""
    written = raw.text or next((call["args"] or "" for call in raw.tool_call_chunks), "")
    try:
        partial = parse_partial_json(written)
    except ValueError:
        return {}
    return partial if isinstance(partial, dict) else {}


class LiveReply:
    def __init__(self, write: Write, known_products: set[int]) -> None:
        self._write = write
        self._known = known_products
        self._products: list[int] = []
        self._answer = ""

    def show_partial(self, partial: dict[str, Any], fields: set[str]) -> None:
        """`fields` are the schema's. The answer comes last in it, so once it has begun the rest is complete; a model
        that writes in another order is shown at the end instead."""
        answer = partial.get("answer")
        complete = fields <= partial.keys() and list(partial)[-1] == "answer"
        if complete and isinstance(answer, str) and len(answer) > len(self._answer):
            self.show(partial)

    def show(self, decision: dict[str, Any]) -> None:
        """Sends what `decision` adds to what was sent."""
        reads, answer = decision.get("reads"), decision.get("answer")
        text = answer if isinstance(answer, str) and not reads else ""
        if text and "\ud800" <= text[-1] <= "\udbff":  # half of an emoji
            text = text[:-1]
        products = [] if reads else [p for p in decision.get("productIds") or [] if p in self._known]
        if not text.startswith(self._answer) or (self._answer and products != self._products):
            self.restart()
        if products != self._products:
            self._write({"type": "products", "productIds": products})
            self._products = products
        if delta := text[len(self._answer) :]:
            self._write({"type": "answer", "delta": delta})
            self._answer = text

    def restart(self) -> None:
        if self._answer or self._products:
            self._write({"type": "restart"})
        self._products, self._answer = [], ""


class PartialDecisions(BaseCallbackHandler):
    """Shows a decision while one model call writes it.

    It listens to the model because `with_structured_output(include_raw=True).astream` is no stream: its parser waits
    for the whole message. A failure here is only logged; `LiveReply.show` sends the rest at the end.
    """

    run_inline = True  # pieces must stay in order

    def __init__(self, live: LiveReply, fields: set[str]) -> None:
        self._live, self._fields = live, fields
        self._raw: AIMessageChunk | None = None

    def on_llm_new_token(self, token: Any, *, chunk: Any = None, **_: Any) -> None:
        if isinstance(chunk, ChatGenerationChunk) and isinstance(chunk.message, AIMessageChunk):
            self._raw = chunk.message if self._raw is None else self._raw + chunk.message
            self._live.show_partial(written_so_far(self._raw), self._fields)
