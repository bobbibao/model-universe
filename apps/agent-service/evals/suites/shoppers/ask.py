"""Plays the customers of `questions.yaml` against a running shop (`pnpm dev`), over the same address as the browser.

    python -m evals.suites.shoppers.ask --out answers.jsonl [--topic hold --topic cod] [--at-once 2]

Every question comes from a visitor of its own. For development only: it puts words into the shop's journal. Each line
of the result holds the question, the answer, what was read and how long it took; `says` and `never` are checked, the
rest is for a person to read.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import re
import time
from pathlib import Path
from typing import Any

import httpx
import yaml

QUESTIONS = Path(__file__).with_name("questions.yaml")
PASSWORD = "Customer@123"  # noqa: S105  the made-up customers of tooling/dev/sample


def cases(topics: list[str] | None, most: int | None = None) -> list[dict[str, Any]]:
    found = []
    for locale, by_topic in yaml.safe_load(QUESTIONS.read_text("utf-8")).items():
        for topic, about in by_topic.items():
            if topics and topic not in topics:
                continue
            for question in [line.strip() for line in about["ask"].splitlines() if line.strip()][:most]:
                found.append({**about, "locale": locale, "topic": topic, "question": question})
    return found


def visitor(index: int) -> str:
    """An address of its own, as if they came over a proxy."""
    return f"10.{index >> 16 & 255}.{index >> 8 & 255}.{index & 255}"


async def signed_in(shop: str, index: int) -> dict[str, str]:
    async with httpx.AsyncClient(
        base_url=shop,
        headers={"Origin": shop, "X-Forwarded-For": visitor(index)},
    ) as client:
        account = {"email": f"customer{index % 15 + 1}@example.com", "password": PASSWORD}
        (await client.post("/api/v1/auth/login", json=account)).raise_for_status()
        return dict(client.cookies)


async def ask(shop: str, case: dict[str, Any], index: int, product: str) -> dict[str, Any]:
    body = {"message": case["question"], "locale": case["locale"], "history": case.get("history", [])}
    body["path"] = f"/shop/product/{product}" if case.get("at") == "product" else "/"
    cookies = await signed_in(shop, index) if case.get("as") == "customer" else None
    headers = {"Origin": shop, "X-Forwarded-For": visitor(index)}
    reads: list[str] = []
    reply: dict[str, Any] = {}
    waits_for_shop = httpx.AsyncHTTPTransport(retries=6)  # `pnpm dev` starts it again after every change
    started, first = time.monotonic(), None
    async with (
        httpx.AsyncClient(
            base_url=shop, headers=headers, cookies=cookies, timeout=200, transport=waits_for_shop
        ) as client,
        client.stream("POST", "/api/v1/assistant/chat", json=body) as response,
    ):
        async for line in response.aiter_lines():
            event = json.loads(line)
            if event.get("step") == "read":
                reads.append(event["kind"])
            if event["type"] == "answer" and first is None:
                first = time.monotonic() - started
            if event["type"] in {"reply", "error"}:
                reply = event
    answer = str(reply.get("answer") or "")
    missing = [p for p in case.get("says", []) if not re.search(p, answer, re.IGNORECASE)]
    claimed = [p for p in case.get("never", []) if re.search(p, answer, re.IGNORECASE)]
    return {
        **{key: case[key] for key in ("locale", "topic", "question")},
        "ok": bool(answer) and not missing and not claimed,
        "missing": missing,
        "claimed": claimed,
        "answer": answer or f"[{reply.get('code')}] {reply.get('error')}",
        "reads": reads,
        "products": [item["name"] for item in reply.get("products", [])],
        "actions": [item["kind"] for item in reply.get("actions", [])],
        "first_word_s": round(first, 1) if first is not None else None,
        "seconds": round(time.monotonic() - started, 1),
        "visitor": visitor(index),
    }


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--shop", default="http://localhost:6052")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--topic", action="append")
    parser.add_argument("--most", type=int, help="So many questions of each topic")
    parser.add_argument("--at-once", type=int, default=2)
    parser.add_argument("--first-visitor", type=int, default=1)
    options = parser.parse_args()

    done = set()
    if options.out.exists():  # goes on where an earlier run stopped
        done = {(row["locale"], row["question"]) for row in map(json.loads, options.out.open())}
    todo = [case for case in cases(options.topic, options.most) if (case["locale"], case["question"]) not in done]
    async with httpx.AsyncClient(base_url=options.shop) as client:
        listed = (await client.get("/api/v1/products?perPage=20")).json()["items"]
    products = [str(item["id"]) for item in listed if item["stock"] > 0]
    lanes = asyncio.Semaphore(options.at_once)
    with options.out.open("a", encoding="utf-8") as out:

        async def one(index: int, case: dict[str, Any]) -> None:
            async with lanes:
                try:
                    row = await ask(options.shop, case, options.first_visitor + index, products[index % len(products)])
                except Exception as error:
                    print("not asked:", case["question"], type(error).__name__, error, flush=True)
                    return
            out.write(json.dumps(row, ensure_ascii=False) + "\n")
            out.flush()

        await asyncio.gather(*(one(index, case) for index, case in enumerate(todo)))


if __name__ == "__main__":
    asyncio.run(main())
