import { useEffect, useState } from 'react';
import useOnSync from '../useOnSync';
import * as api from '../api';
import Modal from './Modal';
import { useConfirm } from './ConfirmDialog';
import { isMine } from '../session';
import { useTrainers, shownName } from './OwnerFilter';
import TrainerAvatar from './TrainerAvatar';
import { characterUrl } from '../trainerSprites';
import './DuelBattles.css';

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

const low = (t) => (t || '').toLowerCase();
const FALLBACK = { hades: '#38bdf8', kore: '#f472b6' };
// Color de cada entrenador (el de su perfil)
const useColorOf = () => {
  const list = useTrainers();
  return (n) => list.find((t) => low(t.name) === low(n))?.color || FALLBACK[low(n)] || '#94a3b8';
};
// Burbuja del entrenador (su foto si tiene) con su color
const Avatar = ({ name, color, size = 26 }) => (
  <TrainerAvatar
    name={name}
    className="db-av"
    color={color}
    style={{ '--c': color, width: size, height: size, fontSize: Math.round(size * 0.45) }}
  />
);

// Una pelea: quién la ganó (botones con el color de cada entrenador) y cuántos le quedaron vivos (Pokébolas)
function RoundPicker({ n, trainers, value, onChange, colorOf }) {
  const c = value.winner ? colorOf(value.winner) : '#64748b';
  return (
    <div className="db-round" style={{ '--c': c }}>
      <div className="db-round-head">
        <span className="db-pill">Pelea {n}</span>
        {value.winner && value.survivors > 0 && (
          <small className="muted">Ganó {value.winner} con {value.survivors} vivo{value.survivors === 1 ? '' : 's'}</small>
        )}
      </div>
      <span className="db-label">¿Quién ganó?</span>
      <div className="db-who">
        {trainers.map((t) => {
          const on = value.winner === t;
          return (
            <button type="button" key={t} className={`db-who-btn ${on ? 'on' : ''}`} style={{ '--c': colorOf(t) }}
              aria-pressed={on} onClick={() => onChange({ ...value, winner: t })}>
              <Avatar name={t} color={colorOf(t)} />
              {t}{on && ' 👑'}
            </button>
          );
        })}
      </div>
      <span className="db-label">Pokémon vivos{value.winner ? ` de ${value.winner}` : ' del ganador'} al terminar</span>
      <div className="db-balls">
        {[1, 2, 3, 4, 5, 6].map((k) => (
          <button type="button" key={k} className={`db-ball ${k <= value.survivors ? 'on' : ''}`}
            aria-label={`${k} vivo${k === 1 ? '' : 's'}`} aria-pressed={value.survivors === k}
            onClick={() => onChange({ ...value, survivors: k })}>
            {k <= value.survivors ? '' : k}
          </button>
        ))}
      </div>
    </div>
  );
}

const EMPTY = { winner: '', survivors: 0 };

