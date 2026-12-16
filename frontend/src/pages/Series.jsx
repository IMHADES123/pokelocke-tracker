import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as api from '../api';
import useOnSync from '../useOnSync';
import Navbar from '../components/Navbar';
import Modal from '../components/Modal';
import ActionMenu from '../components/ActionMenu';
import OwnerFilter, { passes, useTrainers } from '../components/OwnerFilter';
import { isMine, myName } from '../session';
import { FormSection, Stepper } from '../components/FormParts';
import { lockeTypeColor } from '../logUtils';
import { useConfirm } from '../components/ConfirmDialog';
import './Series.css';

const STATUS = {
  ganado: { label: 'Ganado', icon: '🏆' },
  perdido: { label: 'Perdido', icon: '💀' },
  en_curso: { label: 'En curso', icon: '⏳' },
};
const MAX_HEARTS = 120; // con más vidas se muestran agrupadas
const low = (t) => (t || '').trim().toLowerCase();

function SeriesForm({ initial, lockeTypes, onSave, onCancel }) {
  const types = lockeTypes.filter((t) => t.uses_lives);
  const [f, setF] = useState({
    name: initial?.name || '',
    trainer: initial?.trainer || myName(),
    locke_type_id: initial?.locke_type_id || types[0]?.id || '',
    start_lives: initial?.start_lives ?? 50,
    bonus_lives: initial?.bonus_lives ?? 3,
    bonus_if_deaths_under: initial?.bonus_if_deaths_under ?? 10,
  });
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = (e) => {
    e.preventDefault();
    onSave({
      ...f,
      locke_type_id: Number(f.locke_type_id) || null,
      start_lives: Number(f.start_lives) || 50,
      bonus_lives: Number(f.bonus_lives) || 0,
      bonus_if_deaths_under: Number(f.bonus_if_deaths_under) || 0,
    });
  };

  const num = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  const start = Number(f.start_lives) || 0;
  const shownHearts = Math.min(start, 30);

  return (
    <form className="form" onSubmit={submit}>
      <div className="sr-form-preview">
        <strong>{f.name || 'Nueva serie'}</strong>
        <span className="sr-form-hearts" aria-label={`${start} vidas`}>
          {Array.from({ length: shownHearts }, (_, i) => <span key={i} style={{ animationDelay: `${i * 0.02}s` }}>❤️</span>)}
          {start > shownHearts && <b>+{start - shownHearts}</b>}
        </span>
        <small>
          Empiezas con <b>{start} ❤️</b>. Si ganas un locke con menos de <b>{Number(f.bonus_if_deaths_under) || 0} 💀</b>,
          sumas <b>{Number(f.bonus_lives) || 0} 💛</b>.
        </small>
      </div>

      <FormSection icon="❤️" title="La serie" tone="red">
        <div className="form-row">
          <label>Nombre de la serie
            <input value={f.name} onChange={set('name')} required placeholder="Megalocke 1" />
          </label>
          <label>Entrenador
            <input value={f.trainer} disabled />
          </label>
        </div>
        {types.length > 0 && (
          <div className="fp-field">
            <span className="fp-label">Tipo de locke</span>
            <div className="lk-types">
              {types.map((t) => (
                <button key={t.id} type="button" className={Number(f.locke_type_id) === t.id ? 'on' : ''}
                  style={{ '--tc': lockeTypeColor(t.name) }} onClick={() => setF((p) => ({ ...p, locke_type_id: t.id }))}>
                  {t.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </FormSection>

      <FormSection icon="💖" title="Vidas y bonus" tone="gold">
        <div className="fp-steppers">
          <Stepper icon="❤️" label="Vidas iniciales" value={f.start_lives} step={5} min={1} onChange={num('start_lives')} />
          <Stepper icon="💛" label="Vidas de bonus" value={f.bonus_lives} onChange={num('bonus_lives')} />
          <Stepper icon="💀" label="Bonus si muertes <" value={f.bonus_if_deaths_under} onChange={num('bonus_if_deaths_under')} />
        </div>
        <p className="form-msg">Al ganar un locke de la serie con menos muertes que el límite, se suman las vidas de bonus.</p>
      </FormSection>

      <div className="form-actions">
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn-primary">Guardar</button>
      </div>
    </form>
  );
}

// Estado de la serie según las vidas que le quedan
function lifeState(s) {
  const possible = s.start_lives + s.total_bonus;
  const pct = possible > 0 ? Math.max(0, s.lives) / possible : 0;
  const color = pct >= 0.5 ? '#22c55e' : pct >= 0.2 ? '#eab308' : '#ef4444';
  if (s.lives <= 0) return { cls: 'out', label: '💀 Sin vidas', color: '#ef4444', pct, possible };
  if (pct < 0.2) return { cls: 'danger', label: '⚠️ En peligro', color, pct, possible };
  return { cls: 'ok', label: '💚 Tranquilo', color, pct, possible };
}

function LifeRing({ s, st }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <div className="sr-ring" role="img" aria-label={`${s.lives} vidas de ${st.possible}`}>
      <svg viewBox="0 0 130 130">
        <circle cx="65" cy="65" r={r} className="sr-ring-track" />
        <circle cx="65" cy="65" r={r} className="sr-ring-fill" stroke={st.color}
          strokeDasharray={`${c * st.pct} ${c}`} transform="rotate(-90 65 65)" />
      </svg>
      <div className="sr-ring-txt">
        <strong style={{ color: st.color }}>{s.lives}</strong>
        <small>de {st.possible}</small>
      </div>
    </div>
  );
}

// Una vida = un corazón: rojos los que quedan, dorados los del bonus y 💀 los que se perdieron
function Hearts({ s }) {
  const alive = Math.max(0, s.lives);
  const gold = Math.min(s.total_bonus, alive);
  const red = alive - gold;
  const lost = s.total_deaths;
  if (alive + lost > MAX_HEARTS) {
    return (
      <p className="sr-hearts-sum">
        <span>❤️ ×{red}</span>{gold > 0 && <span>💛 ×{gold}</span>}<span>💀 ×{lost}</span>
      </p>
    );
  }
  return (
    <div className="sr-hearts" aria-label={`${alive} vidas, ${lost} perdidas`}>
      {Array.from({ length: red }, (_, i) => <span key={`r${i}`} className="sr-h alive" style={{ animationDelay: `${i * 12}ms` }}>❤️</span>)}
      {Array.from({ length: gold }, (_, i) => <span key={`g${i}`} className="sr-h gold" title="Vida de bonus">💛</span>)}
      {Array.from({ length: lost }, (_, i) => <span key={`l${i}`} className="sr-h lost" title="Vida perdida">💀</span>)}
    </div>
  );
}

// Vidas a lo largo de la serie: baja con cada muerte y sube con cada bonus
function LifeChart({ s, color }) {
  let v = s.start_lives;
  const pts = [{ v, kind: 'start' }];
  const marks = [];
  for (const l of s.lockes) {
    marks.push({ i: pts.length - 1, name: l.name });
    for (let k = 0; k < l.deaths; k++) { v -= 1; pts.push({ v, kind: 'death' }); }
    if (l.bonus) { v += l.bonus; pts.push({ v, kind: 'bonus' }); }
  }
  if (pts.length < 2) return null;
  const W = 320, H = 96, P = 8;
  const max = Math.max(...pts.map((p) => p.v));
  const min = Math.min(0, ...pts.map((p) => p.v));
  const x = (i) => P + (i / (pts.length - 1)) * (W - 2 * P);
  const y = (val) => P + (1 - (val - min) / (max - min || 1)) * (H - 2 * P);
  const line = pts.map((p, i) => `${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  return (
    <div className="sr-chart">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Vidas a lo largo de la serie">
        {marks.slice(1).map((m) => (
          <line key={m.i} x1={x(m.i)} x2={x(m.i)} y1={P} y2={H - P} className="sr-chart-sep"><title>{m.name}</title></line>
        ))}
        <polygon points={`${x(0)},${H - P} ${line} ${x(pts.length - 1)},${H - P}`} fill={`${color}33`} />
        <polyline points={line} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {pts.map((p, i) => p.kind === 'bonus' && (
        <span key={i} className="sr-chart-bonus" style={{ left: `${(x(i) / W) * 100}%`, top: `${(y(p.v) / H) * 100}%` }} title="Bonus">✨</span>
      ))}
      <div className="sr-chart-axis"><span>{s.start_lives} al inicio</span><span>{s.lives} ahora</span></div>
    </div>
  );
}

function BonusChallenge({ s }) {
  const limit = s.bonus_if_deaths_under;
  if (!s.bonus_lives || !limit) return null;
  const live = s.lockes.filter((l) => l.status === 'en_curso');
  if (!live.length) return null;
  return (
    <div className="sr-challenges">
      {live.map((l) => {
        const ok = l.deaths < limit;
        const pct = Math.min(100, (l.deaths / limit) * 100);
        const tone = !ok ? 'bad' : l.deaths >= limit * 0.7 ? 'warn' : 'good';
        return (
          <div key={l.id} className={`sr-challenge ${tone}`}>
            <div className="sr-challenge-txt">
              🎯 <strong>{l.name}</strong>:{' '}
              {ok
                ? <>llevas {l.deaths} {l.deaths === 1 ? 'muerte' : 'muertes'}. Si ganas con menos de {limit}, +{s.bonus_lives} ✨</>
                : <>llevas {l.deaths} muertes. Ya no alcanza el bonus de +{s.bonus_lives}.</>}
            </div>
            <div className="sr-challenge-bar"><span style={{ width: `${pct}%` }} /></div>
            <div className="sr-challenge-scale"><span>0</span><span>{ok ? `aguanta ${limit - 1 - l.deaths} más` : 'sin bonus'}</span><span>{limit}</span></div>
          </div>
        );
      })}
    </div>
  );
}

function LockePath({ s }) {
  if (!s.lockes.length) return <p className="muted">Ningún locke todavía.</p>;
  return (
    <ol className="sr-path">
      {s.lockes.map((l) => {
        const st = STATUS[l.status] || STATUS.en_curso;
        return (
          <li key={l.id} className={`sr-stop ${l.status}`}>
            <span className="sr-node" aria-hidden="true">{st.icon}</span>
            <div className="sr-stop-body">
              <strong>{l.name}</strong>
              <span className="muted">{l.game ? `${l.game} · ` : ''}{st.label}</span>
            </div>
            <div className="sr-stop-chips">
              <span className="sr-chip death">💀 {l.deaths}</span>
              {l.bonus > 0 && <span className="sr-chip bonus">+{l.bonus} ✨</span>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Graveyard({ s }) {
  const dead = s.lockes.flatMap((l) => (l.dead || []).map((d) => ({ ...d, locke: l })));
  if (!dead.length) return null;
  return (
    <details className="sr-grave">
      <summary>🪦 Cementerio de la serie <span className="muted">({dead.length})</span></summary>
      <div className="sr-grave-grid">
        {dead.map((d) => (
          <Link key={d.id} className="sr-tomb" title={`${d.nickname} (${d.species}) · ${d.locke.name}${d.death_cause ? ` · ${d.death_cause}` : ''}`}
            to={`${d.locke.status === 'en_curso' ? '/bitacoras' : '/historial'}?log=${d.log_id}&p=${d.id}`}>
            <span className="sr-tomb-img">
              {d.image_url ? <img src={d.image_url} alt="" loading="lazy" /> : <span>❔</span>}
              <span className="sr-tomb-skull" aria-hidden="true">💀</span>
            </span>
            <span className="sr-tomb-name">{d.nickname}</span>
            {d.death_cause && <span className="sr-tomb-cause">{d.death_cause}</span>}
          </Link>
        ))}
      </div>
    </details>
  );
}

function SeriesCard({ s, color, onEdit, onRemove, onAdd }) {
  const st = lifeState(s);
  const mine = isMine(s.trainer);
  return (
    <article className={`sr-card ${st.cls}`} style={{ '--tc': color }}>
      <header className="sr-head">
        <div>
          <h3>{s.name}</h3>
          <span className="sr-sub">{s.trainer} · {s.locke_type || 'Sin tipo'}</span>
        </div>
        <span className={`sr-state ${st.cls}`}>{st.label}</span>
      </header>

      <div className="sr-top">
        <LifeRing s={s} st={st} />
        <div className="sr-top-info">
          <div className="sr-chips">
            <span className="sr-chip start">❤️ {s.start_lives} iniciales</span>
            <span className="sr-chip death">💀 −{s.total_deaths}</span>
            <span className="sr-chip bonus">✨ +{s.total_bonus}</span>
          </div>
          <p className="muted sr-rule">Bonus: +{s.bonus_lives} al ganar con menos de {s.bonus_if_deaths_under} muertes</p>
          <Hearts s={s} />
        </div>
      </div>

      <BonusChallenge s={s} />

      <section className="sr-section">
        <h4>Camino de la serie <span className="muted">({s.lockes.length})</span></h4>
        <LockePath s={s} />
      </section>

      {s.lockes.some((l) => l.deaths || l.bonus) && (
        <section className="sr-section">
          <h4>Vidas en el tiempo</h4>
          <LifeChart s={s} color={color} />
        </section>
      )}

      <Graveyard s={s} />

      {mine && (
        <div className="sr-actions">
          <button className="act-btn edit" onClick={onEdit}>✏️ Editar</button>
          <button className="act-btn revive" onClick={onAdd}>➕ Agregar locke</button>
          <ActionMenu items={[{ label: 'Eliminar serie', icon: '🗑️', desc: 'Sus lockes quedan sin serie', tone: 'bad', onClick: onRemove }]} />
        </div>
      )}
    </article>
  );
}

// Elegir uno de tus lockes (sin serie, del mismo tipo) para sumarlo a la serie
function AddLocke({ s, onDone, onCancel }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.getLockes()
      .then((all) => setList(all.filter((l) => isMine(l.trainer, l.trainer2) && !l.series_id
        && (!s.locke_type_id || l.locke_type_id === s.locke_type_id))))
      .catch((e) => setError(e.message));
  }, [s]);

  const pick = async (l) => {
    try {
      await api.updateLocke(l.id, {
        name: l.name, locke_type_id: l.locke_type_id, game: l.game, status: l.status,
        difficulty: l.difficulty, rules: l.rules, trainer: l.trainer, trainer2: l.trainer2,
        series_id: s.id, start_lives: null,
      });
      onDone();
    } catch (e) { setError(e.message); }
  };

  return (
    <div className="sr-add">
      <p className="muted">Tus lockes{s.locke_type ? ` de ${s.locke_type}` : ''} que aún no están en una serie. Al agregarlo, sus muertes cuentan para esta serie.</p>
      {error && <p className="form-msg">⚠ {error}</p>}
      {!list && !error && <p className="muted">Cargando…</p>}
      {list && list.length === 0 && <p className="muted">No tienes lockes libres de este tipo. Créalo en Administrar y elige esta serie.</p>}
      <div className="sr-add-list">
        {(list || []).map((l) => {
          const st = STATUS[l.status] || STATUS.en_curso;
          return (
            <button key={l.id} className="sr-add-item" onClick={() => pick(l)}>
              <span aria-hidden="true">{st.icon}</span>
              <span><strong>{l.name}</strong><small className="muted">{l.game} · {st.label}</small></span>
              <span className="sr-add-go">Agregar ›</span>
            </button>
          );
        })}
      </div>
      <div className="form-actions"><button className="btn-ghost" onClick={onCancel}>Cerrar</button></div>
    </div>
  );
}

export default function Series() {
  const [series, setSeries] = useState([]);
  const [lockeTypes, setLockeTypes] = useState([]);
  const [modal, setModal] = useState(null); // { data: null | serie }
  const [adding, setAdding] = useState(null); // serie a la que se agrega un locke
  const [error, setError] = useState('');
  const [owner, setOwner] = useState('all');
  const trainers = useTrainers();
  const [confirmUi, ask] = useConfirm();
  const colorOf = (n) => trainers.find((t) => low(t.name) === low(n))?.color || '#38bdf8';

  const fail = (e) => setError(e.message);
  const load = () => api.getSeries().then(setSeries).catch(fail);

  useOnSync(load); // las vidas dependen de las muertes en bitácoras

  useEffect(() => {
    load();
    api.getLockeTypes().then(setLockeTypes).catch(fail);
  }, []);

  const save = async (form) => {
    try {
      if (modal.data) await api.updateSeries(modal.data.id, form);
      else await api.createSeries(form);
      setModal(null);
      setError('');
      load();
    } catch (e) { fail(e); }
  };

  const remove = async (s) => {
    const ok = await ask({
      title: `¿Eliminar la serie "${s.name}"?`,
      subtitle: `${s.trainer} · ${s.lives} vidas ahora`,
      facts: [
        { value: s.lockes?.length || 0, label: 'lockes' },
        { value: s.total_deaths || 0, label: 'muertes' },
        { value: s.total_bonus || 0, label: 'vidas bonus' },
      ],
      note: <><b>Los lockes no se borran:</b> solo dejan de compartir vidas y el contador de esta serie desaparece.</>,
      noteTone: 'warn',
      confirmLabel: 'Eliminar serie',
    });
    if (!ok) return;
    try { await api.deleteSeries(s.id); load(); } catch (e) { fail(e); }
  };

  const shown = series.filter((s) => passes(owner, s.trainer));

  return (
    <>
      <Navbar />
      <main className="content sr-page">
        <div className="admin-title">
          <h2>Series de vidas</h2>
          <button className="btn-primary" onClick={() => setModal({ data: null })}>+ Nueva serie</button>
        </div>
        <p className="muted" style={{ marginBottom: 16 }}>
          Los lockes de una misma serie comparten vidas: cada muerte resta una y ganar con pocas muertes da bonus.
        </p>
        <OwnerFilter value={owner} onChange={setOwner} />
        {error && <p className="error" style={{ padding: 0 }}>⚠ {error}</p>}
        {shown.length === 0 && <p className="muted">Aún no hay series aquí.</p>}

        <div className="sr-grid">
          {shown.map((s) => (
            <SeriesCard key={s.id} s={s} color={colorOf(s.trainer)}
              onEdit={() => setModal({ data: s })} onRemove={() => remove(s)} onAdd={() => setAdding(s)} />
          ))}
        </div>
      </main>

      {modal && (
        <Modal title={modal.data ? 'Editar serie' : 'Nueva serie'} onClose={() => setModal(null)}>
          <SeriesForm
            initial={modal.data}
            lockeTypes={lockeTypes}
            onSave={save}
            onCancel={() => setModal(null)}
          />
        </Modal>
      )}
      {adding && (
        <Modal title={`Agregar locke a ${adding.name}`} onClose={() => setAdding(null)}>
          <AddLocke s={adding} onCancel={() => setAdding(null)} onDone={() => { setAdding(null); load(); }} />
        </Modal>
      )}
      {confirmUi}
    </>
  );
}
