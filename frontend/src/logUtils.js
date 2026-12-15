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

// Color fijo para cada tipo de locke (por su nombre) y texto sin acentos para buscar
const LOCKE_COLORS = ['#3b82f6', '#a855f7', '#f97316', '#14b8a6', '#ec4899', '#eab308', '#22c55e', '#ef4444'];
export const lockeTypeColor = (name = '') =>
  LOCKE_COLORS[[...name].reduce((h, c) => h + c.charCodeAt(0), 0) % LOCKE_COLORS.length];
export const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
