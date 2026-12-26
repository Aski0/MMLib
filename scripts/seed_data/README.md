# Generator dużej bazy przykładowych danych (`scripts/seed_data`)

Ten katalog zawiera 3-etapowy pipeline do zasilania **MyMovieLib** prawdziwymi produkcjami wraz z okładkami (miniaturkami) oraz realistyczną, syntetyczną aktywnością użytkowników (listy `to_watch` / `already_watched`, oceny `0–10` w 4 kategoriach i komentarze).

## Źródła prawdziwych produkcji i okładek

1. **Tryb bez klucza API (domyślny — działa od razu):**
   * **iTunes Search API + SampleAPIs** → prawdziwe filmy (`FILM`) i dokumenty (`DOKUMENT`) z okładkami HD / IMDb
   * **TVMaze API** → popularne seriale (`SERIAL`) i dokumenty (`DOKUMENT`) z okładkami i opisami
   * **AniList GraphQL API** → topowe anime (`ANIME`) z okładkami, studiami i gatunkami
2. **Tryb TMDB (opcjonalny — polskie opisy i okładki `w500`):**
   * Wystarczy ustawić darmowy klucz: `$env:TMDB_API_KEY="twoj_klucz"` przed uruchomieniem `fetch_catalog.py`.

## Uruchomienie krok po kroku (PowerShell z katalogu głównego repo)

```powershell
# 1. Pobierz ~1000 prawdziwych tytułów z okładkami -> scripts/seed_data/data/catalog.json
backend\.venv\Scripts\python.exe scripts\seed_data\fetch_catalog.py --target 1000

# 2. Wygeneruj 150 syntetycznych użytkowników w klastrach gustów -> scripts/seed_data/data/synthetic_activity.json
backend\.venv\Scripts\python.exe scripts\seed_data\generate_users_activity.py --users 150

# 3. Załaduj wsadowo do PostgreSQL, MongoDB i Neo4j (kilka sekund!)
#    Flaga --reset czyści stare dane testowe (zachowuje Twoje prywatne konto!)
backend\.venv\Scripts\python.exe scripts\seed_data\load_databases.py --reset
```

## Dlaczego podział na 3 skrypty?

* **Szybkie ponowne ładowanie:** po pobraniu `catalog.json` możesz wielokrotnie testować różne liczby użytkowników (`--users 100`) i odświeżać bazy bez ponownego odpytywania zewnętrznych API.
* **Realistyczne klastry w Neo4j (`/eksploruj`):** `generate_users_activity.py` przypisuje syntetycznym użytkownikom archetypy gustów (np. fani anime, sci-fi/akcji, kryminałów, dokumentów), dzięki czemu na mapie **Eksploruj** powstają naturalne skupiska powiązanych tytułów z okładkami zamiast losowego szumu.
