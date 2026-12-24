# MyMovieLib – Biblioteka filmowa (Polyglot Persistence)

**MyMovieLib** to aplikacja webowa (Mobile-First PWA) umożliwiająca katalogowanie filmów, seriali, anime i dokumentów, prowadzenie prywatnych list (*Do obejrzenia* / *Obejrzane*), ocenianie produkcji w 4 podkategoriach, zgłaszanie nowych tytułów oraz korzystanie z rekomendacji opartych na grafie powiązań.

System wykorzystuje architekturę **Polyglot Persistence**, łącząc trzy różne silniki baz danych, z których każdy odpowiada za obszar najlepiej dopasowany do jego modelu danych.

---

## Architektura i podział baz danych

| Baza danych | Wersja | Odpowiedzialność |
| :--- | :--- | :--- |
| **PostgreSQL** | `16` | Konta użytkowników i role (`USER`, `ADMIN`), podstawowy rejestr tytułów, listy `to_watch` / `already_watched`, propozycje nowych tytułów, tabela `outbox_events`, transakcje ACID, wyzwalacze i raporty SQL |
| **MongoDB** | `7` | Pełne karty tytułów o zmiennej strukturze (`FILM`, `SERIAL`, `ANIME`, `DOKUMENT`), komentarze i szczegółowe oceny (`postacie`, `fabuła`, `muzyka`, `sceneria`), dziennik zdarzeń z indeksem TTL (90 dni) |
| **Neo4j** | `5` | Graf powiązań (`Uzytkownik`, `Film`, `Osoba`, `Tag`, `Studio`), rekomendacje *„Inni obejrzeli też”*, podobieństwo użytkowników oraz zapytania ścieżkowe z `reduce` |

**Synchronizacja danych:** Wszystkie bazy współdzielą identyfikatory (`id_user`, `id_movie` nadawane przez PostgreSQL). Zmiany zatwierdzone w PostgreSQL trafiają do tabeli `outbox_events`, skąd proces w tle (worker) propaguje je do MongoDB i Neo4j (*eventual consistency*).

---

## Stos technologiczny

* **Bazy danych:** Docker Compose (`postgres:16`, `mongo:7`, `neo4j:5`)
* **Backend:** Python 3.11+, FastAPI, Uvicorn, Pydantic, `psycopg`, `pymongo`, `neo4j`, `Faker`
* **Frontend:** React, TypeScript, Vite, Tailwind CSS, TanStack Query, React Router, `lucide-react`, `vite-plugin-pwa`

---

## Struktura projektu

```text
mymovielib/
├── docker-compose.yml       # Kontenery z 3 bazami danych (dev)
├── .env.example             # Szablon zmiennych środowiskowych
├── README.md                # Dokumentacja projektu
├── db/
│   ├── postgres/
│   │   └── init.sql         # Schemat tabel (3NF), wyzwalacze, procedura, widok
│   ├── mongo/
│   │   └── init.js          # Walidacja $jsonSchema, indeks tekstowy i TTL
│   └── neo4j/
│       └── init.cypher      # Ograniczenia CREATE CONSTRAINT dla węzłów
├── backend/
│   ├── app/
│   │   ├── main.py          # Punkt startowy FastAPI, CORS, worker outbox
│   │   ├── config.py        # Konfiguracja zmiennych środowiskowych
│   │   ├── db/              # Połączenia: postgres.py, mongo.py, neo4j.py
│   │   ├── routers/         # Endpointy: filmy.py, szukaj.py, uzytkownicy.py, propozycje.py
│   │   └── workers/         # outbox_sync.py (synchronizacja SQL -> Mongo/Neo4j)
│   ├── seed.py              # Generator spójnych danych testowych (Faker)
│   ├── requirements.txt     # Zależności Pythona
│   └── .env                 # Lokalna konfiguracja (nie commitować do repo!)
└── frontend/
    ├── src/
    │   ├── api/             # Klient HTTP (zapytania pod /api/...)
    │   ├── components/      # BottomNav, MovieCard, TagPill, RatingStars
    │   └── pages/           # Home, Search, MyLists, Account, MovieDetails
    ├── vite.config.ts       # Proxy /api -> localhost:8000 oraz manifest PWA
    └── package.json
```

---

## Wymagania wstępne

