import { useState } from 'react';
import TypeBadge from './TypeBadge';
import GuideLink from './GuideLink';
import ZoomImage from './ZoomImage';

const GENDER = {
  M: { symbol: '♂', color: '#4aa3ff' },
  F: { symbol: '♀', color: '#ff5fa2' },
};

const STATS = [
  { key: 'kills', label: 'Kills', pts: '×1 punto', icon: '⚔️', color: '#ef4444', bulk: true },
  { key: 'assists', label: 'Asistencias', pts: '×0.5 puntos', icon: '🤝', color: '#3b82f6', bulk: true },
  { key: 'mvps', label: 'MVP', pts: '×3 puntos', icon: '⭐', color: '#eab308', bulk: false },
];

// Fila de "Ajustar": ícono y color del stat, − / + de uno en uno y atajos para varios de golpe
function StatRow({ s, p, readOnly, onStat }) {
  const off = readOnly || p.is_dead;
  return (
    <div className="adj-row" style={{ '--sc': s.color }}>
      <span className="adj-icon" aria-hidden="true">{s.icon}</span>
      <div className="adj-info">
        <b>{s.label}</b>
        <small>{s.pts}</small>
        {s.bulk && !off && (
          <span className="adj-chips">
            {[-5, 5, 10].map((n) => (
              <button key={n} type="button" className="adj-chip" disabled={n < 0 && p[s.key] === 0}
                onClick={() => onStat(p, s.key, n)}>{n > 0 ? `+${n}` : `−${-n}`}</button>
            ))}
          </span>
        )}
      </div>
      <button type="button" className="adj-btn minus" aria-label={`Restar 1 a ${s.label}`}
        disabled={off || p[s.key] === 0} onClick={() => onStat(p, s.key, -1)}>−</button>
      <strong className="adj-val">{p[s.key]}</strong>
      <button type="button" className="adj-btn plus" aria-label={`Sumar 1 a ${s.label}`}
        disabled={off} onClick={() => onStat(p, s.key, 1)}>+</button>
    </div>
  );
}

// Botones grandes de un toque (+1). El ajuste fino (restar o sumar varios) queda en "Ajustar".
const QUICK = [
  { key: 'kills', label: '+ Kill', cls: 'kill' },
  { key: 'assists', label: '+ Asist.', cls: 'assist' },
  { key: 'mvps', label: '+ MVP', cls: 'mvp' },
];

// readOnly: no es tuyo (sin botones). closed: locke terminado (Historial): solo ficha y evolución.
// highlight: resaltado al llegar desde Leyendas.
export default function ScoreCard({ p, onStat, onEdit, onDead, onEvolve, readOnly, closed, highlight }) {
  const [adjust, setAdjust] = useState(false);
  const gender = GENDER[p.gender];
  const canPlay = !readOnly && !closed && !p.is_dead;
  const glow = p.shiny ? '#f5c542' : (p.type1_color || '#2a2a38');

  return (
    <article id={`poke-${p.id}`}
      style={{ '--glow': `${glow}55`, '--tc': p.type1_color || '#3a3a48' }}
      className={`card score-card typed ${p.shiny ? 'shiny' : ''} ${p.is_dead ? 'dead' : ''} ${highlight ? 'highlight' : ''}`}>
      <div className="score-head">
        <div className="score-sprite">
          {p.image_url && <ZoomImage src={p.image_url} alt={p.species} caption={`${p.nickname} (${p.species})`} loading="lazy" />}
          {p.is_dead && <span className="dead-skull" title="Murió" aria-label="Murió">💀</span>}
          {p.shiny && !p.is_dead && <span className="slot-star" aria-label="Shiny">✦</span>}
        </div>
        <div className="score-info">
          <h3>
            {p.nickname}{' '}
            {gender && <span style={{ color: gender.color }}>{gender.symbol}</span>}
            {p.shiny && <span className="shiny-mini" title="Shiny"> ✦</span>}
            {p.is_dead && <span title="Murió"> 💀</span>}
          </h3>
          <p className="muted">{p.species} <GuideLink species={p.species} /></p>
          {p.is_dead && p.death_cause && <p className="death-cause" title="Motivo de muerte">⚔️ {p.death_cause}</p>}
          <div className="badges">
            {p.type1 && <TypeBadge name={p.type1} color={p.type1_color} solid />}
            {p.type2 && <TypeBadge name={p.type2} color={p.type2_color} solid />}
          </div>
        </div>
        <div className="score-points" title="Puntuación total">
          <strong>{Number(p.score)}</strong>
          <small>pts</small>
        </div>
      </div>
      {p._pending && <p className="pending-tag">⏳ Sin subir: se guarda al volver el internet</p>}

      {canPlay && (
        <div className="quick-stats">
          {QUICK.map((q) => (
            <button key={q.key} type="button" className={`quick-btn ${q.cls}`} onClick={() => onStat(p, q.key, 1)}>
              {q.label}
            </button>
          ))}
        </div>
      )}

      <p className="score-line">
        <span><b>{p.kills}</b> kills</span>
        <span><b>{p.assists}</b> asist.</span>
        <span><b>{p.mvps}</b> MVP</span>
      </p>


      {canPlay && adjust && (
        <div className="score-stats">
          {STATS.map((s) => (
            <StatRow key={s.key} s={s} p={p} readOnly={false} onStat={onStat} />
          ))}
        </div>
      )}

      {!readOnly && (
        <div className="score-actions">
          {canPlay && (
            <button className={`act-btn adjust ${adjust ? 'on' : ''}`} aria-expanded={adjust} onClick={() => setAdjust(!adjust)}>
              🎚️ Ajustar
            </button>
          )}
          <button className="act-btn edit" onClick={() => onEdit(p)}>✏️ Editar ficha</button>
          <button className="act-btn evolve" onClick={() => onEvolve(p)}>🧬 Evolución</button>
          {closed ? null : p.is_dead ? (
            <button className="act-btn revive" onClick={() => onDead(p, false)}>💚 Revivir</button>
          ) : (
            <button className="act-btn dead" onClick={() => onDead(p, true)}>💀 Murió</button>
          )}
        </div>
      )}
    </article>
  );
}