function BattleForm({ trainers, initial, onSave, onCancel, onDelete, colorOf }) {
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
  const [t1, t2] = trainers;
  const score = (t) => used.filter((r) => r.winner === t).length;

  const submit = (e) => {
    e.preventDefault();
    if (ready) onSave({ rounds: used, note });
  };

  return (
    <form className="form" onSubmit={submit}>
      <div className="db-live" style={{ '--c1': colorOf(t1), '--c2': colorOf(t2) }} aria-live="polite">
        <Avatar name={t1} color={colorOf(t1)} size={32} />
        <b style={{ color: colorOf(t1) }}>{score(t1)}</b>
        <span className="muted">–</span>
        <b style={{ color: colorOf(t2) }}>{score(t2)}</b>
        <Avatar name={t2} color={colorOf(t2)} size={32} />
        {winner
          ? <span className="db-pill solid" style={{ '--c': colorOf(winner) }}>{winner} gana {needThird ? '2-1' : '2-0'}</span>
          : <small className="muted">{needThird ? 'Van 1-1: falta la pelea 3' : 'Marca las peleas'}</small>}
      </div>
      <RoundPicker n={1} trainers={trainers} value={r1} onChange={set(0)} colorOf={colorOf} />
      <RoundPicker n={2} trainers={trainers} value={r2} onChange={set(1)} colorOf={colorOf} />
      {needThird && <RoundPicker n={3} trainers={trainers} value={r3} onChange={set(2)} colorOf={colorOf} />}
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
        <button className="btn-primary db-save" disabled={!ready}>⚔️ Guardar combate</button>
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
  const colorOf = useColorOf();
  const trainerList = useTrainers();
  const profileOf = (n) => trainerList.find((t) => low(t.name) === low(n));

  const load = () =>
    api.getBattles(lockeId).then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message));

  useEffect(() => { load(); }, [lockeId]); // eslint-disable-line react-hooks/exhaustive-deps
  useOnSync(load);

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

  // Lado del marcador: burbuja, nombre para mostrar, su personaje (si eligió uno) junto a sus victorias
  const side = (t, right) => {
    const r = table.find((x) => x.name === t);
    const prof = profileOf(t);
    const sprite = api.imageSrc(characterUrl(prof));
    return (
      <div className={`db-side ${right ? 'right' : ''}`} style={{ '--c': colorOf(t) }}>
        <TrainerAvatar name={t} className="db-av" color="#0b1220"
          style={{ '--c': colorOf(t), width: 44, height: 44, fontSize: 20 }} />
        <div className="db-side-info">
          <b>{leader === t && '👑 '}{shownName(prof, t)}</b>
          {prof?.title && <span className="db-side-title">{prof.title}</span>}
          <small>{r?.g || 0} victoria{r?.g === 1 ? '' : 's'} · {r?.w20 || 0} de 2-0</small>
        </div>
        {sprite && (
          <img className="db-sprite" src={sprite} alt="" loading="lazy"
            onError={(e) => { e.currentTarget.style.display = 'none'; }} />
        )}
        <strong className="db-side-num">{wins(t)}</strong>
      </div>
    );
  };

  return (
    <section className="battles">
      <div className="admin-panel-head">
        <h4 className="battles-title">⚔️ Combates al mejor de 3</h4>
        {canEdit && (
          <button className="btn-primary db-save" onClick={() => setModal({ data: null })}>+ Registrar combate</button>
        )}
      </div>
      {error && <p className="error" style={{ padding: 0 }}>⚠ {error}</p>}

      <div className="db-hero">
        {side(t1, false)}
        <span className="db-vs">VS</span>
        {side(t2, true)}
      </div>

      {battles.length === 0 ? (
        <p className="muted">Todavía no hay combates registrados.</p>
      ) : (
        <>
          <div className="db-table-box">
            <table className="db-table">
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
                  <tr key={r.name} style={{ '--c': colorOf(r.name) }}>
                    <td className="left pos-col">{i === 0 && leader ? '🥇' : i === 0 ? '1' : leader ? '🥈' : '2'}</td>
                    <td className="left"><span className="db-who-cell"><Avatar name={r.name} color={colorOf(r.name)} size={24} /><b>{r.name}</b></span></td>
                    <td>{r.pj}</td>
                    <td><span className="db-num g">{r.g}</span></td>
                    <td><span className="db-num p">{r.p}</span></td>
                    <td>{r.w20}</td>
                    <td>{r.w21}</td>
                    <td className="muted opt">{r.rf} - {r.rc}</td>
                    <td>💚 {r.vivos}</td>
                    <td className="opt">
                      <div className="db-form">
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

          <div className="db-list">
            {[...battles].reverse().map((b) => {
              const n = battles.indexOf(b) + 1;
              const wc = colorOf(b.winner);
              return (
                <div key={b.id} className="db-item" style={{ '--c': wc }}>
                  <span className="db-pill orange">Combate {n}</span>
                  <span className="db-item-score">
                    <Avatar name={t1} color={colorOf(t1)} size={22} />
                    <b style={{ color: colorOf(t1) }}>{roundsOf(b, t1)}</b>
                    <span className="muted">-</span>
                    <b style={{ color: colorOf(t2) }}>{roundsOf(b, t2)}</b>
                    <Avatar name={t2} color={colorOf(t2)} size={22} />
                  </span>
                  {b.rounds?.length
                    ? b.rounds.map((r) => (
                      <span key={r.round_no} className="db-pill" style={{ '--c': colorOf(r.winner) }}>
                        P{r.round_no} · {r.winner} · {r.survivors} vivo{r.survivors === 1 ? '' : 's'}
                      </span>
                    ))
                    : <span className="db-pill">{b.survivors} vivo{b.survivors === 1 ? '' : 's'} de {b.winner}</span>}
                  <span className="muted db-date">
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
            colorOf={colorOf}
          />
        </Modal>
      )}
      {confirmUi}
    </section>
  );
}
