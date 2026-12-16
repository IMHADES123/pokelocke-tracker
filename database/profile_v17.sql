-- v17: perfil personalizado de cada entrenador ("Mi perfil").
-- display_name: nombre para mostrar (el nombre de entrada "name" no cambia: es la llave de bitácoras, lockes, etc.).
-- title: frase bajo el nombre. avatar_sprite: personaje de los juegos (id de los sprites de entrenador de Showdown).
-- photo_url: '/api/trainer-photos/<id>?v=<n>' si subió foto. buddy_*: Pokémon compañero (de sus leyendas).
-- Se puede correr más de una vez.
BEGIN;
ALTER TABLE trainers ADD COLUMN IF NOT EXISTS display_name VARCHAR(40);
ALTER TABLE trainers ADD COLUMN IF NOT EXISTS title VARCHAR(60);
ALTER TABLE trainers ADD COLUMN IF NOT EXISTS avatar_sprite VARCHAR(40);
ALTER TABLE trainers ADD COLUMN IF NOT EXISTS photo_url TEXT;
ALTER TABLE trainers ADD COLUMN IF NOT EXISTS buddy_name VARCHAR(40);
ALTER TABLE trainers ADD COLUMN IF NOT EXISTS buddy_image TEXT;
CREATE TABLE IF NOT EXISTS trainer_photos (
  trainer_id INT PRIMARY KEY REFERENCES trainers(id) ON DELETE CASCADE,
  mime       VARCHAR(20) NOT NULL CHECK (mime IN ('image/png', 'image/jpeg', 'image/webp', 'image/gif')),
  data       BYTEA NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
COMMIT;
