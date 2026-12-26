from contextlib import asynccontextmanager
from datetime import datetime, timezone
import asyncio

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.db.mongo import check_mongo_health, close_mongo
from app.db.neo4j import check_neo4j_health, close_neo4j
from app.db.postgres import check_postgres_health
from app.routers import auth, eksploruj, filmy, listy, oceny, propozycje, szukaj, uzytkownicy
from app.services.auth_service import ensure_auth_schema
from app.services.oceny_service import ensure_mongo_ratings_schema
from app.services.propozycje_service import ensure_proposals_schema
from app.workers.outbox_sync import run_outbox_worker


@asynccontextmanager
async def lifespan(app: FastAPI):
    ensure_auth_schema()
    ensure_mongo_ratings_schema()
    ensure_proposals_schema()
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
    version="0.2.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api/auth", tags=["Autoryzacja"])
app.include_router(listy.router, prefix="/api/listy", tags=["Listy użytkownika"])
app.include_router(oceny.router, prefix="/api/oceny", tags=["Oceny i komentarze"])
app.include_router(eksploruj.router, prefix="/api/eksploruj", tags=["Eksploruj (Graf Neo4j)"])
app.include_router(filmy.router, prefix="/api/filmy", tags=["Filmy"])
app.include_router(szukaj.router, prefix="/api/szukaj", tags=["Wyszukiwanie"])
app.include_router(uzytkownicy.router, prefix="/api/uzytkownicy", tags=["Użytkownicy"])
app.include_router(propozycje.router, prefix="/api/propozycje", tags=["Propozycje"])


@app.get("/", tags=["Health"])
def root():
    return {
        "service": "MyMovieLib API",
        "docs": "/docs",
        "health": "/api/health",
    }


@app.get("/health", tags=["Health"])
@app.get("/api/health", tags=["Health"])
def health_check():
    """Open healthcheck endpoint verifying connections to PostgreSQL, MongoDB, and Neo4j."""
    databases = {
        "postgres": check_postgres_health(),
        "mongo": check_mongo_health(),
        "neo4j": check_neo4j_health(),
    }
    all_connected = all(db["connected"] for db in databases.values())
    return {
        "status": "ok" if all_connected else "degraded",
        "service": "backend",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "databases": databases,
    }
