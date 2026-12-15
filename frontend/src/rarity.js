// Rangos de las leyendas según sus puntos, de 50 en 50 (Ultra leyenda desde 301)
export const TIERS = [
  { min: 0, name: 'Común', icon: '⚪' },
  { min: 51, name: 'Poco común', icon: '🍀' },
  { min: 101, name: 'Raro', icon: '💠' },
  { min: 151, name: 'Épico', icon: '🔮' },
  { min: 201, name: 'Especial', icon: '🌸' },
  { min: 251, name: 'Leyenda', icon: '👑' },
  { min: 301, name: 'Ultra leyenda', icon: '💎' },
];

// Rango de unos puntos: { ...rango, index, next (rango siguiente o null), pct (avance hacia el siguiente) }
export function tierOf(points) {
  const p = Math.max(0, Number(points) || 0);
  let index = 0;
  TIERS.forEach((t, i) => { if (p >= t.min) index = i; });
  const t = TIERS[index];
  const next = TIERS[index + 1] || null;
  const pct = next ? Math.min(100, Math.round(((p - t.min) / (next.min - t.min)) * 100)) : 100;
  return { ...t, index, next, pct, toNext: next ? next.min - p : 0 };
}

// Texto del rango de puntos de cada nivel: "0–50", "51–100"… "301+"
export const tierRange = (i) => (TIERS[i + 1] ? `${TIERS[i].min}–${TIERS[i + 1].min - 1}` : `${TIERS[i].min}+`);
