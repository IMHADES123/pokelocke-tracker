-- Duallocke: un locke jugado por dos entrenadores, con una bitácora, vidas y Hall de la Fama por entrenador.

-- Cuántas bitácoras (una por entrenador) admite cada tipo de locke
ALTER TABLE locke_types ADD COLUMN IF NOT EXISTS max_logs INT NOT NULL DEFAULT 1
  CHECK (max_logs BETWEEN 1 AND 2);

INSERT INTO locke_types (name, uses_lives, max_logs) VALUES ('Duallocke', FALSE, 2)
  ON CONFLICT (name) DO UPDATE SET max_logs = 2;

-- Segundo entrenador del locke (solo en tipos con max_logs = 2)
ALTER TABLE lockes ADD COLUMN IF NOT EXISTS trainer2 VARCHAR(50);

-- Entrenador dueño de cada bitácora y de cada campeón
ALTER TABLE score_logs ADD COLUMN IF NOT EXISTS trainer VARCHAR(50);
UPDATE score_logs s SET trainer = l.trainer FROM lockes l WHERE l.id = s.locke_id AND s.trainer IS NULL;
ALTER TABLE score_logs ALTER COLUMN trainer SET NOT NULL;

ALTER TABLE champions ADD COLUMN IF NOT EXISTS trainer VARCHAR(50);
UPDATE champions c SET trainer = l.trainer FROM lockes l WHERE l.id = c.locke_id AND c.trainer IS NULL;
ALTER TABLE champions ALTER COLUMN trainer SET NOT NULL;

-- Un locke = una bitácora por entrenador.
-- Si este índice falla, hay lockes con bitácoras repetidas; encuéntralas con:
--   SELECT locke_id, lower(trainer), COUNT(*) FROM score_logs GROUP BY 1, 2 HAVING COUNT(*) > 1;
CREATE UNIQUE INDEX IF NOT EXISTS score_logs_locke_trainer_unique
  ON score_logs (locke_id, lower(trainer));
