import { useState } from 'react';
import TypeBadge from './TypeBadge';
import GuideLink from './GuideLink';
import ZoomImage from './ZoomImage';

const GENDER = {
  M: { symbol: '♂', color: '#6ab4ff' },
  F: { symbol: '♀', color: '#ff7ab6' },
};
// Medallas del podio: 1 oro, 2 plata, 3 bronce
const MEDAL = { 1: 'gold', 2: 'silver', 3: 'bronze' };

export default function ChampionCard({ champion: c, delay = 0 }) {
  const [abilityOpen, setAbilityOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const gender = GENDER[c.gender];
  const glow = c.shiny ? '#f5c542' : (c.type1_color || '#2a2a38');

  return (
    <article className="card champ-card" style={{ animationDelay: `${delay}s`, '--glow': `${glow}55` }}>
      <div className="card-image">
        {c.position && (
          <span className={`medal ${MEDAL[c.position] || ''}`} title="Posición en el Hall de la Fama">
            #{c.position}
          </span>
        )}
        {c.shiny && <span className="shiny-tag" title="Shiny">✦ Shiny</span>}
        {c.image_url && <ZoomImage src={c.image_url} alt={c.species} caption={`${c.nickname} (${c.species})`} loading="lazy" />}
      </div>

      <div className="card-body">
        <div className="champ-title">
          <h3>
            {c.nickname}{' '}
            {gender && <span style={{ color: gender.color }}>{gender.symbol}</span>}
          </h3>
          <span className="muted champ-species">{c.species} <GuideLink species={c.species} ability={c.ability} /></span>
        </div>

        <div className="badges">
          <TypeBadge name={c.type1} color={c.type1_color} solid />
          {c.type2 && <TypeBadge name={c.type2} color={c.type2_color} solid />}
        </div>

        <div className="champ-facts">
          <div>
            <small>Habilidad</small>
            <strong>{c.ability || '—'}</strong>
          </div>
          <div>
            <small>Naturaleza</small>
            <strong>
              {c.nature || '—'}
              {c.increased_stat && <span className="stat up"> ▲ {c.increased_stat}</span>}
              {c.decreased_stat && <span className="stat down"> ▼ {c.decreased_stat}</span>}
            </strong>
          </div>
        </div>

        <button className="accordion" aria-expanded={abilityOpen} onClick={() => setAbilityOpen(!abilityOpen)}>
          Descripción de la habilidad <span>{abilityOpen ? '▲' : '▼'}</span>
        </button>
        {abilityOpen && (
          <p className="accordion-text">
            {c.ability_description || 'Sin descripción todavía.'}
          </p>
        )}

        <button className="accordion" aria-expanded={summaryOpen} onClick={() => setSummaryOpen(!summaryOpen)}>
          Resumen del campeón <span>{summaryOpen ? '▲' : '▼'}</span>
        </button>
        {summaryOpen && (
          <p className="accordion-text">{c.summary || 'Sin resumen todavía.'}</p>
        )}
      </div>
    </article>
  );
}
