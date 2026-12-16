import { useState } from 'react';
import TypeBadge from './TypeBadge';
import GuideLink from './GuideLink';
import ZoomImage from './ZoomImage';

const GENDER = {
  M: { symbol: '♂', color: '#4aa3ff' },
  F: { symbol: '♀', color: '#ff5fa2' },
};

const STATS = [
  { key: 'kills', label: 'Kills', pts: '×1', bulk: true },
  { key: 'assists', label: 'Asist', pts: '×0.5', bulk: true },
  { key: 'mvps', label: 'MVP', pts: '×3', bulk: false },
];

function StatRow({ s, p, readOnly, onStat }) {
  const [qty, setQty] = useState(1);
  const n = Math.max(1, parseInt(qty, 10) || 1);

  const apply = (sign) => {
    onStat(p, s.key, sign * n);
    setQty(1);
  };

  return (
    <div className="score-row">
      <span className="muted">{s.label} <small>{s.pts}</small></span>
      <div className="counter-box">
        {s.bulk && !readOnly && (
          <input
            type="number"
            min="1"
            className="qty-input"
            title="Cantidad a sumar o restar"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            onFocus={(e) => e.target.select()}
          />
        )}
        <button
          className="counter-btn"
          disabled={readOnly || p.is_dead || p[s.key] === 0}
          onClick={() => apply(-1)}
        >−</button>
        <strong>{p[s.key]}</strong>
        <button
          className="counter-btn plus"
          disabled={readOnly || p.is_dead}
          onClick={() => apply(1)}
        >+</button>
      </div>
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
