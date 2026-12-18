// Cómo le fue al otro entrenador en el reto de hoy (sin revelar la respuesta antes de que juegues).
import TrainerAvatar from './TrainerAvatar';
import { shownName } from './OwnerFilter';

// rival: { t: perfil del otro, r: su partida de hoy o null }
export function RivalDaily({ rival, showDetail, grid }) {
  if (!rival?.t) return null;
  const { t, r } = rival;
  const name = shownName(t);
  return (
    <div className="mj-rival" style={{ '--tc': t.color || '#3a3a48' }}>
      <TrainerAvatar name={t.name} className="mj-rival-av" />
      <div className="mj-rival-info">
        {!r && <span><strong>{name}</strong> aún no juega el de hoy.</span>}
        {r && (
          <span>
            <strong>{name}</strong> {r.won ? `lo adivinó en ${r.attempts} ${r.attempts === 1 ? 'intento' : 'intentos'}` : 'no lo adivinó'}
            {r.won ? ' ✅' : ' ❌'}
          </span>
        )}
        {r && !showDetail && <small className="muted">Termina el tuyo para ver sus intentos.</small>}
        {r && showDetail && grid && (
          <div className="mj-rival-grid" aria-label="Intentos del otro entrenador">
            {grid(r).map((line, i) => <span key={i}>{line}</span>)}
          </div>
        )}
      </div>
    </div>
  );
}
