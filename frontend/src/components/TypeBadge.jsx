// Texto oscuro sobre colores claros (Eléctrico, Tierra…) y blanco sobre los oscuros
const ink = (hex) => {
  const h = (hex || '').replace('#', '');
  if (h.length < 6) return '#fff';
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#15151c' : '#fff';
};

export default function TypeBadge({ name, color, solid = false }) {
  const style = solid
    ? { color: ink(color), borderColor: color, background: color }
    : { color, borderColor: color, background: `${color}22` };
  return (
    <span className={`type-badge ${solid ? 'solid' : ''}`} style={style}>
      {name}
    </span>
  );
}