Przed uruchomieniem projektu upewnij się, że masz zainstalowane:
* [Docker Desktop](https://www.docker.com/products/docker-desktop/) (z `docker compose`)
* [Python 3.11+](https://www.python.org/downloads/)
* [Node.js 20+](https://nodejs.org/) i `npm`

---

## Instrukcja uruchomienia (Środowisko lokalne DEV)

### 1. Klonowanie repozytorium
```bash
git clone <adres-twojego-repozytorium>
cd mymovielib
```

### 2. Uruchomienie baz danych (Docker)
Uruchom kontenery PostgreSQL, MongoDB oraz Neo4j w tle:
```bash
docker compose up -d
```

Sprawdź, czy wszystkie kontenery działają poprawnie:
```bash
docker compose ps
```

Dostępne porty lokalne:
* **PostgreSQL:** `localhost:5432`
* **MongoDB:** `localhost:27017`
* **Neo4j Browser (panel www):** `http://localhost:7474` (login: `neo4j`, hasło: `adminpassword`)
* **Neo4j Bolt:** `bolt://localhost:7687`

### 3. Konfiguracja i uruchomienie Backendu (FastAPI)
Przejdź do katalogu `backend`, utwórz środowisko wirtualne i zainstaluj zależności:
```bash
cd backend
python -m venv .venv
```

Aktywuj środowisko wirtualne:
* **Linux / macOS:**
  ```bash
  source .venv/bin/activate
  ```
* **Windows (PowerShell):**
  ```powershell
  .venv\Scripts\Activate.ps1
  ```

Zainstaluj pakiety:
```bash
pip install -r requirements.txt
```

Utwórz plik `backend/.env` na podstawie poniższego szablonu:
```env
POSTGRES_DSN=postgresql://admin:adminpassword@localhost:5432/mymovielib
MONGO_URI=mongodb://admin:adminpassword@localhost:27017/
MONGO_DB=mymovielib
NEO4J_URI=bolt://localhost:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=adminpassword
```

*(Opcjonalnie, przy pierwszym uruchomieniu)* Zasiej bazy spójnymi danymi testowymi:
```bash
python seed.py
```

Uruchom serwer developerski z automatycznym przeładowywaniem:
```bash
uvicorn app.main:app --reload --port 8000
```

* API działa pod adresem: `http://localhost:8000`
* Interaktywna dokumentacja **Swagger UI**: `http://localhost:8000/docs`

### 4. Uruchomienie Frontendu (React + Vite PWA)
W **nowym oknie terminala** przejdź do katalogu `frontend`, zainstaluj zależności i uruchom aplikację:
```bash
cd frontend
npm install
npm run dev
```

* Aplikacja webowa działa pod adresem: `http://localhost:5173`
* Zapytania pod `/api/...` są automatycznie przekierowywane przez proxy Vite na `http://localhost:8000`.

---

## Główne endpointy przekrojowe (3 bazy)

| Endpoint | Metoda | Opis i wykorzystane bazy |
| :--- | :--- | :--- |
| `/api/filmy/{id}` | `GET` | **MongoDB:** opis, okładka, obsada, oceny i komentarze. **PostgreSQL:** status na listach użytkownika (`to_watch` / `already_watched`). **Neo4j:** podobne tytuły i rekomendacje |
| `/api/szukaj?fraza=...` | `GET` | **MongoDB:** wyszukiwanie pełnotekstowe (`movieTitle`, `movieTags`) + zapis zdarzenia. **PostgreSQL:** sprawdzenie, czy tytuł nie oczekuje już w `propozycje_filmu` |
| `/api/uzytkownicy/{id}/profil` | `GET` | **PostgreSQL:** dane konta, listy i status zgłoszonych propozycji. **MongoDB:** historia ocen i ostatnio oglądane karty. **Neo4j:** spersonalizowane rekomendacje |

---

## Zatrzymywanie i czyszczenie środowiska

* Zatrzymanie baz danych (z zachowaniem danych na wolumenach):
  ```bash
  docker compose down
  ```
* Całkowite wyczyszczenie baz danych (usunięcie wolumenów i ponowne uruchomienie skryptów inicjalizujących):
  ```bash
  docker compose down -v
  ```

---

## Wdrożenie produkcyjne (Docker Image)

Docelowo aplikacja (FastAPI + zbudowany frontend Reacta w `frontend/dist`) może zostać spakowana do pojedynczego obrazu Docker (multi-stage build) jako 4. kontener w `docker-compose.yml`. Przy przenoszeniu na serwer wystarczy podmienić w zmiennych środowiskowych `localhost` na nazwy serwisów z Dockera (`postgres`, `mongo`, `neo4j`).