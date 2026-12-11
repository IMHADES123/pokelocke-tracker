-- Duallocke: combates al mejor de 3 entre los dos entrenadores del locke.
-- El ganador siempre hace 2 rondas; el perdedor 0 (2-0) o 1 (2-1).
-- survivors = Pokémon vivos del ganador al terminar (criterio de desempate).
CREATE TABLE IF NOT EXISTS duel_battles (
  id SERIAL PRIMARY KEY,
  locke_id INT NOT NULL REFERENCES lockes(id) ON DELETE CASCADE,
  winner VARCHAR(50) NOT NULL,
  loser_rounds INT NOT NULL DEFAULT 0 CHECK (loser_rounds BETWEEN 0 AND 1),
  survivors INT NOT NULL CHECK (survivors BETWEEN 1 AND 6),
  note TEXT,
  created_by VARCHAR(50),
  created_at TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS duel_battles_locke_idx ON duel_battles (locke_id);
