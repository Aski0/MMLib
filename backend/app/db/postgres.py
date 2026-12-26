from contextlib import contextmanager
import time

import psycopg
from psycopg.rows import dict_row

from app.config import settings


@contextmanager
def get_pg_connection(connect_timeout: int = 3):
    conn = psycopg.connect(
        settings.postgres_dsn,
        row_factory=dict_row,
        connect_timeout=connect_timeout,
    )
    try:
        yield conn
    finally:
        conn.close()


def check_postgres_health() -> dict:
    start = time.perf_counter()
    try:
        with get_pg_connection(connect_timeout=3) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT current_database() AS db, version() AS version;")
                row = cur.fetchone()
        latency_ms = round((time.perf_counter() - start) * 1000, 1)
        version_short = row["version"].split(",")[0] if row and row.get("version") else "PostgreSQL"
        return {
            "connected": True,
            "latency_ms": latency_ms,
            "database": row["db"] if row else None,
            "details": version_short,
        }
    except Exception as exc:
        latency_ms = round((time.perf_counter() - start) * 1000, 1)
        return {
            "connected": False,
            "latency_ms": latency_ms,
            "error": str(exc),
        }
