from __future__ import annotations

import asyncio

import psycopg
import pytest

from shop_agent.adapters.reflex_db import ReflexDb
from tests.integration.conftest import require_env
from tests.support.reflex_store import check_store, check_taught

pytestmark = pytest.mark.db


async def test_the_database_store_does_what_the_fake_does() -> None:
    dsn = require_env("AGENT_TEST_DATABASE_URL")
    async with await psycopg.AsyncConnection.connect(dsn) as conn:
        await conn.execute("DROP TABLE IF EXISTS customer_reflex_phrase, customer_reflex, customer_turn")
    # Several processes may create the tables at the same moment.
    await asyncio.gather(*(ReflexDb(dsn).all() for _ in range(5)))
    await check_store(ReflexDb(dsn))
    async with await psycopg.AsyncConnection.connect(dsn) as conn:
        await conn.execute("DELETE FROM customer_reflex")
    await check_taught(ReflexDb(dsn))
