// Cupo de bitácoras en curso como mini Pokébolas: llenas las usadas
export default function BallMeter({ used, max, name, color }) {
  return (
    <div className="ball-meter" aria-label={`${name}: ${used} de ${max} bitácoras en curso`}>
      <span className="owner-avatar" style={{ background: color }}>{name[0]?.toUpperCase()}</span>
      <span className="ball-row" aria-hidden="true">
        {Array.from({ length: max }, (_, i) => (
          <span key={i} className={`meter-ball ${i < used ? 'on' : ''}`} />
        ))}
      </span>
      <span className="muted">{used} de {max}</span>
    </div>
  );
}
