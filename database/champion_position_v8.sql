-- Posición de cada campeón en el Hall de la Fama de su entrenador (1 = el que mejor lo hizo en la liga).
-- Los puntos de leyenda por locke ganado salen de aquí: posición 1 → 6 puntos … posición 6 → 1 punto.
ALTER TABLE champions ADD COLUMN IF NOT EXISTS position INT CHECK (position BETWEEN 1 AND 6);

-- Los campeones que ya existen conservan el orden en que se registraron (como se calculaba antes)
UPDATE champions c SET position = r.pos
FROM (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY locke_id, lower(trainer) ORDER BY id) AS pos
  FROM champions
) r
WHERE r.id = c.id AND c.position IS NULL AND r.pos <= 6;

CREATE UNIQUE INDEX IF NOT EXISTS champions_locke_trainer_position_unique
  ON champions (locke_id, lower(trainer), position);
