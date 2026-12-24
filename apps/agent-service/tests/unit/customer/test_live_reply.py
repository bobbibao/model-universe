"""A reply is shown while it is written: products first, then text, and in the end exactly the returned decision."""

from __future__ import annotations

import json
from typing import Any

import httpx
import pytest
from langchain_core.language_models import BaseChatModel
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_openai import ChatOpenAI

from shop_agent.agents.shopping.decisions import Decision
from shop_agent.agents.shopping.live_reply import LiveReply, PartialDecisions

DECISION = {"reads": [], "actions": [], "productIds": [12, 99, 7], "answer": 'Xin chào 😀, có "hai" mẫu\nnhé.'}
FIELDS = set(Decision.model_fields)


def shown(events: list[dict[str, Any]]) -> tuple[list[int], str]:
    """What the customer sees after these events, applied as the server would."""
    products: list[int] = []
    answer = ""
    for event in events:
        if event["type"] == "restart":
            products, answer = [], ""
        elif event["type"] == "products":
            assert not answer, "products come before the text"
            products = event["productIds"]
        else:
            answer += event["delta"]
    return products, answer


def pieces(text: str, size: int = 5) -> list[str]:
    return [text[i : i + size] for i in range(0, len(text), size)]


def google(written: list[str]) -> BaseChatModel:
    def part(text: str) -> dict[str, Any]:
        return {"candidates": [{"content": {"role": "model", "parts": [{"text": text}]}, "index": 0}]}

    end = {"usageMetadata": {"promptTokenCount": 100, "candidatesTokenCount": 40, "totalTokenCount": 140}}
    end["candidates"] = [{"content": {"role": "model", "parts": []}, "index": 0, "finishReason": "STOP"}]  # type: ignore[assignment]
    transport = httpx.MockTransport(lambda _: sse([*map(part, written), end]))
    return ChatGoogleGenerativeAI(
        model="gemini-3.5-flash-lite",
        api_key="test",
        max_retries=0,
        client_args={"transport": transport},
    )


def openai(written: list[str]) -> BaseChatModel:
    def chunk(**fields: Any) -> dict[str, Any]:
        return {"id": "1", "object": "chat.completion.chunk", "created": 1, "model": "m", "choices": [], **fields}

    def part(n: int, text: str) -> dict[str, Any]:
        call = {"index": 0, "function": {"arguments": text}}
        if n == 0:
            call = {"index": 0, "id": "c", "type": "function", "function": {"name": "Decision", "arguments": text}}
        return chunk(choices=[{"index": 0, "delta": {"role": "assistant", "tool_calls": [call]}}])

    def answer(request: httpx.Request) -> httpx.Response:
        assert json.loads(request.content)["stream_options"] == {"include_usage": True}
        usage = chunk(usage={"prompt_tokens": 100, "completion_tokens": 40, "total_tokens": 140})
        return sse([*(part(n, text) for n, text in enumerate(written)), usage], done=True)

    return ChatOpenAI(
        model="m",
        api_key="test",
        base_url="https://model.test/v1",
        max_retries=0,
        stream_usage=True,
        http_async_client=httpx.AsyncClient(transport=httpx.MockTransport(answer)),
    )


def sse(events: list[dict[str, Any]], *, done: bool = False) -> httpx.Response:
    body = "".join(f"data: {json.dumps(event)}\n\n" for event in events) + ("data: [DONE]\n\n" if done else "")
    return httpx.Response(200, headers={"content-type": "text/event-stream"}, text=body)


@pytest.mark.parametrize(("build", "method"), [(google, "json_schema"), (openai, "function_calling")])
async def test_the_providers_clients_show_the_answer_in_pieces(build: Any, method: str) -> None:
    """`astream` alone gives everything at the end, so this fails if the pieces stop reaching the callback."""
    events: list[dict[str, Any]] = []
    live = LiveReply(events.append, {12, 7})
    structured = build(pieces(json.dumps(DECISION))).with_structured_output(Decision, method=method, include_raw=True)
    result: dict[str, Any] = {}
    async for part in structured.astream("hi", {"callbacks": [PartialDecisions(live, FIELDS)]}):
        result |= part
    assert events[0] == {"type": "products", "productIds": [12, 7]}  # 99 was never read from the shop
    assert len(events) > 4 and shown(events) == ([12, 7], DECISION["answer"])
    assert result["parsed"].answer == DECISION["answer"]
    assert result["raw"].usage_metadata["output_tokens"] == 40  # a streamed call still has its cost


def test_nothing_is_shown_until_the_products_are_complete() -> None:
    events: list[dict[str, Any]] = []
    live = LiveReply(events.append, {1, 12})
    unfinished: list[dict[str, Any]] = [{}, {"reads": []}, {"reads": [], "actions": [], "productIds": [1]}]
    for partial in unfinished:
        live.show_partial(partial, FIELDS)
    live.show_partial({"answer": "Có", "reads": [], "actions": [], "productIds": [1]}, FIELDS)  # another order
    assert events == []
    live.show({"reads": [], "actions": [], "productIds": [12], "answer": "Có"})
    assert shown(events) == ([12], "Có") and len(events) == 2


def test_a_round_that_asks_for_reads_shows_nothing() -> None:
    events: list[dict[str, Any]] = []
    live = LiveReply(events.append, {1})
    decision = {"reads": [{"kind": "store_policies"}], "actions": [], "productIds": [1], "answer": "Đợi mình xem nhé"}
    live.show_partial(decision, FIELDS)
    live.show(decision)
    assert events == []


def test_a_decision_that_differs_from_what_was_shown_starts_again() -> None:
    events: list[dict[str, Any]] = []
    live = LiveReply(events.append, {1, 2})
    live.show_partial({"reads": [], "actions": [], "productIds": [1], "answer": "Mẫu A"}, FIELDS)
    live.show({"productIds": [2], "answer": "Mẫu B"})
    assert {"type": "restart"} in events and shown(events) == ([2], "Mẫu B")
