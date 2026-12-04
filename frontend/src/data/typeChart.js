// Tabla de efectividad de tipos (Gen 6 en adelante, con Hada).
// Claves en inglés (como en PokéAPI y en pokemon_types); `label` en español para la UI.
export const TYPES = [
  { key: 'Normal', label: 'Normal', short: 'NOR', color: '#A8A77A' },
  { key: 'Fire', label: 'Fuego', short: 'FUE', color: '#EE8130' },
  { key: 'Water', label: 'Agua', short: 'AGU', color: '#6390F0' },
  { key: 'Electric', label: 'Eléctrico', short: 'ELE', color: '#F7D02C' },
  { key: 'Grass', label: 'Planta', short: 'PLA', color: '#7AC74C' },
  { key: 'Ice', label: 'Hielo', short: 'HIE', color: '#96D9D6' },
  { key: 'Fighting', label: 'Lucha', short: 'LUC', color: '#C22E28' },
  { key: 'Poison', label: 'Veneno', short: 'VEN', color: '#A33EA1' },
  { key: 'Ground', label: 'Tierra', short: 'TIE', color: '#E2BF65' },
  { key: 'Flying', label: 'Volador', short: 'VOL', color: '#A98FF3' },
  { key: 'Psychic', label: 'Psíquico', short: 'PSI', color: '#F95587' },
  { key: 'Bug', label: 'Bicho', short: 'BIC', color: '#A6B91A' },
  { key: 'Rock', label: 'Roca', short: 'ROC', color: '#B6A136' },
  { key: 'Ghost', label: 'Fantasma', short: 'FAN', color: '#735797' },
  { key: 'Dragon', label: 'Dragón', short: 'DRA', color: '#6F35FC' },
  { key: 'Dark', label: 'Siniestro', short: 'SIN', color: '#705746' },
  { key: 'Steel', label: 'Acero', short: 'ACE', color: '#B7B7CE' },
  { key: 'Fairy', label: 'Hada', short: 'HAD', color: '#D685AD' },
];

export const TYPE_BY_KEY = Object.fromEntries(TYPES.map((t) => [t.key, t]));

// atacante → { defensor: multiplicador } (solo lo que no es x1)
const CHART = {
  Normal: { Rock: 0.5, Ghost: 0, Steel: 0.5 },
  Fire: { Fire: 0.5, Water: 0.5, Grass: 2, Ice: 2, Bug: 2, Rock: 0.5, Dragon: 0.5, Steel: 2 },
  Water: { Fire: 2, Water: 0.5, Grass: 0.5, Ground: 2, Rock: 2, Dragon: 0.5 },
  Electric: { Water: 2, Electric: 0.5, Grass: 0.5, Ground: 0, Flying: 2, Dragon: 0.5 },
  Grass: {
    Fire: 0.5, Water: 2, Grass: 0.5, Poison: 0.5, Ground: 2, Flying: 0.5, Bug: 0.5,
    Rock: 2, Dragon: 0.5, Steel: 0.5,
  },
  Ice: { Fire: 0.5, Water: 0.5, Grass: 2, Ice: 0.5, Ground: 2, Flying: 2, Dragon: 2, Steel: 0.5 },
  Fighting: {
    Normal: 2, Ice: 2, Poison: 0.5, Flying: 0.5, Psychic: 0.5, Bug: 0.5, Rock: 2, Ghost: 0,
    Dark: 2, Steel: 2, Fairy: 0.5,
  },
  Poison: { Grass: 2, Poison: 0.5, Ground: 0.5, Rock: 0.5, Ghost: 0.5, Steel: 0, Fairy: 2 },
  Ground: { Fire: 2, Electric: 2, Grass: 0.5, Poison: 2, Flying: 0, Bug: 0.5, Rock: 2, Steel: 2 },
  Flying: { Electric: 0.5, Grass: 2, Fighting: 2, Bug: 2, Rock: 0.5, Steel: 0.5 },
  Psychic: { Fighting: 2, Poison: 2, Psychic: 0.5, Dark: 0, Steel: 0.5 },
  Bug: {
    Fire: 0.5, Grass: 2, Fighting: 0.5, Poison: 0.5, Flying: 0.5, Psychic: 2, Ghost: 0.5,
    Dark: 2, Steel: 0.5, Fairy: 0.5,
  },
  Rock: { Fire: 2, Ice: 2, Fighting: 0.5, Ground: 0.5, Flying: 2, Bug: 2, Steel: 0.5 },
  Ghost: { Normal: 0, Psychic: 2, Ghost: 2, Dark: 0.5 },
  Dragon: { Dragon: 2, Steel: 0.5, Fairy: 0 },
  Dark: { Fighting: 0.5, Psychic: 2, Ghost: 2, Dark: 0.5, Fairy: 0.5 },
  Steel: { Fire: 0.5, Water: 0.5, Electric: 0.5, Ice: 2, Rock: 2, Steel: 0.5, Fairy: 2 },
  Fairy: { Fire: 0.5, Fighting: 2, Poison: 0.5, Dragon: 2, Dark: 2, Steel: 0.5 },
};

/** Multiplicador de un ataque de tipo `atk` contra uno o dos tipos defensores. */
export function effectiveness(atk, ...defs) {
  return defs.filter(Boolean).reduce((m, d) => m * (CHART[atk][d] ?? 1), 1);
}

/** Texto del multiplicador: 4, 2, 1, ½, ¼, 0. */
export function multLabel(m) {
  if (m === 0.5) return '½';
  if (m === 0.25) return '¼';
  return String(m);
}

/** Color de texto legible (negro o blanco) sobre el color de un tipo. */
export function textOn(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lum = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 140 ? '#111' : '#fff';
}
