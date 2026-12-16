import { useEffect, useState } from 'react';
import * as api from '../api';
import Modal from './Modal';
import { useConfirm } from './ConfirmDialog';
import { isMine } from '../session';

const LAST = 5; // combates en la racha "Últimos"

// Tabla tipo liga: 1) más combates ganados, 2) más victorias 2-0, 3) más Pokémon vivos en las peleas que ganó
function standings(trainers, battles) {
  const rows = trainers.map((name) => ({
    name, pj: 0, g: 0, p: 0, w20: 0, w21: 0, rf: 0, rc: 0, vivos: 0, form: [],
  }));
  const find = (t) => rows.find((r) => r.name.toLowerCase() === (t || '').toLowerCase());
  for (const b of battles) {
    const w = find(b.winner);
    const l = rows.find((r) => r !== w);
    if (!w || !l) continue;
    w.pj++; l.pj++;
    w.g++; l.p++;
    if (b.loser_rounds === 0) w.w20++; else w.w21++;
    w.rf += 2; w.rc += b.loser_rounds;
    l.rf += b.loser_rounds; l.rc += 2;
    // Vivos: los que le quedaron a cada uno en las peleas que ganó (combates viejos: un solo número del ganador)
    if (b.rounds?.length) {
      for (const r of b.rounds) {
        const t = find(r.winner);
        if (t) t.vivos += r.survivors;
      }
    } else {
      w.vivos += b.survivors || 0;
    }
    w.form.push('G'); l.form.push('P');
  }
  rows.forEach((r) => { r.form = r.form.slice(-LAST); });
  return [...rows].sort((a, b) => b.g - a.g || b.w20 - a.w20 || b.vivos - a.vivos);
}

const fmtDate = (d) =>
  new Date(d).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });

