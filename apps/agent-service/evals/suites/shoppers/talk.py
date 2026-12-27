"""Whole conversations with the running shop, for a person to read.

python -m evals.suites.shoppers.talk --out talks.md
"""

from __future__ import annotations

import argparse
import asyncio
from pathlib import Path
from typing import Any

import httpx
import yaml

from evals.suites.shoppers.ask import ask

TALKS = Path(__file__).with_name("talks.yaml")


async def talk(shop: str, about: dict[str, Any], index: int, product: str) -> str:
    history: list[dict[str, str]] = []
    lines = [f"## {about['who']}", ""]
    for said in about["says"].splitlines():
        case = {"locale": about.get("locale", "vi"), "topic": "talk", "question": said, "history": history}
        answered = await ask(shop, {**case, "as": about.get("as")}, index, product)
        extra = [f"đọc: {', '.join(answered['reads'])}"] if answered["reads"] else []
        extra += [f"mẫu: {', '.join(answered['products'][:4])}"] if answered["products"] else []
        extra += [f"thẻ: {', '.join(answered['actions'])}"] if answered["actions"] else []
        lines += [f"**Khách:** {said}", "", answered["answer"], "", f"_{answered['seconds']}s; {'; '.join(extra)}_", ""]
        history = [*history, {"role": "user", "text": said}, {"role": "assistant", "text": answered["answer"]}]
    return "\n".join(lines)


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--shop", default="http://localhost:6052")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--first-visitor", type=int, default=9_000_000)
    options = parser.parse_args()
    async with httpx.AsyncClient(base_url=options.shop) as client:
        product = str((await client.get("/api/v1/products?perPage=1")).json()["items"][0]["id"])
    lanes = asyncio.Semaphore(2)

    async def one(index: int, about: dict[str, Any]) -> str:
        async with lanes:
            return await talk(options.shop, about, options.first_visitor + index, product)

    talks = yaml.safe_load(TALKS.read_text("utf-8"))
    told = await asyncio.gather(*(one(index, about) for index, about in enumerate(talks)))
    options.out.write_text("\n".join(told), encoding="utf-8")


if __name__ == "__main__":
    asyncio.run(main())
