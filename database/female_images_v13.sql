-- v13: imagen de hembra para los Pokémon con diferencias de género que ya están registrados.
-- Misma tabla que frontend/src/data/genderDiff.js. Solo cambia imágenes de arte oficial del macho
-- (las que pone "Autocompletar"); URLs puestas a mano o de otras formas se quedan igual.
-- Se puede correr más de una vez: lo ya cambiado ya no coincide con el patrón.
BEGIN;

CREATE OR REPLACE FUNCTION pg_temp.female_image(url text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN m IS NULL THEN NULL
    -- Arte oficial de la forma hembra (Frillish, Jellicent, Pyroar)
    WHEN m[3]::int IN (592, 593, 668)
      THEN m[1] || 'official-artwork/' || coalesce(m[2], '') || m[3] || '-female.png'
    -- Arte oficial de la variedad hembra (Meowstic, Indeedee, Basculegion, Oinkologne)
    WHEN m[3]::int IN (678, 876, 902, 916)
      THEN m[1] || 'official-artwork/' || coalesce(m[2], '')
        || CASE m[3]::int WHEN 678 THEN 10025 WHEN 876 THEN 10186 WHEN 902 THEN 10248 ELSE 10254 END || '.png'
    -- Modelo de Pokémon HOME (ej: Heracross con cuerno de corazón)
    WHEN m[3]::int IN (
      3, 12, 19, 20, 25, 26, 41, 42, 44, 45, 64, 65, 84, 85, 97, 111, 112, 118, 119, 123, 129,
      130, 133, 154, 165, 166, 178, 185, 186, 190, 194, 195, 198, 202, 203, 207, 208, 212, 214,
      215, 217, 221, 224, 229, 232, 255, 256, 257, 267, 269, 272, 274, 275, 307, 308, 315, 316,
      317, 322, 323, 332, 350, 369, 396, 397, 398, 399, 400, 401, 402, 403, 404, 405, 407, 415,
      417, 418, 419, 424, 443, 444, 445, 449, 450, 453, 454, 456, 457, 459, 460, 461, 464, 465,
      473, 521)
      THEN m[1] || 'home/' || coalesce(m[2], '') || 'female/' || m[3] || '.png'
  END
  FROM (SELECT regexp_match(url,
    '^(https://raw\.githubusercontent\.com/PokeAPI/sprites/master/sprites/pokemon/other/)official-artwork/(shiny/)?(\d+)\.png$'
  ) AS m) x
$$;

UPDATE score_pokemon SET image_url = pg_temp.female_image(image_url)
 WHERE gender = 'F' AND pg_temp.female_image(image_url) IS NOT NULL;

UPDATE champions SET image_url = pg_temp.female_image(image_url)
 WHERE gender = 'F' AND pg_temp.female_image(image_url) IS NOT NULL;

UPDATE legends SET image_url = pg_temp.female_image(image_url)
 WHERE gender = 'F' AND pg_temp.female_image(image_url) IS NOT NULL;

COMMIT;
