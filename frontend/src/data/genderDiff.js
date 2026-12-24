// Pokémon con diferencias de género visibles (has_gender_differences de PokéAPI, por id de especie).
// El arte oficial de PokéAPI solo trae al macho, así que para la hembra se usa:
// - arte oficial de la forma hembra cuando existe (Frillish, Jellicent, Pyroar),
// - arte oficial de la variedad hembra (Meowstic, Indeedee, Basculegion, Oinkologne),
// - y si no, el modelo de Pokémon HOME (ej: Heracross con cuerno de corazón).
// Misma tabla que database/female_images_v13.sql.
const BASE = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other';

export const GENDER_DIFF = new Set([
  3, 12, 19, 20, 25, 26, 41, 42, 44, 45, 64, 65, 84, 85, 97, 111, 112, 118, 119, 123,
  129, 130, 133, 154, 165, 166, 178, 185, 186, 190, 194, 195, 198, 202, 203, 207, 208, 212, 214, 215,
  217, 221, 224, 229, 232, 255, 256, 257, 267, 269, 272, 274, 275, 307, 308, 315, 316, 317, 322, 323,
  332, 350, 369, 396, 397, 398, 399, 400, 401, 402, 403, 404, 405, 407, 415, 417, 418, 419, 424, 443,
  444, 445, 449, 450, 453, 454, 456, 457, 459, 460, 461, 464, 465, 473, 521, 592, 593, 668, 678, 876,
  902, 916,
]);
const ART_FORM = new Set([592, 593, 668]); // official-artwork/<id>-female.png
export const FEMALE_VARIETY = { 678: 10025, 876: 10186, 902: 10248, 916: 10254 }; // variedad -female

// Imagen de la hembra de una especie, o null si se ve igual que el macho
export function femaleArtwork(id, shiny = false) {
  id = Number(id);
  if (!GENDER_DIFF.has(id) && !FEMALE_VARIETY[id]) return null;
  const s = shiny ? 'shiny/' : '';
  if (ART_FORM.has(id)) return `${BASE}/official-artwork/${s}${id}-female.png`;
  if (FEMALE_VARIETY[id]) return `${BASE}/official-artwork/${s}${FEMALE_VARIETY[id]}.png`;
  return `${BASE}/home/${s}female/${id}.png`;
}
