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
