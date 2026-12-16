// Fila de círculos con los sprites de un equipo.
// fill: completa hasta 6 con lugares vacíos (Hall de la Fama). max: cuántos se ven; el resto sale como "+N".
export default function TeamStrip({ items, label, fill = false, max = 6 }) {
  const shown = items.slice(0, max);
  const extra = items.length - shown.length;
  const empties = fill ? Math.max(0, max - shown.length) : 0;
  return (
    <div className="team-strip" aria-label={label}>
      {shown.map((c) => (
        <span
          key={c.id}
          className={`team-slot typed ${c.is_dead ? 'dead' : ''} ${c.shiny && !c.is_dead ? 'shiny' : ''}`}
          style={{ '--tc': c.type1_color || '#55556a' }}
          title={`${c.nickname} (${c.species})${c.shiny ? ' · shiny' : ''}${c.is_dead ? ' · murió' : ''}`}
        >
          {c.image_url && <img src={c.image_url} alt={c.species} loading="lazy" />}
          {c.shiny && !c.is_dead && <span className="slot-star" aria-label="Shiny">✦</span>}
          {c.is_dead && <span className="slot-skull" aria-hidden="true">💀</span>}
        </span>
      ))}
      {Array.from({ length: empties }, (_, i) => (
        <span key={`e${i}`} className="team-slot slot-empty" aria-hidden="true"><span className="mini-ball" /></span>
      ))}
      {extra > 0 && <span className="team-more">+{extra}</span>}
    </div>
  );
}
