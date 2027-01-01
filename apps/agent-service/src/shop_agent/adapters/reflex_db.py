"""`ReflexStore` in the agent's own database (pgvector). It stores questions without who asked, and no live value."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from datetime import datetime
from typing import Any

import psycopg
from psycopg.rows import DictRow, dict_row
from psycopg.types.json import Jsonb

from shop_agent.domain.customer.reflexes import Outcome, Reflex, ReflexStatus, Turn
from shop_agent.domain.customer.slots import Locale

CONNECT_TIMEOUT_S = 2
DDL = (
    "CREATE EXTENSION IF NOT EXISTS vector",
    """CREATE TABLE IF NOT EXISTS customer_reflex (
        id text PRIMARY KEY, locale text NOT NULL, intent text, template text NOT NULL, examples jsonb NOT NULL,
        embedding_model text NOT NULL, embedding vector NOT NULL, status text NOT NULL, owner_off boolean NOT NULL,
        matches int NOT NULL, misses int NOT NULL, hits int NOT NULL, unhelped int NOT NULL, demotions int NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT now())""",
    "ALTER TABLE customer_reflex ADD COLUMN IF NOT EXISTS taught boolean NOT NULL DEFAULT false",
    """CREATE TABLE IF NOT EXISTS customer_reflex_phrase (
        reflex_id text NOT NULL REFERENCES customer_reflex (id) ON DELETE CASCADE, embedding vector NOT NULL)""",
    "CREATE INDEX IF NOT EXISTS customer_reflex_phrase_reflex ON customer_reflex_phrase (reflex_id)",
    """CREATE TABLE IF NOT EXISTS customer_turn (
        id text PRIMARY KEY, at timestamptz NOT NULL, locale text NOT NULL, question text NOT NULL, visitor text,
        intent text, tier text NOT NULL, template text, facts_key text, reflex_id text, matched_reflex text,
        outcome text)""",
    "CREATE INDEX IF NOT EXISTS customer_turn_at ON customer_turn (at)",
)
REFLEX = (
    "id, locale, intent, template, examples, embedding_model, embedding::text AS embedding, status, owner_off, "
    "matches, misses, hits, unhelped, demotions, taught"
)
TURN = "id, at, locale, question, visitor, intent, tier, template, facts_key, reflex_id, matched_reflex, outcome"
_COUNT_SQL = {
    counter: f"UPDATE customer_reflex SET {counter} = {counter} + 1, updated_at = now() WHERE id = %s "  # noqa: S608
    f"RETURNING {REFLEX}"
    for counter in ("matches", "misses", "hits", "unhelped")
}


ADD = (
    "INSERT INTO customer_reflex (id, locale, intent, template, examples, embedding_model, embedding, status, "
    "owner_off, matches, misses, hits, unhelped, demotions, taught) VALUES (%(id)s, %(locale)s, %(intent)s, "
    "%(template)s, %(examples)s, %(embedding_model)s, %(embedding)s::vector, %(status)s, %(owner_off)s, "
    "%(matches)s, %(misses)s, %(hits)s, %(unhelped)s, %(demotions)s, %(taught)s)"
)
# What the owner switched and what was counted stays.
TEACH_AGAIN = (
    " ON CONFLICT (id) DO UPDATE SET template = excluded.template, examples = excluded.examples, "
    "embedding_model = excluded.embedding_model, embedding = excluded.embedding, updated_at = now()"
)


def _row(reflex: Reflex) -> dict[str, Any]:
    return {
        **reflex.model_dump(mode="json"),
        "examples": Jsonb(reflex.examples),
        "embedding": _vector(reflex.embedding),
    }


def _vector(values: Sequence[float]) -> str:
    return "[" + ",".join(repr(float(value)) for value in values) + "]"


def _reflex(row: DictRow) -> Reflex:
    embedding = [float(value) for value in str(row["embedding"]).strip("[]").split(",")]
    return Reflex.model_validate({**row, "embedding": embedding})


class ReflexDb:
    def __init__(self, dsn: str) -> None:
        self.dsn = dsn
        self._ready = False

    async def _connect(self) -> psycopg.AsyncConnection[DictRow]:
        conn = await psycopg.AsyncConnection.connect(self.dsn, row_factory=dict_row, connect_timeout=CONNECT_TIMEOUT_S)
        if not self._ready:
            # One at a time: concurrent CREATE ... IF NOT EXISTS can still collide in PostgreSQL.
            await conn.execute("SELECT pg_advisory_xact_lock(hashtext('customer_reflex'))")
            for statement in DDL:
                await conn.execute(statement)
            await conn.commit()
            self._ready = True
        return conn

    async def _rows(self, query: Any, params: Sequence[Any] | dict[str, Any] = ()) -> list[DictRow]:
        async with await self._connect() as conn:
            cursor = await conn.execute(query, params)
            return await cursor.fetchall() if cursor.description else []

    async def nearest(self, vector: Sequence[float], locale: Locale, model: str) -> tuple[Reflex, float] | None:
        rows = await self._rows(
            f"SELECT {REFLEX}, 1 - (embedding <=> %(v)s::vector) AS similarity FROM customer_reflex "  # noqa: S608
            "WHERE locale = %(locale)s AND embedding_model = %(model)s AND status <> 'off' AND NOT owner_off "
            "AND NOT taught ORDER BY embedding <=> %(v)s::vector LIMIT 1",
            {"v": _vector(vector), "locale": locale, "model": model},
        )
        return (_reflex(rows[0]), float(rows[0]["similarity"])) if rows else None

    async def nearest_taught(self, vector: Sequence[float], locale: Locale, model: str) -> list[tuple[Reflex, float]]:
        # Some thousand phrases: compared one by one, in a few milliseconds.
        rows = await self._rows(
            f"SELECT {REFLEX}, near.similarity FROM customer_reflex r JOIN LATERAL ("  # noqa: S608
            "SELECT max(1 - (p.embedding <=> %(v)s::vector)) AS similarity FROM customer_reflex_phrase p "
            "WHERE p.reflex_id = r.id) near ON true "
            "WHERE taught AND locale = %(locale)s AND embedding_model = %(model)s AND status = 'on' "
            "AND NOT owner_off "
            "AND near.similarity IS NOT NULL ORDER BY near.similarity DESC LIMIT 2",
            {"v": _vector(vector), "locale": locale, "model": model},
        )
        return [(_reflex(row), float(row["similarity"])) for row in rows]

    async def teach(self, taught: Mapping[str, tuple[Reflex, list[list[float]]]]) -> None:
        async with await self._connect() as conn:
            await conn.execute("DELETE FROM customer_reflex WHERE taught AND NOT id = ANY(%s)", (list(taught),))
            for reflex, phrases in taught.values():
                await conn.execute(ADD + TEACH_AGAIN, _row(reflex))
                await conn.execute("DELETE FROM customer_reflex_phrase WHERE reflex_id = %s", (reflex.id,))
                async with conn.cursor() as cursor:
                    await cursor.executemany(
                        "INSERT INTO customer_reflex_phrase (reflex_id, embedding) VALUES (%s, %s::vector)",
                        [(reflex.id, _vector(phrase)) for phrase in phrases],
                    )

    async def get(self, reflex_id: str) -> Reflex | None:
        rows = await self._rows(f"SELECT {REFLEX} FROM customer_reflex WHERE id = %s", (reflex_id,))  # noqa: S608
        return _reflex(rows[0]) if rows else None

    async def all(self) -> list[Reflex]:
        rows = await self._rows(f"SELECT {REFLEX} FROM customer_reflex ORDER BY hits DESC, id")  # noqa: S608
        return [_reflex(row) for row in rows]

    async def add(self, reflex: Reflex) -> None:
        await self._rows(ADD, _row(reflex))

    async def advance(self, changed: Reflex, was: ReflexStatus) -> None:
        await self._rows(
            "UPDATE customer_reflex SET status = %(status)s, matches = %(matches)s, misses = %(misses)s, "
            "hits = %(hits)s, unhelped = %(unhelped)s, demotions = %(demotions)s, updated_at = now() "
            "WHERE id = %(id)s AND status = %(was)s",
            {**changed.model_dump(mode="json", exclude={"embedding", "examples"}), "was": was.value},
        )

    async def switch(self, reflex_id: str, *, on: bool) -> Reflex | None:
        if on:
            await self._rows(
                "UPDATE customer_reflex SET owner_off = false, "
                "status = CASE WHEN taught THEN 'on' ELSE 'shadow' END, matches = 0, misses = 0, hits = 0, "
                "unhelped = 0, demotions = 0, updated_at = now() WHERE id = %s AND (owner_off OR status = 'off')",
                (reflex_id,),
            )
        else:
            await self._rows(
                "UPDATE customer_reflex SET owner_off = true, updated_at = now() WHERE id = %s", (reflex_id,)
            )
        return await self.get(reflex_id)

    async def count(self, reflex_id: str, counter: str) -> Reflex | None:
        rows = await self._rows(_COUNT_SQL[counter], (reflex_id,))
        return _reflex(rows[0]) if rows else None

    async def log_turn(self, turn: Turn) -> None:
        await self._rows(
            f"INSERT INTO customer_turn ({TURN}) VALUES (%(id)s, %(at)s, %(locale)s, %(question)s, "  # noqa: S608
            "%(visitor)s, %(intent)s, %(tier)s, %(template)s, %(facts_key)s, %(reflex_id)s, %(matched_reflex)s, "
            "%(outcome)s)",
            turn.model_dump(),
        )

    async def matches_by(self, reflex_id: str, visitor: str) -> int:
        rows = await self._rows(
            "SELECT count(*) AS n FROM customer_turn WHERE matched_reflex = %s AND visitor = %s", (reflex_id, visitor)
        )
        return int(rows[0]["n"])

    async def turns(self, since: datetime) -> list[Turn]:
        rows = await self._rows(
            f"SELECT {TURN} FROM customer_turn WHERE at >= %s ORDER BY at, id",  # noqa: S608
            (since,),
        )
        return [Turn.model_validate(row) for row in rows]

    async def set_outcome(self, turn_id: str, outcome: Outcome) -> Turn | None:
        rows = await self._rows(
            f"UPDATE customer_turn SET outcome = %s WHERE id = %s AND outcome IS NULL RETURNING {TURN}",  # noqa: S608
            (outcome.value, turn_id),
        )
        return Turn.model_validate(rows[0]) if rows else None

    async def prune_turns(self, before: datetime) -> int:
        return len(await self._rows("DELETE FROM customer_turn WHERE at < %s RETURNING id", (before,)))
