// MyMovieLib - MongoDB 7 Initialization Script

db = db.getSiblingDB("mymovielib");

// 1. Collection: filmy (polymorphic movie/series/anime/documentary cards)
db.createCollection("filmy", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["id_movie", "movieTitle", "mediaType"],
      properties: {
        id_movie: { bsonType: "int" },
        movieTitle: { bsonType: "string" },
        mediaType: { enum: ["FILM", "SERIAL", "ANIME", "DOKUMENT"] },
        releaseYear: { bsonType: "int" },
        description: { bsonType: "string" },
        posterUrl: { bsonType: "string" },
        movieTags: {
          bsonType: "array",
          items: { bsonType: "string" }
        },
        cast: {
          bsonType: "array",
          items: { bsonType: "string" }
        }
      }
    }
  }
});

db.filmy.createIndex({ id_movie: 1 }, { unique: true });
db.filmy.createIndex({ movieTitle: "text", movieTags: "text" }, { name: "idx_filmy_text" });

// 2. Collection: oceny_komentarze (4-category ratings & comments)
db.createCollection("oceny_komentarze", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["id_movie", "id_user", "oceny", "created_at"],
      properties: {
        id_movie: { bsonType: "int" },
        id_user: { bsonType: "int" },
        oceny: {
          bsonType: "object",
          required: ["postacie", "fabula", "muzyka", "sceneria"],
          properties: {
            postacie: { bsonType: ["int", "double"], minimum: 1, maximum: 10 },
            fabula: { bsonType: ["int", "double"], minimum: 1, maximum: 10 },
            muzyka: { bsonType: ["int", "double"], minimum: 1, maximum: 10 },
            sceneria: { bsonType: ["int", "double"], minimum: 1, maximum: 10 }
          }
        },
        komentarz: { bsonType: "string" },
        created_at: { bsonType: "date" }
      }
    }
  }
});

db.oceny_komentarze.createIndex({ id_movie: 1, id_user: 1 }, { unique: true });

// 3. Collection: dziennik_zdarzen (event log with 90-day TTL)
db.createCollection("dziennik_zdarzen");
db.dziennik_zdarzen.createIndex(
  { created_at: 1 },
  { expireAfterSeconds: 7776000, name: "idx_dziennik_ttl_90d" }
);
