// Gráficas ligeras hechas con CSS y SVG (sin librerías, funcionan sin conexión)
import { useEffect, useState } from 'react';
import { imageSrc } from '../api';

// Props para que un elemento con onClick se pueda tocar (y usar con teclado)
const tap = (it) => (it.onClick ? {
  role: 'button', tabIndex: 0, onClick: it.onClick,
  onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); it.onClick(); } },
} : {});

// Número que sube desde 0 al aparecer (respeta "reducir movimiento")
export function CountUp({ value, decimals = 0, duration = 700 }) {
  const target = Number(value) || 0;
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [shown, setShown] = useState(reduce ? target : 0);
  useEffect(() => {
    if (reduce) return undefined;
    let raf;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      setShown(target * (1 - (1 - t) ** 3));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, reduce]);
  return <>{(reduce ? target : shown).toFixed(decimals)}</>;
}

// Si el valor es un número lo anima; si es texto ("—", "45%") lo deja igual
const animated = (v) => (typeof v === 'number' && Number.isFinite(v)
  ? <CountUp value={v} decimals={Number.isInteger(v) ? 0 : 1} /> : v);

// Número grande con su etiqueta
export function Tile({ label, value, sub, accent }) {
  return (
    <div className="stat-tile">
      <span className="stat-tile-label">{label}</span>
      <strong className="stat-tile-value" style={accent ? { color: accent } : undefined}>{animated(value)}</strong>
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
        <li key={i.key ?? i.label} className={`bar-row${i.onClick ? ' clickable' : ''}`} title={i.title || `${i.label}: ${i.display ?? i.value}`} {...tap(i)}>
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

// Anillo de porcentaje (0..1) con el valor al centro
export function Ring({ value, color = 'var(--red)', size = 84, thickness = 9, label, sub }) {
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const v = value === null || value === undefined ? null : Math.max(0, Math.min(1, value));
  return (
    <div className="ring" style={{ width: size }}>
      <div className="ring-svg" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img"
          aria-label={`${label || ''} ${v === null ? 'sin datos' : `${Math.round(v * 100)}%`}`}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#1e1e28" strokeWidth={thickness} />
          {v > 0 && (
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={thickness}
              strokeLinecap="round" strokeDasharray={`${v * c} ${c}`}
              transform={`rotate(-90 ${size / 2} ${size / 2})`} className="ring-arc" />
          )}
        </svg>
        <strong className="ring-value" style={{ fontSize: size * 0.21 }}>
          {v === null ? '—' : `${Math.round(v * 100)}%`}
        </strong>
      </div>
      {label && <span className="ring-label">{label}</span>}
      {sub && <span className="ring-sub">{sub}</span>}
    </div>
  );
}

// Podio de los 3 primeros: [{key, label, image, value, sub}]
// Cada escalón toma el color de su medalla (plata, oro, bronce) salvo que se pida otro color
const MEDAL_COLOR = ['#cbd5e1', '#facc15', '#d97706'];
export function Podium({ items, unit = '', empty = 'Sin datos todavía.', color }) {
  if (!items.length) return <p className="muted chart-empty">{empty}</p>;
  const order = [items[1], items[0], items[2]]; // 2º, 1º, 3º
  const medal = ['🥈', '🥇', '🥉'];
  return (
    <div className="podium">
      {order.map((it, i) => it ? (
        <div key={it.key ?? it.label} className={`podium-spot p${i}${it.onClick ? ' clickable' : ''}`} title={it.title} {...tap(it)}>
          <div className="podium-img">
            {it.image ? <img src={imageSrc(it.image)} alt={it.label} /> : <span className="podium-ball" />}
          </div>
          <strong className="podium-name">{it.label}</strong>
          {it.sub && <span className="podium-sub">{it.sub}</span>}
          <div className="podium-step" style={{ '--c': color || MEDAL_COLOR[i] }}>
            <span className="podium-medal">{medal[i]}</span>
            <strong>{it.display ?? it.value}</strong>
            {unit && <small>{unit}</small>}
          </div>
        </div>
      ) : <div key={`empty${i}`} className={`podium-spot p${i} none`} />)}
    </div>
  );
}

// Tarjetas con sprite y un número grande (cementerio, Hall…)
export function SpriteCards({ items, empty = 'Sin datos todavía.', variant = '' }) {
  if (!items.length) return <p className="muted chart-empty">{empty}</p>;
  return (
    <div className={`sprite-cards ${variant}`}>
      {items.map((it) => (
        <div key={it.key ?? it.label} className={`sprite-card${it.onClick ? ' clickable' : ''}`} title={it.title} {...tap(it)}>
          <div className="sprite-card-img">
            {it.image ? <img src={imageSrc(it.image)} alt={it.label} /> : <span className="podium-ball" />}
            {it.badge !== undefined && <span className="sprite-badge" style={it.badgeColor ? { background: it.badgeColor } : undefined}>{it.badge}</span>}
          </div>
          <strong className="sprite-card-name">{it.label}</strong>
          {it.sub && <span className="sprite-card-sub">{it.sub}</span>}
        </div>
      ))}
    </div>
  );
}

// Nube de palabras: el tamaño crece con la cantidad
export function TagCloud({ items, colors, empty = 'Sin datos todavía.' }) {
  if (!items.length) return <p className="muted chart-empty">{empty}</p>;
  const max = Math.max(...items.map((i) => i.value));
  const min = Math.min(...items.map((i) => i.value));
  return (
    <div className="tag-cloud">
      {items.map((it, i) => {
        const t = max === min ? 1 : (it.value - min) / (max - min);
        return (
          <span key={it.label} className="tag" title={it.title || `${it.label}: ${it.value}`}
            style={{ fontSize: `${14 + t * 18}px`, '--c': colors[i % colors.length] }}>
            {it.label}<small>×{it.value}</small>
          </span>
        );
      })}
    </div>
  );
}
