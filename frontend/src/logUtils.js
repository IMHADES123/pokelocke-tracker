// Utilidades de bitácoras (Bitácoras e Historial)
export const byScore = (a, b) => b.score - a.score || a.id - b.id;

// Equipo para la tarjeta: vivos por puntaje y luego los muertos (en gris)
export const teamOf = (pokemon = []) => [
  ...pokemon.filter((p) => !p.is_dead).sort(byScore),
  ...pokemon.filter((p) => p.is_dead),
];

// El vivo con más puntaje (o el mejor aunque haya muerto, si se pide)
export const mvpOf = (pokemon = [], { anyone = false } = {}) =>
  pokemon.filter((p) => (anyone || !p.is_dead) && p.score > 0).sort(byScore)[0] || null;

// Color fijo de cada tipo de locke (el mismo en toda la app); los tipos nuevos toman uno por su nombre
export const LOCKE_TYPE_COLORS = {
  nuzlocke: '#22c55e', // verde
  hardlocke: '#ef4444', // rojo
  randomlocke: '#a855f7', // morado
  ruletalocke: '#ec4899', // rosa
  megalocke: '#3b82f6', // azul
  duallocke: '#14b8a6', // verde agua
  soullocke: '#f97316', // naranja
  wedlocke: '#f472b6',
  monolocke: '#eab308',
};
const LOCKE_COLORS = ['#f97316', '#06b6d4', '#84cc16', '#eab308', '#8b5cf6', '#f43f5e', '#0ea5e9', '#d946ef'];
export const lockeTypeColor = (name = '') => {
  const key = norm(name).replace(/[^a-z]/g, '');
  return LOCKE_TYPE_COLORS[key]
    || Object.entries(LOCKE_TYPE_COLORS).find(([k]) => key.includes(k))?.[1]
    || LOCKE_COLORS[[...key].reduce((h, c) => h + c.charCodeAt(0), 0) % LOCKE_COLORS.length];
};
export const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
