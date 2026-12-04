-- Cómo maneja las vidas cada tipo de locke (antes el frontend lo decidía por el nombre del tipo):
--   none     = sin vidas
--   optional = vidas propias opcionales (Randomlocke, Duallocke: cada entrenador las suyas)
--   required = vidas propias obligatorias (Hardlocke)
--   series   = vidas compartidas en una serie (Megalocke)
ALTER TABLE locke_types ADD COLUMN IF NOT EXISTS lives_mode VARCHAR(10) NOT NULL DEFAULT 'none'
  CHECK (lives_mode IN ('none', 'optional', 'required', 'series'));

UPDATE locke_types SET lives_mode = 'series'   WHERE lower(name) = 'megalocke';
UPDATE locke_types SET lives_mode = 'required' WHERE lower(name) = 'hardlocke';
UPDATE locke_types SET lives_mode = 'optional' WHERE lower(name) IN ('randomlocke', 'duallocke');

-- uses_lives se mantiene como "usa series" (lo usa la sección Series)
UPDATE locke_types SET uses_lives = (lives_mode = 'series');
