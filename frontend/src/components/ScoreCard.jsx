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

// readOnly: no es tuyo (sin botones). closed: locke terminado (Historial): solo ficha y evolución.
// highlight: resaltado al llegar desde Leyendas.
export default function ScoreCard({ p, onStat, onEdit, onDead, onEvolve, readOnly, closed, highlight }) {
  const gender = GENDER[p.gender];

  return (
    <article id={`poke-${p.id}`}
      className={`card score-card ${p.is_dead ? 'dead' : ''} ${highlight ? 'highlight' : ''}`}>
      <div className="card-image score-image">
        {p.image_url && <ZoomImage src={p.image_url} alt={p.species} caption={`${p.nickname} (${p.species})`} loading="lazy" />}
      </div>

      <div className="card-body">
        <h3>
          {p.nickname}{' '}
          {gender && <span style={{ color: gender.color }}>{gender.symbol}</span>}
          {p.shiny && <span title="Shiny"> ✨</span>}
        </h3>
        <p className="muted">{p.species} <GuideLink species={p.species} /></p>
        {p._pending && <p className="pending-tag">⏳ Sin subir: se guarda al volver el internet</p>}

        <div className="badges">
          {p.type1 && <TypeBadge name={p.type1} color={p.type1_color} />}
          {p.type2 && <TypeBadge name={p.type2} color={p.type2_color} />}
        </div>

        <div className="score-stats">
          {STATS.map((s) => (
            <StatRow key={s.key} s={s} p={p} readOnly={readOnly || closed} onStat={onStat} />
          ))}
        </div>

        <div className="score-total">
          <span className="muted">PUNTUACIÓN TOTAL</span>
          <strong>{Number(p.score)}</strong>
        </div>

        {!readOnly && (
          <div className="score-actions">
            <button className="btn-ghost" onClick={() => onEdit(p)}>Editar ficha</button>
            <button className="btn-ghost" onClick={() => onEvolve(p)}>Evolución</button>
            {closed ? null : p.is_dead ? (
              <button className="btn-revive" onClick={() => onDead(p, false)}>Revivir</button>
            ) : (
              <button className="btn-danger" onClick={() => onDead(p, true)}>Murió</button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}