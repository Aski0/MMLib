"""Fetch real movies, TV series, anime, and documentaries with poster thumbnails.

Supports two modes:
1. Zero-key mode (default): fetches real data from public APIs without any API key:
   - TVMaze (SERIAL)
   - Jikan / MyAnimeList (ANIME)
   - iTunes Search API (FILM & DOKUMENT)
2. TMDB mode (optional): set TMDB_API_KEY env var to fetch Polish metadata & posters from TMDB.

Usage:
    python scripts/seed_data/fetch_catalog.py --limit-per-type 30
"""

from __future__ import annotations

import argparse
import html
import json
import os
from pathlib import Path
import re
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen

DATA_DIR = Path(__file__).resolve().parent / "data"
OUTPUT_FILE = DATA_DIR / "catalog.json"

TAG_TRANSLATIONS = {
    "action": "akcja",
    "adventure": "przygodowy",
    "animation": "animacja",
    "anime": "anime",
    "comedy": "komedia",
    "crime": "kryminał",
    "documentary": "dokument",
    "drama": "dramat",
    "family": "familijny",
    "fantasy": "fantasy",
    "history": "historyczny",
    "horror": "horror",
    "kids & family": "familijny",
    "mystery": "kryminał",
    "romance": "romans",
    "sci-fi": "sci-fi",
    "sci-fi & fantasy": "sci-fi",
    "science-fiction": "sci-fi",
    "science fiction": "sci-fi",
    "thriller": "thriller",
    "war": "wojenny",
    "western": "western",
}


def fetch_json(url: str, timeout: int = 12) -> dict | list:
    req = Request(url, headers={"User-Agent": "MyMovieLib-Seeder/1.0"})
    with urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def strip_html(raw: str | None) -> str:
    if not raw:
        return ""
    cleaned = re.sub(r"<[^>]+>", " ", raw)
    return re.sub(r"\s+", " ", html.unescape(cleaned)).strip()


def normalize_tags(raw_tags: list[str]) -> list[str]:
    result: list[str] = []
    for t in raw_tags:
        key = t.strip().lower()
        mapped = TAG_TRANSLATIONS.get(key, key)
        if mapped and mapped not in result:
            result.append(mapped)
    return result[:4]


def fetch_tvmaze_series(limit: int) -> list[dict]:
    print(f"[TVMaze] Pobieranie do {limit} seriali...")
    shows = fetch_json("https://api.tvmaze.com/shows?page=0")
    items: list[dict] = []
    for show in shows:
        if len(items) >= limit:
            break
        image = (show.get("image") or {}).get("medium") or (show.get("image") or {}).get("original")
        if not image:
            continue
        premiered = show.get("premiered") or ""
        year = int(premiered[:4]) if len(premiered) >= 4 and premiered[:4].isdigit() else None
        tags = normalize_tags(show.get("genres") or ["dramat"])
        items.append(
            {
                "title": show["name"],
                "media_type": "SERIAL",
                "release_year": year,
                "poster_url": image,
                "description": strip_html(show.get("summary")),
                "tags": tags,
                "cast": [],
            }
        )
    return items


def fetch_jikan_anime(limit: int) -> list[dict]:
    print(f"[Jikan/MAL] Pobieranie do {limit} anime...")
    items: list[dict] = []
    page = 1
    while len(items) < limit and page <= 4:
        data = fetch_json(f"https://api.jikan.moe/v4/top/anime?page={page}&limit=25")
        for anime in data.get("data") or []:
            if len(items) >= limit:
                break
            images = (anime.get("images") or {}).get("jpg") or {}
            poster = images.get("large_image_url") or images.get("image_url")
            if not poster:
                continue
            year = anime.get("year")
            if not year:
                aired_from = ((anime.get("aired") or {}).get("from") or "")
                if len(aired_from) >= 4 and aired_from[:4].isdigit():
                    year = int(aired_from[:4])
            raw_genres = [g["name"] for g in (anime.get("genres") or [])] + ["anime"]
            studios = [s["name"] for s in (anime.get("studios") or [])]
            items.append(
                {
                    "title": anime.get("title_english") or anime.get("title"),
                    "media_type": "ANIME",
                    "release_year": year,
                    "poster_url": poster,
                    "description": (anime.get("synopsis") or "").strip(),
                    "tags": normalize_tags(raw_genres),
                    "cast": studios[:3],
                }
            )
        page += 1
        time.sleep(0.4)  # Jikan rate-limit courtesy
    return items


