"""Apply database migrations. Run as: python -m api.migrate

Databases created before Alembic was wired in (schema built by create_all, no
alembic_version table) are stamped at BASELINE first, then upgraded.
"""

import asyncio
import logging
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

from api.leaderboard.config import PG_DSN

BASELINE = "0004"  # schema produced by create_all() before migration 0005
ROOT = Path(__file__).resolve().parents[2]

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("migrate")


async def _state() -> tuple[bool, bool]:
    engine = create_async_engine(PG_DSN)
    try:
        async with engine.connect() as conn:
            row = (
                await conn.execute(
                    text(
                        "select to_regclass('public.alembic_version') is not null,"
                        " to_regclass('public.users') is not null"
                    )
                )
            ).one()
            return row[0], row[1]
    finally:
        await engine.dispose()


def main() -> None:
    cfg = Config(str(ROOT / "alembic.ini"))
    cfg.set_main_option("script_location", str(ROOT / "migrations"))
    has_version, has_users = asyncio.run(_state())
    if not has_version and has_users:
        log.info("Existing unversioned schema found, stamping %s", BASELINE)
        command.stamp(cfg, BASELINE)
    command.upgrade(cfg, "head")
    log.info("Migrations complete")


if __name__ == "__main__":
    main()
