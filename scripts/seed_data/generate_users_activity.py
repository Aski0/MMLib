"""Generate synthetic users with realistic taste clusters, watchlists, 0-10 ratings, and comments.

Creating taste clusters (e.g. Anime fans, Sci-Fi & Action fans, Crime & Drama fans) produces
organic, realistic co-watched clusters on the Neo4j Explore map instead of random noise.

Usage:
    python scripts/seed_data/generate_users_activity.py --users 60
"""

from __future__ import annotations

import argparse
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import random
import sys

ROOT_DIR = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT_DIR / "backend"))

from faker import Faker  # noqa: E402
from app.core.security import hash_password  # noqa: E402

DATA_DIR = Path(__file__).resolve().parent / "data"
CATALOG_FILE = DATA_DIR / "catalog.json"
ACTIVITY_FILE = DATA_DIR / "synthetic_activity.json"

fake = Faker("pl_PL")

ARCHETYPES = [
    {"name": "anime_fan", "media_types": {"ANIME"}, "tags": {"anime", "fantasy", "akcja"}},
    {"name": "scifi_action", "media_types": {"FILM"}, "tags": {"sci-fi", "akcja", "przygodowy", "thriller"}},
    {"name": "series_crime", "media_types": {"SERIAL"}, "tags": {"kryminał", "dramat", "thriller"}},
    {"name": "comedy_family", "media_types": {"FILM", "SERIAL"}, "tags": {"komedia", "familijny", "romans"}},
    {"name": "doc_history", "media_types": {"DOKUMENT", "FILM"}, "tags": {"dokument", "historyczny", "dramat"}},
]

SAMPLE_COMMENTS = [
    "Świetny klimat i bardzo dobra realizacja, zdecydowanie warto obejrzeć.",
    "Wciągająca fabuła od pierwszego odcinka, mocna końcówka.",
    "Bardzo dobra ścieżka dźwiękowa i świetnie zagrane główne role.",
    "Solidna produkcja na wieczór, choć środek lekko się dłużył.",
    "Zaskakująco dobre! Trafia na moją listę ulubionych tytułów.",
    "Dobre zdjęcia i montaż, chętnie wrócę do tego tytułu jeszcze raz.",
    "Przyjemny seans, polecam fanom gatunku.",
    "Ciekawy pomysł, ale wykonanie mogło być nieco lepsze.",
]


def score_match(movie: dict, archetype: dict) -> float:
    weight = 1.0
    if movie.get("media_type") in archetype["media_types"]:
        weight += 5.0
    movie_tags = {t.lower() for t in (movie.get("tags") or [])}
    overlap = len(movie_tags & archetype["tags"])
    weight += overlap * 3.0
    return weight


def main() -> None:
    parser = argparse.ArgumentParser(description="Wygeneruj syntetycznych użytkowników i ich aktywność.")
    parser.add_argument("--users", type=int, default=150, help="Liczba syntetycznych użytkowników (domyślnie 150)")
    parser.add_argument("--seed", type=int, default=42, help="Ziarno losowości dla powtarzalności")
    args = parser.parse_args()

    if not CATALOG_FILE.exists():
        raise SystemExit(
            f"Brak pliku {CATALOG_FILE}. Najpierw uruchom: python scripts/seed_data/fetch_catalog.py"
        )

    random.seed(args.seed)
    Faker.seed(args.seed)

    catalog: list[dict] = json.loads(CATALOG_FILE.read_text(encoding="utf-8"))
    if not catalog:
        raise SystemExit("Katalog jest pusty.")

    demo_password_hash = hash_password("Demo1234!")
    users: list[dict] = []
    list_entries: list[dict] = []
    ratings: list[dict] = []

    now = datetime.now(timezone.utc)

    for idx in range(args.users):
        archetype = ARCHETYPES[idx % len(ARCHETYPES)]
        username = f"demo_{idx + 1}_{fake.user_name()}"[:50]
        email = f"demo_{idx + 1}@mymovielib.local"
        users.append(
            {
                "temp_id": idx,
                "username": username,
                "email": email,
                "password_hash": demo_password_hash,
                "role": "ADMIN" if idx == 0 else "USER",
                "archetype": archetype["name"],
            }
        )

        # Weighted sampling (with popularity skew so top hits naturally exceed the 5% Explore threshold!)
        weights = [
            score_match(m, archetype) * (2.6 if m_idx % 7 == 0 else 1.0)
            for m_idx, m in enumerate(catalog)
        ]
        picks_count = min(len(catalog), random.randint(14, 28))
        chosen_indices: set[int] = set()
        attempts = 0
        while len(chosen_indices) < picks_count and attempts < picks_count * 10:
            attempts += 1
            chosen_idx = random.choices(range(len(catalog)), weights=weights, k=1)[0]
            chosen_indices.add(chosen_idx)

        for movie_idx in chosen_indices:
            status = "already_watched" if random.random() < 0.68 else "to_watch"
            updated_at = (now - timedelta(days=random.randint(0, 90))).isoformat()
            list_entries.append(
                {
                    "user_temp_id": idx,
                    "movie_idx": movie_idx,
                    "status": status,
                    "updated_at": updated_at,
                }
            )

            # 60% of watched movies receive a 0-10 rating & optional comment
            if status == "already_watched" and random.random() < 0.6:
                base = random.choice([5.5, 6.0, 6.5, 7.0, 7.5, 8.0, 8.5, 9.0, 9.5])
                def jitter(v: float) -> float:
                    return max(0.0, min(10.0, round((v + random.choice([-1.0, -0.5, 0.0, 0.5, 1.0])) * 2) / 2))

                oceny = {
                    "postacie": jitter(base),
                    "fabula": jitter(base),
                    "muzyka": jitter(base),
                    "sceneria": jitter(base),
                }
                ocena_ogolna = round(sum(oceny.values()) / 4.0, 1)
                ratings.append(
                    {
                        "user_temp_id": idx,
                        "movie_idx": movie_idx,
                        "username": username,
                        "oceny": oceny,
                        "ocena_ogolna": ocena_ogolna,
                        "komentarz": random.choice(SAMPLE_COMMENTS) if random.random() < 0.55 else "",
                        "created_at": updated_at,
                    }
                )

    payload = {
        "users": users,
        "list_entries": list_entries,
        "ratings": ratings,
    }
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    ACTIVITY_FILE.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(
        f"Wygenerowano {len(users)} użytkowników, {len(list_entries)} wpisów na listach i {len(ratings)} ocen -> {ACTIVITY_FILE}"
    )


if __name__ == "__main__":
    main()