def fetch_itunes_movies(limit: int, media_type: str = "FILM") -> list[dict]:
    terms = (
        ["documentary", "nature", "planet", "history"]
        if media_type == "DOKUMENT"
        else ["batman", "matrix", "star wars", "inception", "spider", "avengers", "lord", "alien", "dune"]
    )
    print(f"[iTunes] Pobieranie do {limit} pozycji typu {media_type}...")
    seen_titles: set[str] = set()
    items: list[dict] = []

    for term in terms:
        if len(items) >= limit:
            break
        qs = urlencode({"term": term, "media": "movie", "entity": "movie", "limit": 25, "country": "US"})
        try:
            data = fetch_json(f"https://itunes.apple.com/search?{qs}")
        except Exception:
            continue

        for entry in data.get("results") or []:
            if len(items) >= limit:
                break
            title = (entry.get("trackName") or "").strip()
            if not title or title.lower() in seen_titles:
                continue
            artwork = entry.get("artworkUrl100") or ""
            if not artwork:
                continue
            poster_hd = artwork.replace("100x100bb", "600x600bb")
            rel = entry.get("releaseDate") or ""
            year = int(rel[:4]) if len(rel) >= 4 and rel[:4].isdigit() else None
            genre = entry.get("primaryGenreName") or ("Documentary" if media_type == "DOKUMENT" else "Drama")
            if media_type == "DOKUMENT" and "documentary" not in genre.lower():
                continue
            director = entry.get("artistName")
            seen_titles.add(title.lower())
            items.append(
                {
                    "title": title,
                    "media_type": media_type,
                    "release_year": year,
                    "poster_url": poster_hd,
                    "description": (entry.get("longDescription") or entry.get("shortDescription") or "").strip(),
                    "tags": normalize_tags([genre]),
                    "cast": [director] if director else [],
                }
            )
        time.sleep(0.2)
    return items


def fetch_tmdb_catalog(api_key: str, limit_per_type: int) -> list[dict]:
    print("[TMDB] Pobieranie filmów i seriali (language=pl-PL)...")
    genre_map: dict[int, str] = {}
    for kind in ("movie", "tv"):
        g_data = fetch_json(
            f"https://api.themoviedb.org/3/genre/{kind}/list?api_key={api_key}&language=pl-PL"
        )
        for g in g_data.get("genres") or []:
            genre_map[g["id"]] = g["name"]

    items: list[dict] = []
    seen: set[tuple[str, str]] = set()

    for kind, media_type in (("movie", "FILM"), ("tv", "SERIAL")):
        collected = 0
        page = 1
        while collected < limit_per_type and page <= 5:
            data = fetch_json(
                f"https://api.themoviedb.org/3/{kind}/popular?api_key={api_key}&language=pl-PL&page={page}"
            )
            for row in data.get("results") or []:
                if collected >= limit_per_type:
                    break
                poster_path = row.get("poster_path")
                if not poster_path:
                    continue
                title = row.get("title") or row.get("name") or ""
                if not title or (title.lower(), media_type) in seen:
                    continue
                date_str = row.get("release_date") or row.get("first_air_date") or ""
                year = int(date_str[:4]) if len(date_str) >= 4 and date_str[:4].isdigit() else None
                raw_genres = [genre_map.get(gid, "") for gid in (row.get("genre_ids") or [])]
                tags = normalize_tags(raw_genres)
                inferred_type = "DOKUMENT" if "dokument" in tags else media_type
                seen.add((title.lower(), inferred_type))
                items.append(
                    {
                        "title": title,
                        "media_type": inferred_type,
                        "release_year": year,
                        "poster_url": f"https://image.tmdb.org/t/p/w500{poster_path}",
                        "description": (row.get("overview") or "").strip(),
                        "tags": tags,
                        "cast": [],
                    }
                )
                collected += 1
            page += 1
    return items


def main() -> None:
    parser = argparse.ArgumentParser(description="Pobierz przykładowy katalog produkcji z okładkami.")
    parser.add_argument("--limit-per-type", type=int, default=25, help="Liczba pozycji na typ (domyślnie 25)")
    args = parser.parse_args()

    tmdb_key = os.getenv("TMDB_API_KEY", "").strip()
    catalog: list[dict] = []

    if tmdb_key:
        catalog.extend(fetch_tmdb_catalog(tmdb_key, args.limit_per_type))
        catalog.extend(fetch_jikan_anime(args.limit_per_type))
    else:
        catalog.extend(fetch_itunes_movies(args.limit_per_type, media_type="FILM"))
        catalog.extend(fetch_tvmaze_series(args.limit_per_type))
        catalog.extend(fetch_jikan_anime(args.limit_per_type))
        catalog.extend(fetch_itunes_movies(max(10, args.limit_per_type // 2), media_type="DOKUMENT"))

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUT_FILE.write_text(json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Zapisano {len(catalog)} produkcji z okładkami do: {OUTPUT_FILE}")


if __name__ == "__main__":
    main()
