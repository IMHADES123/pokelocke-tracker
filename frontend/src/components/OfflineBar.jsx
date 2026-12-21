import { useEffect, useState } from 'react';
import { getStatus, onStatus, syncNow, retryOp, discardOp } from '../offline';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// Aviso de conexión y de cambios pendientes de subir
export default function OfflineBar() {
  const [st, setSt] = useState(getStatus);
  const [open, setOpen] = useState(false);

  useEffect(() => onStatus(() => setSt(getStatus())), []);

  const { online, syncing, pending, failed } = st;
  if (online && !syncing && !pending && !failed.length) return null;

  const fix = (op) => {
    const species = window.prompt('Especie correcta (en inglés, como en PokéAPI):', op.data?.species || '');
    if (species?.trim()) retryOp(op.qid, { species: species.trim(), _fill: true });
  };
  const discard = (op) => {
    const extra = ['add', 'locke-create', 'log-create', 'champ-add'].includes(op.kind)
      ? ' (y lo que le hayas registrado después)' : '';
    if (window.confirm(`¿Descartar "${op.desc}"${extra}? No se va a guardar.`)) discardOp(op.qid);
  };

  return (
    <div className={`offline-bar ${online ? '' : 'is-offline'}`} role="status">
      <div className="offline-row">
        <span>
          {!online && '📴 Sin conexión: ves lo último guardado y lo que registres se sube solo al volver el internet.'}
          {online && syncing && '🔄 Subiendo lo que registraste sin conexión...'}
          {online && !syncing && pending > 0 && (failed.length
            ? `⏳ ${plural(pending, 'cambio espera', 'cambios esperan')} a que corrijas o descartes el que falló.`
            : `⏳ ${plural(pending, 'cambio pendiente', 'cambios pendientes')} de subir.`)}
          {!online && pending > 0 && ` (${plural(pending, 'cambio pendiente', 'cambios pendientes')})`}
        </span>
        <span className="offline-actions">
          {online && pending > 0 && !syncing && !failed.length && (
            <button className="btn-ghost" onClick={syncNow}>Reintentar ahora</button>
          )}
          {failed.length > 0 && (
            <button className="btn-danger" onClick={() => setOpen((v) => !v)}>
              ⚠ {plural(failed.length, 'cambio no se pudo', 'cambios no se pudieron')} guardar {open ? '▲' : '▼'}
            </button>
          )}
        </span>
      </div>

      {open && failed.length > 0 && (
        <ul className="offline-failed">
          {failed.map((op) => (
            <li key={op.qid}>
              <div>
                <strong>{op.desc}</strong>
                <p className="muted">{op.error}</p>
              </div>
              <div className="offline-actions">
                {['add', 'update', 'evolve', 'champ-add', 'champ-update'].includes(op.kind) && (
                  <button className="btn-ghost" onClick={() => fix(op)}>Corregir especie</button>
                )}
                <button className="btn-ghost" onClick={() => retryOp(op.qid)}>Reintentar</button>
                <button className="btn-danger" onClick={() => discard(op)}>Descartar</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
