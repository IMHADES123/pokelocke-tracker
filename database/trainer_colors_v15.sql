-- v15: colores nuevos de los entrenadores (el rojo cansaba)
-- Hades = azul celeste, Kore = rosa. Se puede correr más de una vez.
UPDATE trainers SET color = '#38bdf8' WHERE lower(name) = 'hades';
UPDATE trainers SET color = '#f472b6' WHERE lower(name) = 'kore';
ALTER TABLE trainers ALTER COLUMN color SET DEFAULT '#38bdf8';
