"""Fetch ~1000+ real movies, TV series, anime, and documentaries with poster thumbnails.

Supports two modes:
1. Zero-key mode (default, fast & verified):
   - SampleAPIs + iTunes Search API (FILM & DOKUMENT with IMDb/Apple HD posters)
   - TVMaze API (SERIAL & DOKUMENT, 250 shows per page)
   - AniList GraphQL API (ANIME, 50 per page with HD cover images)
2. TMDB mode (optional): set TMDB_API_KEY env var for Polish metadata & posters.

Usage:
    backend\\.venv\\Scripts\\python.exe scripts\\seed_data\\fetch_catalog.py --target 1000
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
    "action & adventure": "akcja",
    "action-adventure": "akcja",
    "adventure": "przygodowy",
    "animation": "animacja",
    "anime": "anime",
    "classic": "dramat",
    "classics": "dramat",
    "comedy": "komedia",
    "crime": "kryminał",
    "documentary": "dokument",
    "drama": "dramat",
    "family": "familijny",
    "fantasy": "fantasy",
    "history": "historyczny",
    "horror": "horror",
    "independent": "dramat",
    "kids & family": "familijny",
    "mystery": "kryminał",
    "romance": "romans",
    "sci-fi": "sci-fi",
    "sci-fi & fantasy": "sci-fi",
    "scifi-fantasy": "sci-fi",
    "science-fiction": "sci-fi",
    "science fiction": "sci-fi",
    "slice of life": "dramat",
    "supernatural": "fantasy",
    "thriller": "thriller",
    "war": "wojenny",
    "western": "western",
}

SAMPLEAPIS_CATEGORIES = [
    ("action-adventure", "akcja"),
    ("drama", "dramat"),
    ("comedy", "komedia"),
    ("scifi-fantasy", "sci-fi"),
    ("horror", "horror"),
    ("mystery", "kryminał"),
    ("animation", "animacja"),
    ("family", "familijny"),
    ("classic", "dramat"),
    ("western", "western"),
]

ITUNES_FILM_TERMS = [
    "batman", "matrix", "star wars", "inception", "spider", "avengers", "lord", "alien",
    "dune", "harry potter", "jurassic", "terminator", "mission impossible", "james bond",
    "godfather", "interstellar", "gladiator", "pirates", "joker", "deadpool", "iron man",
    "sherlock", "john wick", "toy story", "shrek", "avatar", "titanic", "blade runner",
]

ITUNES_DOC_TERMS = [
    "documentary", "planet earth", "nature", "ocean", "cosmos", "history", "wildlife",
    "biography", "science", "space", "apollo", "national geographic",
]


def fetch_json(url: str, data: bytes | None = None, headers: dict | None = None, timeout: int = 15):
    req_headers = {"User-Agent": "Mozilla/5.0 MyMovieLib-Seeder/2.0"}
    if headers:
        req_headers.update(headers)
    req = Request(url, data=data, headers=req_headers)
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


def fetch_sampleapis_movies(limit: int, seen: set[str]) -> list[dict]:
    print(f"[SampleAPIs] Pobieranie do {limit} filmów (okładki IMDb)...")
    items: list[dict] = []
    for category, pl_tag in SAMPLEAPIS_CATEGORIES:
        if len(items) >= limit:
            break
        try:
            rows = fetch_json(f"https://api.sampleapis.com/movies/{category}")
        except Exception:
            continue
        if not isinstance(rows, list):
            continue
        for row in rows:
            if len(items) >= limit:
                break
            title = (row.get("title") or "").strip()
            poster = (row.get("posterURL") or "").strip()
            if not title or not poster or poster.upper() == "N/A" or title.lower() in seen:
                continue
            seen.add(title.lower())
            items.append(
                {
                    "title": title,
                    "media_type": "FILM",
                    "release_year": None,
                    "poster_url": poster,
                    "description": f"Popularny film z gatunku {pl_tag}.",
                    "tags": [pl_tag],
                    "cast": [],
                }
            )
    print(f"  -> Pobrano {len(items)} filmów z SampleAPIs.")
    return items


def fetch_itunes_movies(limit: int, media_type: str, seen: set[str]) -> list[dict]:
    terms = ITUNES_DOC_TERMS if media_type == "DOKUMENT" else ITUNES_FILM_TERMS
    print(f"[iTunes] Pobieranie do {limit} pozycji typu {media_type}...")
    items: list[dict] = []

    for term in terms:
        if len(items) >= limit:
            break
        qs = urlencode({"term": term, "country": "US", "limit": 50})
        try:
            data = fetch_json(f"https://itunes.apple.com/search?{qs}")
        except Exception:
            continue

        for entry in data.get("results") or []:
            if len(items) >= limit:
                break
            if entry.get("kind") != "feature-movie":
                continue
            title = (entry.get("trackName") or "").strip()
            if not title or title.lower() in seen:
                continue
            artwork = entry.get("artworkUrl100") or ""
            if not artwork:
                continue
            genre = entry.get("primaryGenreName") or ("Documentary" if media_type == "DOKUMENT" else "Drama")
            if media_type == "DOKUMENT" and "documentary" not in genre.lower():
                continue
            poster_hd = artwork.replace("100x100bb", "600x600bb")
            rel = entry.get("releaseDate") or ""
            year = int(rel[:4]) if len(rel) >= 4 and rel[:4].isdigit() else None
            director = entry.get("artistName")
            seen.add(title.lower())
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
        time.sleep(0.1)
    print(f"  -> Pobrano {len(items)} pozycji typu {media_type} z iTunes.")
    return items


def fetch_tvmaze_shows(serial_limit: int, doc_limit: int, seen: set[str]) -> tuple[list[dict], list[dict]]:
    print(f"[TVMaze] Pobieranie do {serial_limit} seriali i {doc_limit} dokumentów...")
    serials: list[dict] = []
    docs: list[dict] = []
    page = 0
    while (len(serials) < serial_limit or len(docs) < doc_limit) and page <= 12:
        try:
            shows = fetch_json(f"https://api.tvmaze.com/shows?page={page}")
        except Exception:
            break
        if not shows:
            break
        for show in shows:
            name = (show.get("name") or "").strip()
            if not name or name.lower() in seen:
                continue
            image = (show.get("image") or {}).get("medium") or (show.get("image") or {}).get("original")
            if not image:
                continue
            show_type = (show.get("type") or "").lower()
            raw_genres = show.get("genres") or []
            is_doc = show_type == "documentary" or any(g.lower() == "documentary" for g in raw_genres)

            if is_doc and len(docs) < doc_limit:
                premiered = show.get("premiered") or ""
                year = int(premiered[:4]) if len(premiered) >= 4 and premiered[:4].isdigit() else None
                seen.add(name.lower())
                docs.append(
                    {
                        "title": name,
                        "media_type": "DOKUMENT",
                        "release_year": year,
                        "poster_url": image,
                        "description": strip_html(show.get("summary")),
                        "tags": normalize_tags(raw_genres + ["dokument"]),
                        "cast": [],
                    }
                )
            elif not is_doc and len(serials) < serial_limit:
                premiered = show.get("premiered") or ""
                year = int(premiered[:4]) if len(premiered) >= 4 and premiered[:4].isdigit() else None
                seen.add(name.lower())
                serials.append(
                    {
                        "title": name,
                        "media_type": "SERIAL",
                        "release_year": year,
                        "poster_url": image,
                        "description": strip_html(show.get("summary")),
                        "tags": normalize_tags(raw_genres or ["dramat"]),
                        "cast": [],
                    }
                )
        page += 1
        time.sleep(0.1)
    print(f"  -> Pobrano {len(serials)} seriali i {len(docs)} dokumentów z TVMaze.")
    return serials, docs


def fetch_anilist_anime(limit: int, seen: set[str]) -> list[dict]:
    print(f"[AniList] Pobieranie do {limit} anime...")
    query = """
    query ($page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        media(type: ANIME, sort: POPULARITY_DESC) {
          title { english romaji }
          seasonYear
          coverImage { large }
          genres
          description(asHtml: false)
          studios(isMain: true) { nodes { name } }
        }
      }
    }
    """
    items: list[dict] = []
    page = 1
    max_pages = (limit // 50) + 3
    while len(items) < limit and page <= max_pages:
        payload = json.dumps({"query": query, "variables": {"page": page, "perPage": 50}}).encode("utf-8")
        try:
            data = fetch_json(
                "https://graphql.anilist.co",
                data=payload,
                headers={"Content-Type": "application/json"},
            )
        except Exception:
            break
        media_list = ((data.get("data") or {}).get("Page") or {}).get("media") or []
        if not media_list:
            break
        for anime in media_list:
            if len(items) >= limit:
                break
            title_obj = anime.get("title") or {}
            title = (title_obj.get("english") or title_obj.get("romaji") or "").strip()
            poster = ((anime.get("coverImage") or {}).get("large") or "").strip()
            if not title or not poster or title.lower() in seen:
                continue
            studios = [n["name"] for n in ((anime.get("studios") or {}).get("nodes") or []) if n.get("name")]
            seen.add(title.lower())
            items.append(
                {
                    "title": title,
                    "media_type": "ANIME",
                    "release_year": anime.get("seasonYear"),
                    "poster_url": poster,
                    "description": strip_html(anime.get("description")),
                    "tags": normalize_tags((anime.get("genres") or []) + ["anime"]),
                    "cast": studios[:3],
                }
            )
        page += 1
        time.sleep(0.25)
    print(f"  -> Pobrano {len(items)} anime z AniList.")
    return items


def fetch_tmdb_catalog(api_key: str, movies_limit: int, series_limit: int, seen: set[str]) -> list[dict]:
    print("[TMDB] Pobieranie filmów i seriali (language=pl-PL)...")
    genre_map: dict[int, str] = {}
    for kind in ("movie", "tv"):
        g_data = fetch_json(
            f"https://api.themoviedb.org/3/genre/{kind}/list?api_key={api_key}&language=pl-PL"
        )
        for g in g_data.get("genres") or []:
            genre_map[g["id"]] = g["name"]

    items: list[dict] = []
    for kind, media_type, target_limit in (
        ("movie", "FILM", movies_limit),
        ("tv", "SERIAL", series_limit),
    ):
        collected = 0
        page = 1
        max_pages = (target_limit // 20) + 5
        while collected < target_limit and page <= max_pages:
            try:
                data = fetch_json(
                    f"https://api.themoviedb.org/3/{kind}/popular?api_key={api_key}&language=pl-PL&page={page}"
                )
            except Exception:
                break
            rows = data.get("results") or []
            if not rows:
                break
            for row in rows:
                if collected >= target_limit:
                    break
                poster_path = row.get("poster_path")
                if not poster_path:
                    continue
                title = (row.get("title") or row.get("name") or "").strip()
                if not title or title.lower() in seen:
                    continue
                date_str = row.get("release_date") or row.get("first_air_date") or ""
                year = int(date_str[:4]) if len(date_str) >= 4 and date_str[:4].isdigit() else None
                raw_genres = [genre_map.get(gid, "") for gid in (row.get("genre_ids") or [])]
                tags = normalize_tags(raw_genres)
                inferred_type = "DOKUMENT" if "dokument" in tags else media_type
                seen.add(title.lower())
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
            time.sleep(0.1)
    return items


def main() -> None:
    parser = argparse.ArgumentParser(description="Pobierz duży katalog produkcji (~1000) z okładkami.")
    parser.add_argument(
        "--target",
        type=int,
        default=1000,
        help="Docelowa liczba produkcji łącznie (domyślnie 1000)",
    )
    args = parser.parse_args()

    target = max(40, args.target)
    film_limit = int(target * 0.40)
    serial_limit = int(target * 0.35)
    anime_limit = int(target * 0.17)
    doc_limit = max(20, target - film_limit - serial_limit - anime_limit)

    seen: set[str] = set()
    tmdb_key = os.getenv("TMDB_API_KEY", "").strip()
    catalog: list[dict] = []

    if tmdb_key:
        catalog.extend(fetch_tmdb_catalog(tmdb_key, film_limit + doc_limit, serial_limit, seen))
        catalog.extend(fetch_anilist_anime(anime_limit, seen))
    else:
        itunes_films = fetch_itunes_movies(int(film_limit * 0.55), "FILM", seen)
        catalog.extend(itunes_films)
        remaining_films = max(0, film_limit - len(itunes_films))
        if remaining_films > 0:
            catalog.extend(fetch_sampleapis_movies(remaining_films, seen))

        serials, tv_docs = fetch_tvmaze_shows(serial_limit, doc_limit, seen)
        catalog.extend(serials)
        catalog.extend(tv_docs)

        remaining_docs = max(0, doc_limit - len(tv_docs))
        if remaining_docs > 0:
            catalog.extend(fetch_itunes_movies(remaining_docs, "DOKUMENT", seen))

        catalog.extend(fetch_anilist_anime(anime_limit, seen))

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUT_FILE.write_text(json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Gotowe! Zapisano łącznie {len(catalog)} produkcji z okładkami do: {OUTPUT_FILE}")


if __name__ == "__main__":
    main()
