import time

from neo4j import Driver, GraphDatabase

from app.config import settings

_driver: Driver | None = None


def get_neo4j_driver() -> Driver:
    global _driver
    if _driver is None:
        _driver = GraphDatabase.driver(
            settings.neo4j_uri,
            auth=(settings.neo4j_user, settings.neo4j_password),
            connection_timeout=3.0,
        )
    return _driver


def check_neo4j_health() -> dict:
    start = time.perf_counter()
    try:
        driver = get_neo4j_driver()
        with driver.session() as session:
            record = session.run(
                "CALL dbms.components() YIELD name, versions RETURN name, versions[0] AS version LIMIT 1"
            ).single()
        latency_ms = round((time.perf_counter() - start) * 1000, 1)
        details = f"{record['name']} {record['version']}" if record else "Neo4j"
        return {
            "connected": True,
            "latency_ms": latency_ms,
            "details": details,
        }
    except Exception as exc:
        latency_ms = round((time.perf_counter() - start) * 1000, 1)
        return {
            "connected": False,
            "latency_ms": latency_ms,
            "error": str(exc),
        }


def close_neo4j() -> None:
    global _driver
    if _driver is not None:
        _driver.close()
        _driver = None
