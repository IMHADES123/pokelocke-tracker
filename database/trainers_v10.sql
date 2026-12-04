-- Perfiles: cada entrenador entra con su nombre y contraseña.
-- La contraseña se crea la primera vez que el entrenador entra (pide también la ACCESS_KEY del servidor).
CREATE TABLE IF NOT EXISTS trainers (
  id SERIAL PRIMARY KEY,
  name VARCHAR(50) NOT NULL,
  color VARCHAR(7) NOT NULL DEFAULT '#e53935',
  password_hash TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS trainers_name_unique ON trainers (lower(name));

INSERT INTO trainers (name, color) VALUES ('Hades', '#e53935'), ('Kore', '#ff5fa2')
  ON CONFLICT (lower(name)) DO NOTHING;

-- Duallockes que ya existan: un lugar es de Hades y el otro de Kore
-- (si Hades ya era el segundo entrenador o Kore el primero, se respeta ese orden).
CREATE TEMP TABLE dual_map AS
SELECT id, trainer AS old1, trainer2 AS old2,
       CASE WHEN lower(trainer2) = 'hades' OR lower(trainer) = 'kore' THEN 'Kore' ELSE 'Hades' END AS new1,
       CASE WHEN lower(trainer2) = 'hades' OR lower(trainer) = 'kore' THEN 'Hades' ELSE 'Kore' END AS new2
FROM lockes WHERE trainer2 IS NOT NULL;
UPDATE score_logs s SET trainer = CASE WHEN lower(s.trainer) = lower(m.old2) THEN m.new2 ELSE m.new1 END
  FROM dual_map m WHERE s.locke_id = m.id;
UPDATE champions c SET trainer = CASE WHEN lower(c.trainer) = lower(m.old2) THEN m.new2 ELSE m.new1 END
  FROM dual_map m WHERE c.locke_id = m.id;
UPDATE lockes l SET trainer = m.new1, trainer2 = m.new2 FROM dual_map m WHERE l.id = m.id;
DROP TABLE dual_map;

-- Lo demás es de Hades (Kore todavía no tiene nada): cualquier nombre que no sea
-- Hades ni Kore (por ejemplo 'Yo') pasa a 'Hades', y 'hades' en minúsculas queda con su nombre oficial.
UPDATE lockes       SET trainer  = CASE WHEN lower(trainer) = 'kore' THEN 'Kore' ELSE 'Hades' END
  WHERE trainer NOT IN ('Hades', 'Kore');
UPDATE score_logs   SET trainer  = CASE WHEN lower(trainer) = 'kore' THEN 'Kore' ELSE 'Hades' END
  WHERE trainer NOT IN ('Hades', 'Kore');
UPDATE champions    SET trainer  = CASE WHEN lower(trainer) = 'kore' THEN 'Kore' ELSE 'Hades' END
  WHERE trainer NOT IN ('Hades', 'Kore');
UPDATE locke_series SET trainer  = CASE WHEN lower(trainer) = 'kore' THEN 'Kore' ELSE 'Hades' END
  WHERE trainer NOT IN ('Hades', 'Kore');
-- Leyendas: solo se renombran las que no chocan con una ficha que ya sea de Hades
UPDATE legends l SET trainer = 'Hades'
  WHERE lower(l.trainer) NOT IN ('hades', 'kore')
    AND NOT EXISTS (SELECT 1 FROM legends h WHERE lower(h.trainer) = 'hades'
                    AND h.evo_line = l.evo_line AND lower(h.nickname) = lower(l.nickname));

-- Para revisar:
--   SELECT id, name, password_hash IS NOT NULL AS tiene_contrasena FROM trainers;
--   SELECT * FROM legends WHERE lower(trainer) NOT IN ('hades', 'kore');  -- debería salir vacío
