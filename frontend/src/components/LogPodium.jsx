import { byScore } from '../logUtils';

// Podio con los 3 vivos de más puntaje: plegado por defecto para que el equipo quede arriba
export default function Podium({ pokemon, title = 'Top 3 del locke', anyone = false }) {
  const top = pokemon.filter((p) => (anyone || !p.is_dead) && p.score > 0).sort(byScore).slice(0, 3);
  if (top.length === 0) return null;
  const places = ['first', 'second', 'third'];
  return (
    <details className="lp">
      <summary>
        <span className="lp-mini" aria-hidden="true">
          {top.map((p) => p.image_url && <img key={p.id} src={p.image_url} alt="" />)}
        </span>
        <span className="lp-title">{title}</span>
        <span className="muted lp-leader">1º {top[0].nickname} · {Number(top[0].score)} pts</span>
      </summary>
      <div className="lp-row">
        {top.map((p, i) => (
          <div key={p.id} className={`lp-place ${places[i]}`}>
            {p.image_url && <img src={p.image_url} alt={p.species} loading="lazy" />}
            <strong>{p.nickname}</strong>
            <span className="muted">{Number(p.score)} pts</span>
            <div className="lp-step">{i + 1}</div>
          </div>
        ))}
      </div>
    </details>
  );
}
