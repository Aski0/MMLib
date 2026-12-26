import time

from pymongo import MongoClient
from pymongo.database import Database

from app.config import settings

_client: MongoClient | None = None


def get_mongo_client() -> MongoClient:
    global _client
    if _client is None:
        _client = MongoClient(
            settings.mongo_uri,
            serverSelectionTimeoutMS=3000,
            connectTimeoutMS=3000,
            socketTimeoutMS=3000,
        )
    return _client


def get_mongo_db() -> Database:
    return get_mongo_client()[settings.mongo_db]


def check_mongo_health() -> dict:
    start = time.perf_counter()
    try:
        db = get_mongo_db()
        db.command("ping")
        build_info = db.command("buildInfo")
        latency_ms = round((time.perf_counter() - start) * 1000, 1)
        return {
            "connected": True,
            "latency_ms": latency_ms,
            "database": settings.mongo_db,
            "details": f"MongoDB {build_info.get('version', 'unknown')}",
        }
    except Exception as exc:
        latency_ms = round((time.perf_counter() - start) * 1000, 1)
        return {
            "connected": False,
            "latency_ms": latency_ms,
            "error": str(exc),
        }


def close_mongo() -> None:
    global _client
    if _client is not None:
        _client.close()
        _client = None
