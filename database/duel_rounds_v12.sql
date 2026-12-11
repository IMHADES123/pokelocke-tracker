-- Duallocke: cada combate al mejor de 3 guarda sus peleas (2 o 3), cada una con su ganador
-- y los Pokémon que le quedaron vivos. El ganador del combate y el marcador (2-0 / 2-1) se calculan
-- de las peleas al guardar y se quedan en duel_battles.
CREATE TABLE IF NOT EXISTS duel_rounds (
  id SERIAL PRIMARY KEY,
  battle_id INT NOT NULL REFERENCES duel_battles(id) ON DELETE CASCADE,
  round_no INT NOT NULL CHECK (round_no BETWEEN 1 AND 3),
  winner VARCHAR(50) NOT NULL,
  survivors INT NOT NULL CHECK (survivors BETWEEN 1 AND 6),
  UNIQUE (battle_id, round_no)
);

-- Ya no se pide un solo número de vivos por combate (los combates viejos lo conservan)
ALTER TABLE duel_battles ALTER COLUMN survivors DROP NOT NULL;
