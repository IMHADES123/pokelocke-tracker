-- Claves únicas que el backend da por hechas y que no estaban en el repo.
--   legends:       una ficha por entrenador + línea evolutiva + apodo (lo exige el ON CONFLICT de createLegend)
--   score_pokemon: un mismo apodo y línea evolutiva no se repite dentro de una bitácora (error 23505 → 409)
-- Es seguro correrlo varias veces y en una base donde ya se crearon a mano con otro nombre:
-- si ya existe un índice único equivalente, no crea otro.

-- El índice viejo de legends_v2 solo miraba el apodo: impedía que dos entrenadores
-- tuvieran una leyenda con el mismo nombre.
DROP INDEX IF EXISTS legends_name_unique;

DO $$
BEGIN
  -- Leyendas
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE tablename = 'legends'
      AND indexdef ILIKE 'CREATE UNIQUE INDEX%'
      AND replace(indexdef, ' ', '') ILIKE '%(lower((trainer)::text),evo_line,lower((nickname)::text))%'
  ) THEN
    IF EXISTS (
      SELECT 1 FROM legends GROUP BY lower(trainer), evo_line, lower(nickname) HAVING COUNT(*) > 1
    ) THEN
      RAISE EXCEPTION 'Hay leyendas repetidas (mismo entrenador, línea y apodo). Revísalas con: SELECT lower(trainer), evo_line, lower(nickname), COUNT(*) FROM legends GROUP BY 1,2,3 HAVING COUNT(*) > 1;';
    END IF;
    CREATE UNIQUE INDEX legends_trainer_line_name_unique
      ON legends (lower(trainer), evo_line, lower(nickname));
  END IF;

  -- Pokémon de una bitácora
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE tablename = 'score_pokemon'
      AND indexdef ILIKE 'CREATE UNIQUE INDEX%'
      AND indexname <> 'score_pokemon_pkey'
  ) THEN
    IF EXISTS (
      SELECT 1 FROM score_pokemon GROUP BY log_id, evo_line, lower(nickname) HAVING COUNT(*) > 1
    ) THEN
      RAISE EXCEPTION 'Hay Pokémon repetidos en una bitácora (mismo apodo y línea). Revísalos con: SELECT log_id, evo_line, lower(nickname), COUNT(*) FROM score_pokemon GROUP BY 1,2,3 HAVING COUNT(*) > 1;';
    END IF;
    CREATE UNIQUE INDEX score_pokemon_log_line_name_unique
      ON score_pokemon (log_id, evo_line, lower(nickname));
  END IF;
END $$;

-- Para ver qué índices quedaron:
--   SELECT tablename, indexname, indexdef FROM pg_indexes
--   WHERE tablename IN ('legends', 'score_pokemon') ORDER BY 1, 2;
