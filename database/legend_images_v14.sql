-- v14: imagen personalizada de las leyendas (botón "Personalizar leyenda").
-- custom_image: URL externa, o '/api/legend-images/<id>?v=<n>' si la imagen se subió.
-- Ningún proceso automático (autocompletar, imágenes de hembra, evolucionar) toca esta columna:
-- solo cambia cuando alguien la personaliza o la quita.
-- Las imágenes subidas se guardan en legend_images (en la misma base, como bytes; ~50 KB cada una).
-- Se puede correr más de una vez.
BEGIN;

ALTER TABLE legends ADD COLUMN IF NOT EXISTS custom_image TEXT;

CREATE TABLE IF NOT EXISTS legend_images (
  legend_id  INT PRIMARY KEY REFERENCES legends(id) ON DELETE CASCADE,
  mime       VARCHAR(20) NOT NULL CHECK (mime IN ('image/png', 'image/jpeg', 'image/webp', 'image/gif')),
  data       BYTEA NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- La imagen que antes se escribía a mano en "Editar leyenda" pasa a ser la personalizada
UPDATE legends SET custom_image = image_url
 WHERE custom_image IS NULL AND image_url IS NOT NULL AND image_url <> '';

COMMIT;
