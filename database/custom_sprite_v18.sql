-- v18: personaje personalizado en "Mi perfil" (además de la galería).
-- avatar_custom: URL externa o '/api/trainer-sprites/<id>?v=<n>' si se subió la imagen.
-- Se usa cuando avatar_sprite = 'custom'. Se puede correr más de una vez.
BEGIN;
ALTER TABLE trainers ADD COLUMN IF NOT EXISTS avatar_custom TEXT;
CREATE TABLE IF NOT EXISTS trainer_sprites (
  trainer_id INT PRIMARY KEY REFERENCES trainers(id) ON DELETE CASCADE,
  mime       VARCHAR(20) NOT NULL CHECK (mime IN ('image/png', 'image/jpeg', 'image/webp', 'image/gif')),
  data       BYTEA NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
COMMIT;
