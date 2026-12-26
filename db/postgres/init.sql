-- MyMovieLib - PostgreSQL 16 Initialization Schema (3NF)

CREATE TABLE IF NOT EXISTS uzytkownicy (
    id_user       SERIAL PRIMARY KEY,
    username      VARCHAR(64)  NOT NULL UNIQUE,
    email         VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT         NOT NULL,
    role          VARCHAR(16)  NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'ADMIN')),
    auth_provider VARCHAR(32)  NOT NULL DEFAULT 'LOCAL' CHECK (auth_provider IN ('LOCAL', 'GOOGLE')),
    google_sub    VARCHAR(255) UNIQUE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS filmy (
    id_movie      SERIAL PRIMARY KEY,
    title         VARCHAR(255) NOT NULL,
    media_type    VARCHAR(16)  NOT NULL CHECK (media_type IN ('FILM', 'SERIAL', 'ANIME', 'DOKUMENT')),
    release_year  INT          CHECK (release_year BETWEEN 1888 AND 2100),
    is_public     BOOLEAN      NOT NULL DEFAULT TRUE,
    created_by    INT          REFERENCES uzytkownicy(id_user) ON DELETE SET NULL,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lista_uzytkownika (
    id_user       INT         NOT NULL REFERENCES uzytkownicy(id_user) ON DELETE CASCADE,
    id_movie      INT         NOT NULL REFERENCES filmy(id_movie) ON DELETE CASCADE,
    status        VARCHAR(20) NOT NULL CHECK (status IN ('to_watch', 'already_watched')),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id_user, id_movie)
);

CREATE TABLE IF NOT EXISTS propozycje_filmu (
    id_propozycji SERIAL PRIMARY KEY,
    id_user       INT          NOT NULL REFERENCES uzytkownicy(id_user) ON DELETE CASCADE,
    id_movie      INT          REFERENCES filmy(id_movie) ON DELETE SET NULL,
    title         VARCHAR(255) NOT NULL,
    media_type    VARCHAR(16)  NOT NULL CHECK (media_type IN ('FILM', 'SERIAL', 'ANIME', 'DOKUMENT')),
    release_year  INT          CHECK (release_year BETWEEN 1888 AND 2100),
    description   TEXT,
    poster_url    TEXT,
    cast_members  JSONB        NOT NULL DEFAULT '[]'::jsonb,
    tags          JSONB        NOT NULL DEFAULT '[]'::jsonb,
    status        VARCHAR(16)  NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    reviewed_at   TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS propozycje_wiadomosci (
    id_message    SERIAL PRIMARY KEY,
    id_propozycji INT         NOT NULL REFERENCES propozycje_filmu(id_propozycji) ON DELETE CASCADE,
    sender_id     INT         NOT NULL REFERENCES uzytkownicy(id_user) ON DELETE CASCADE,
    sender_role   VARCHAR(16) NOT NULL CHECK (sender_role IN ('USER', 'ADMIN')),
    message       TEXT        NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS outbox_events (
    id_event       BIGSERIAL PRIMARY KEY,
    aggregate_type VARCHAR(64) NOT NULL,
    aggregate_id   INT         NOT NULL,
    event_type     VARCHAR(64) NOT NULL,
    payload        JSONB       NOT NULL,
    processed      BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at   TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_outbox_unprocessed
    ON outbox_events (processed, created_at)
    WHERE processed = FALSE;

-- Trigger: enqueue outbox event when user list changes
CREATE OR REPLACE FUNCTION fn_outbox_lista_uzytkownika()
RETURNS TRIGGER AS $$
BEGIN
    IF (TG_OP = 'DELETE') THEN
        INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload)
        VALUES (
            'LISTA_UZYTKOWNIKA',
            OLD.id_movie,
            'USER_LIST_REMOVED',
            jsonb_build_object('id_user', OLD.id_user, 'id_movie', OLD.id_movie, 'status', OLD.status)
        );
        RETURN OLD;
    ELSE
        NEW.updated_at := NOW();
        INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload)
        VALUES (
            'LISTA_UZYTKOWNIKA',
            NEW.id_movie,
            'USER_LIST_UPSERTED',
            jsonb_build_object('id_user', NEW.id_user, 'id_movie', NEW.id_movie, 'status', NEW.status)
        );
        RETURN NEW;
    END IF;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_outbox_lista_uzytkownika ON lista_uzytkownika;
CREATE TRIGGER trg_outbox_lista_uzytkownika
AFTER INSERT OR UPDATE OR DELETE ON lista_uzytkownika
FOR EACH ROW EXECUTE FUNCTION fn_outbox_lista_uzytkownika();

-- Stored Procedure: approve movie proposal in a single ACID transaction
CREATE OR REPLACE PROCEDURE zatwierdz_propozycje(p_id_propozycji INT)
LANGUAGE plpgsql
AS $$
DECLARE
    v_prop RECORD;
    v_new_movie_id INT;
BEGIN
    SELECT * INTO v_prop
    FROM propozycje_filmu
    WHERE id_propozycji = p_id_propozycji AND status = 'PENDING'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Propozycja % nie istnieje lub została już rozpatrzona.', p_id_propozycji;
    END IF;

    INSERT INTO filmy (title, media_type, release_year)
    VALUES (v_prop.title, v_prop.media_type, v_prop.release_year)
    RETURNING id_movie INTO v_new_movie_id;

    UPDATE propozycje_filmu
    SET status = 'APPROVED', reviewed_at = NOW()
    WHERE id_propozycji = p_id_propozycji;

    INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload)
    VALUES (
        'FILM',
        v_new_movie_id,
        'MOVIE_CREATED',
        jsonb_build_object(
            'id_movie', v_new_movie_id,
            'title', v_prop.title,
            'media_type', v_prop.media_type,
            'release_year', v_prop.release_year,
            'description', v_prop.description
        )
    );
END;
$$;

-- Reporting View: movie list statistics
CREATE OR REPLACE VIEW v_raport_popularnosci AS
SELECT
    f.id_movie,
    f.title,
    f.media_type,
    f.release_year,
    COUNT(*) FILTER (WHERE l.status = 'to_watch')        AS to_watch_count,
    COUNT(*) FILTER (WHERE l.status = 'already_watched') AS watched_count
FROM filmy f
LEFT JOIN lista_uzytkownika l ON l.id_movie = f.id_movie
GROUP BY f.id_movie, f.title, f.media_type, f.release_year;
