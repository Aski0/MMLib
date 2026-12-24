from contextlib import asynccontextmanager
import asyncio

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.db.mongo import close_mongo, get_mongo_db
from app.db.neo4j import close_neo4j, get_neo4j_driver
from app.db.postgres import check_postgres_connection
from app.routers import filmy, propozycje, szukaj, uzytkownicy
from app.workers.outbox_sync import run_outbox_worker


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_task = asyncio.create_task(run_outbox_worker())
    try:
        yield
    finally:
        worker_task.cancel()
        try:
            await worker_task
        except asyncio.CancelledError:
            pass
        close_mongo()
        close_neo4j()


app = FastAPI(
    title="MyMovieLib API",
    description="Polyglot Persistence API (PostgreSQL + MongoDB + Neo4j)",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(filmy.router, prefix="/api/filmy", tags=["Filmy"])
app.include_router(szukaj.router, prefix="/api/szukaj", tags=["Wyszukiwanie"])
app.include_router(uzytkownicy.router, prefix="/api/uzytkownicy", tags=["Użytkownicy"])
app.include_router(propozycje.router, prefix="/api/propozycje", tags=["Propozycje"])


@app.get("/api/health", tags=["Health"])
def health_check():
    status = {"postgres": False, "mongo": False, "neo4j": False}

    try:
        status["postgres"] = check_postgres_connection()
    except Exception:
        status["postgres"] = False

    try:
        db = get_mongo_db()
        db.command("ping")
        status["mongo"] = True
    except Exception:
        status["mongo"] = False

    try:
        driver = get_neo4j_driver()
        driver.verify_connectivity()
        status["neo4j"] = True
    except Exception:
        status["neo4j"] = False

    return {"status": "ok" if all(status.values()) else "degraded", "databases": status}
