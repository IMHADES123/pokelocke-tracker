-- v19: Minijuegos (Pokédle, ¿Quién es ese Pokémon?, Quiz de tipos).
-- Cada partida terminada es una fila. Los diarios llevan `day` (fecha en hora de México) y solo se
-- juegan una vez por entrenador y día; los infinitos (racha) llevan day NULL y `score` = racha lograda.
-- Se puede correr más de una vez.
BEGIN;
CREATE TABLE IF NOT EXISTS minigame_results (
  id         SERIAL PRIMARY KEY,
  trainer    VARCHAR(60) NOT NULL,
  game       VARCHAR(30) NOT NULL CHECK (game IN ('pokedle', 'silueta_dia', 'silueta', 'quiz_tipos')),
  day        DATE,
  won        BOOLEAN NOT NULL DEFAULT FALSE,
  attempts   SMALLINT NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 50),
  score      INT NOT NULL DEFAULT 0 CHECK (score BETWEEN 0 AND 100000),
  detail     JSONB,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS minigame_daily_uq
  ON minigame_results (lower(trainer), game, day) WHERE day IS NOT NULL;
CREATE INDEX IF NOT EXISTS minigame_game_idx ON minigame_results (game, created_at);
COMMIT;