// Una pelea: quién la ganó y cuántos Pokémon le quedaron vivos
function RoundPicker({ n, trainers, value, onChange }) {
  const pick = (active) => `battle-choice ${active ? 'active' : ''}`;
  return (
    <div className="battle-round">
      <h4>Pelea {n}</h4>
      <div className="battle-field">
        <span>¿Quién ganó?</span>
        <div className="battle-choices">
          {trainers.map((t) => (
            <button type="button" key={t} className={pick(value.winner === t)}
              onClick={() => onChange({ ...value, winner: t })}>
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="battle-field">
        <span>Pokémon vivos{value.winner ? ` de ${value.winner}` : ' del ganador'} al terminar</span>
        <div className="battle-choices">
          {[1, 2, 3, 4, 5, 6].map((k) => (
            <button type="button" key={k} className={pick(value.survivors === k)}
              onClick={() => onChange({ ...value, survivors: k })}>
              {k}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

const EMPTY = { winner: '', survivors: 0 };

function BattleForm({ trainers, initial, onSave, onCancel, onDelete }) {
  const start = initial?.rounds?.length
    ? initial.rounds.map((r) => ({ winner: trainers.find((t) => t.toLowerCase() === r.winner.toLowerCase()) || r.winner, survivors: r.survivors }))
    : [];
  const [rounds, setRounds] = useState([0, 1, 2].map((i) => start[i] || EMPTY));
  const [note, setNote] = useState(initial?.note || '');

  const set = (i) => (v) => setRounds((rs) => rs.map((r, j) => (j === i ? v : r)));
  const done = (r) => r.winner && r.survivors >= 1;
  const [r1, r2, r3] = rounds;
  // La tercera pelea (desempate) aparece en cuanto las dos primeras quedan 1-1 por ganador
  const needThird = !!r1.winner && !!r2.winner && r1.winner !== r2.winner;
  const used = needThird ? rounds : rounds.slice(0, 2);
  const ready = used.every(done);
  const winner = ready ? (needThird ? r3.winner : r1.winner) : null;
  const loser = winner && trainers.find((t) => t !== winner);

  const submit = (e) => {
    e.preventDefault();
    if (ready) onSave({ rounds: used, note });
  };

  return (
    <form className="form" onSubmit={submit}>
      <RoundPicker n={1} trainers={trainers} value={r1} onChange={set(0)} />
      <RoundPicker n={2} trainers={trainers} value={r2} onChange={set(1)} />
      {needThird && <RoundPicker n={3} trainers={trainers} value={r3} onChange={set(2)} />}
      <p className="battle-result">
        {winner
          ? <>Resultado: <strong>{winner} {needThird ? '2-1' : '2-0'}</strong> {loser}</>
          : needThird ? 'Van 1-1: registra la pelea 3.' : 'Marca las peleas para ver el resultado.'}
      </p>
      <label>
        Nota (opcional)
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200}
          placeholder="Ej. antes del 5º gimnasio" />
      </label>
      <div className="form-actions">
        {onDelete && (
          <button type="button" className="btn-danger" style={{ marginRight: 'auto' }} onClick={onDelete}>
            Eliminar
          </button>
        )}
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancelar</button>
        <button className="btn-primary" disabled={!ready}>Guardar</button>
      </div>
    </form>
  );
}

// Combates al mejor de 3 de un Duallocke: marcador, tabla tipo liga y lista de combates
export default function DuelBattles({ lockeId }) {
  const [data, setData] = useState(null);
  const [modal, setModal] = useState(null); // { data: null | combate }
  const [confirmUi, ask] = useConfirm();
  const [error, setError] = useState('');

  const load = () =>
    api.getBattles(lockeId).then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message));

  useEffect(() => { load(); }, [lockeId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return error ? <p className="error" style={{ padding: 0 }}>⚠ {error}</p> : null;

  const { trainers, battles, status } = data;
  const [t1, t2] = trainers;
  const canEdit = status === 'en_curso' && isMine(t1, t2);
  const table = standings(trainers, battles);
  const wins = (t) => table.find((r) => r.name === t)?.g || 0;
  const leader = wins(t1) === wins(t2) ? null : table[0].name;

  const save = async (form) => {
    try {
      if (modal.data) await api.updateBattle(lockeId, modal.data.id, form);
      else await api.addBattle(lockeId, form);
      setModal(null);
      load();
    } catch (e) { setError(e.message); window.alert(e.message); }
  };

  const remove = async () => {
    const b = modal.data;
    const lose = trainers.find((t) => t.toLowerCase() !== b.winner.toLowerCase());
    const ok = await ask({
      title: '¿Eliminar este combate?',
      subtitle: `Ganó ${b.winner} 2-${b.loser_rounds}${lose ? ` contra ${lose}` : ''}`,
      note: <><b>Cambia el marcador:</b> la tabla y la racha se recalculan sin este combate.</>,
      noteTone: 'warn',
      confirmLabel: 'Eliminar',
    });
    if (!ok) return;
    try {
      await api.deleteBattle(lockeId, modal.data.id);
      setModal(null);
      load();
    } catch (e) { setError(e.message); }
  };

  // Marcador de cada combate visto como "t1 X - Y t2"
  const roundsOf = (b, t) => (b.winner.toLowerCase() === t.toLowerCase() ? 2 : b.loser_rounds);

  return (
    <section className="battles">
      <div className="admin-panel-head">
        <h4 className="battles-title">⚔ Combates al mejor de 3</h4>
        {canEdit && (
          <button className="btn-primary" onClick={() => setModal({ data: null })}>+ Registrar combate</button>
        )}
      </div>
      {error && <p className="error" style={{ padding: 0 }}>⚠ {error}</p>}

      <div className="battle-board">
        <div className="battle-side">
          <strong>{t1}</strong>
          {leader === t1 && <small className="lead">Va ganando</small>}
        </div>
        <div className="battle-big">
          <span className={leader === t1 ? 'gold' : ''}>{wins(t1)}</span>
          <span className="muted"> – </span>
          <span className={leader === t2 ? 'gold' : ''}>{wins(t2)}</span>
        </div>
        <div className="battle-side">
          <strong>{t2}</strong>
          {leader === t2 && <small className="lead">Va ganando</small>}
        </div>
      </div>

      {battles.length === 0 ? (
        <p className="muted">Todavía no hay combates registrados.</p>
      ) : (
        <>
          <div className="battle-table-box">
            <table className="battle-table">
              <thead>
                <tr>
                  <th className="left pos-col">#</th>
                  <th className="left">Entrenador</th>
                  <th title="Combates jugados">PJ</th>
                  <th title="Ganados">G</th>
                  <th title="Perdidos">P</th>
                  <th title="Ganados 2-0">2-0</th>
                  <th title="Ganados 2-1">2-1</th>
                  <th className="opt" title="Rondas a favor y en contra">Rondas</th>
                  <th title="Pokémon vivos sumando las peleas que ganó">Vivos</th>
                  <th className="opt">Últimos</th>
                </tr>
              </thead>
              <tbody>
                {table.map((r, i) => (
                  <tr key={r.name}>
                    <td className={`left pos-col pos ${i === 0 && leader ? 'gold' : ''}`}>{i + 1}</td>
                    <td className="left"><strong>{r.name}</strong></td>
                    <td>{r.pj}</td>
                    <td className="gold strong">{r.g}</td>
                    <td>{r.p}</td>
                    <td>{r.w20}</td>
                    <td>{r.w21}</td>
                    <td className="muted opt">{r.rf} - {r.rc}</td>
                    <td>{r.vivos}</td>
                    <td className="opt">
                      <div className="battle-form">
                        {r.form.map((f, j) => <span key={j} className={f === 'G' ? 'w' : 'l'}>{f}</span>)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="battle-help">
            Orden: 1) más combates ganados · 2) más victorias 2-0 · 3) más Pokémon vivos sumando las peleas que ganó.
            G = ganó, P = perdió.
          </p>

          <div className="battle-list">
            {[...battles].reverse().map((b) => {
              const n = battles.indexOf(b) + 1;
              const won1 = b.winner.toLowerCase() === t1.toLowerCase();
              return (
                <div key={b.id} className="battle-item">
                  <span className="muted battle-n">Combate {n}</span>
                  <div className="battle-score">
                    <span className={won1 ? 'win' : 'muted'}>{t1}</span>
                    <strong>{roundsOf(b, t1)} - {roundsOf(b, t2)}</strong>
                    <span className={won1 ? 'muted' : 'win'}>{t2}</span>
                  </div>
                  <span className="battle-alive">
                    {b.rounds?.length
                      ? b.rounds.map((r) => `P${r.round_no}: ${r.winner} (${r.survivors} vivo${r.survivors === 1 ? '' : 's'})`).join(' · ')
                      : `${b.survivors} vivo${b.survivors === 1 ? '' : 's'} de ${b.winner}`}
                  </span>
                  <span className="muted battle-date">
                    {fmtDate(b.created_at)}{b.note ? ` · ${b.note}` : ''}
                  </span>
                  {canEdit && (
                    <button className="btn-ghost" onClick={() => setModal({ data: b })}>Editar</button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {modal && (
        <Modal title={modal.data ? 'Editar combate' : 'Registrar combate'} onClose={() => setModal(null)}>
          <BattleForm
            trainers={trainers}
            initial={modal.data}
            onSave={save}
            onCancel={() => setModal(null)}
            onDelete={modal.data ? remove : null}
          />
        </Modal>
      )}
      {confirmUi}
    </section>
  );
}
