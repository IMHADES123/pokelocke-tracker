-- v16: motivo de muerte de un Pokémon de bitácora ("Gyarados de Misty", "Crítico del rival"…)
-- Se escribe al tocar 💀 Murió (opcional) y se borra al revivir. Se puede correr más de una vez.
ALTER TABLE score_pokemon ADD COLUMN IF NOT EXISTS death_cause VARCHAR(120);
