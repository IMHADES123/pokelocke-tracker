// Gráficas ligeras hechas con CSS y SVG (sin librerías, funcionan sin conexión)
import { imageSrc } from '../api';

// Número grande con su etiqueta
export function Tile({ label, value, sub, accent }) {
  return (
    <div className="stat-tile">
      <span className="stat-tile-label">{label}</span>
      <strong className="stat-tile-value" style={accent ? { color: accent } : undefined}>{value}</strong>
      {sub && <span className="stat-tile-sub">{sub}</span>}
    </div>
  );
}

// Barra horizontal partida en segmentos (ganados / perdidos / en curso…)
export function StackedBar({ segments, total, height = 14 }) {
  const sum = total ?? segments.reduce((a, s) => a + s.value, 0);
  return (
    <div className="stacked-bar" style={{ height }} role="img"
      aria-label={segments.map((s) => `${s.label}: ${s.value}`).join(', ')}>
      {sum > 0 && segments.filter((s) => s.value > 0).map((s) => (
        <span
          key={s.label}
          className="stacked-seg"
          style={{ width: `${(s.value / sum) * 100}%`, background: s.color }}
          title={`${s.label}: ${s.value}`}
        />
      ))}
    </div>
  );
}

// Leyenda de colores
export function Legend({ items }) {
  return (
    <div className="chart-legend">
      {items.map((i) => (
        <span key={i.label} className="chart-legend-item">
          <span className="chart-swatch" style={{ background: i.color }} />{i.label}
        </span>
      ))}
    </div>
  );
}

// Lista de barras horizontales con etiqueta, imagen opcional y valor
export function BarList({ items, max, empty = 'Sin datos todavía.' }) {
  if (!items.length) return <p className="muted chart-empty">{empty}</p>;
  const top = max ?? Math.max(...items.map((i) => i.value), 1);
  return (
    <ol className="bar-list">
      {items.map((i) => (
        <li key={i.key ?? i.label} className="bar-row" title={i.title || `${i.label}: ${i.display ?? i.value}`}>
          {i.image !== undefined && (
            <span className="bar-img">{i.image && <img src={imageSrc(i.image)} alt="" />}</span>
          )}
          <div className="bar-main">
            <div className="bar-text">
              <span className="bar-label">{i.label}{i.sub && <small className="muted"> {i.sub}</small>}</span>
              <strong className="bar-value">{i.display ?? i.value}</strong>
            </div>
            <div className="bar-track">
              <span className="bar-fill"
                style={{ width: `${Math.max((i.value / top) * 100, i.value > 0 ? 2 : 0)}%`, background: i.color || 'var(--red)' }} />
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

// Dona: slices [{label, value, color}]
export function Donut({ slices, size = 160, thickness = 22, center, sub }) {
  const total = slices.reduce((a, s) => a + s.value, 0);
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const gap = slices.length > 1 ? 2 : 0; // separación entre porciones
  let offset = 0;
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img"
        aria-label={slices.map((s) => `${s.label}: ${s.value}`).join(', ')}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#1e1e28" strokeWidth={thickness} />
        {total > 0 && slices.map((s) => {
          const len = (s.value / total) * c;
          const el = (
            <circle key={s.label} cx={size / 2} cy={size / 2} r={r} fill="none"
              stroke={s.color} strokeWidth={thickness}
              strokeDasharray={`${Math.max(len - gap, 0.5)} ${c}`}
              strokeDashoffset={-offset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}>
              <title>{`${s.label}: ${s.value} (${Math.round((s.value / total) * 100)}%)`}</title>
            </circle>
          );
          offset += len;
          return el;
        })}
      </svg>
      <div className="donut-center">
        <strong>{center ?? total}</strong>
        {sub && <span>{sub}</span>}
      </div>
    </div>
  );
}
