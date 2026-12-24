// MyMovieLib - Neo4j 5 Initialization Constraints

CREATE CONSTRAINT uzytkownik_id_unique IF NOT EXISTS
FOR (u:Uzytkownik)
REQUIRE u.id_user IS UNIQUE;

CREATE CONSTRAINT film_id_unique IF NOT EXISTS
FOR (f:Film)
REQUIRE f.id_movie IS UNIQUE;

CREATE CONSTRAINT osoba_name_unique IF NOT EXISTS
FOR (o:Osoba)
REQUIRE o.name IS UNIQUE;

CREATE CONSTRAINT tag_name_unique IF NOT EXISTS
FOR (t:Tag)
REQUIRE t.name IS UNIQUE;

CREATE CONSTRAINT studio_name_unique IF NOT EXISTS
FOR (s:Studio)
REQUIRE s.name IS UNIQUE;
