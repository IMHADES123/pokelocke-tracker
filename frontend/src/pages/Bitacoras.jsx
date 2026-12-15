import { useEffect, useState } from 'react';
import * as api from '../api';
import Navbar from '../components/Navbar';
import Modal from '../components/Modal';
import ScoreCard from '../components/ScoreCard';
import ScoreLogForm from '../components/ScoreLogForm';
import ScorePokemonForm from '../components/ScorePokemonForm';
import EvolveForm from '../components/EvolveForm';
import PokemonList from '../components/PokemonList';
import LivesBadge from '../components/LivesBadge';
import DuelBattles from '../components/DuelBattles';
import OwnerFilter, { passes, useTrainers } from '../components/OwnerFilter';
import TeamStrip from '../components/TeamStrip';
import ActionMenu from '../components/ActionMenu';
import BallMeter from '../components/BallMeter';
import { isMine, myName } from '../session';
import useOnSync from '../useOnSync';
import useFocusPokemon from '../useFocusPokemon';

const MAX_LOGS = 5; // bitácoras en curso por entrenador
const low = (t) => (t || '').toLowerCase();
const byScore = (a, b) => b.score - a.score || a.id - b.id;
// Equipo para la tarjeta: vivos por puntaje y luego los muertos (en gris)
const teamOf = (pokemon = []) => [
  ...pokemon.filter((p) => !p.is_dead).sort(byScore),
  ...pokemon.filter((p) => p.is_dead),
];
const mvpOf = (pokemon = []) => {
  const best = pokemon.filter((p) => !p.is_dead && p.score > 0).sort(byScore)[0];
  return best ? `${best.nickname}` : null;
};
// Combates ganados por cada entrenador de un Duallocke
const winsOf = (battles = [], name) => battles.filter((b) => low(b.winner) === low(name)).length;

// Podio con los 3 vivos de más puntaje: plegado por defecto para que el equipo quede arriba
function Podium({ pokemon }) {
  const top = pokemon.filter((p) => !p.is_dead && p.score > 0).sort(byScore).slice(0, 3);
  if (top.length === 0) return null;
  const places = ['first', 'second', 'third'];
  return (
    <details className="lp">
      <summary>
        <span className="lp-mini" aria-hidden="true">
          {top.map((p) => p.image_url && <img key={p.id} src={p.image_url} alt="" />)}
        </span>
        <span className="lp-title">Top 3 del locke</span>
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

export default function Bitacoras() {
  const [logs, setLogs] = useState([]);
  const [activeLockes, setActiveLockes] = useState([]);
  const [pokemonTypes, setPokemonTypes] = useState([]);
  const [openLog, setOpenLog] = useState(null);
  const [logModal, setLogModal] = useState(false);
  const [pokeModal, setPokeModal] = useState(null); // { data: null | pokemon }
  const [evolveModal, setEvolveModal] = useState(null); // pokemon
  const [error, setError] = useState('');
  const [owner, setOwner] = useState('all');

  const [details, setDetails] = useState({}); // id → bitácora con sus Pokémon (para ver el equipo en la tarjeta)
  const [battles, setBattles] = useState({}); // locke_id → combates (Duallocke)
  const trainers = useTrainers();

  const fail = (e) => setError(e.message);
  const keep = (log) => setDetails((d) => ({ ...d, [log.id]: log }));
  const loadLogs = () =>
    api.getScoreLogs()
      .then((all) => {
        setLogs(all);
        // Trae cada bitácora en curso: se ve su equipo y queda guardada para usarla sin conexión
        const active = all.filter((l) => l.locke_status === 'en_curso');
        active.forEach((l) => api.getScoreLog(l.id).then(keep).catch(() => {}));
        [...new Set(active.filter((l) => l.trainer2).map((l) => l.locke_id))].forEach((id) =>
          api.getBattles(id).then((d) => setBattles((x) => ({ ...x, [id]: d?.battles || [] }))).catch(() => {}));
      })
      .catch(fail);
  const loadLog = (id) => api.getScoreLog(id).then((log) => { setOpenLog(log); keep(log); }).catch(fail);
  const focus = useFocusPokemon(openLog, loadLog); // al llegar desde Leyendas
  const loadActiveLockes = () =>
    api.getLockes()
      .then((l) => setActiveLockes(l.filter((x) => x.status === 'en_curso')))
      .catch(fail);

  useEffect(() => {
    loadLogs();
    loadActiveLockes();
    api.getPokemonTypes().then(setPokemonTypes).catch(fail);
  }, []);

  // Al subir lo registrado sin conexión: recarga la lista y la bitácora abierta
  useOnSync(() => {
    loadLogs();
    if (openLog) loadLog(openLog.id);
  });

  // Bitácoras de lockes en curso (cuentan para el límite)
  const allActive = logs.filter((l) => l.locke_status === 'en_curso');
  const perTrainer = allActive.reduce((acc, l) => {
    acc[l.trainer] = (acc[l.trainer] || 0) + 1;
    return acc;
  }, {});

  const toggle = (id) => {
    if (openLog?.id === id) setOpenLog(null);
    else loadLog(id);
  };

  // ---- Bitácoras ----
  const saveLog = async (form) => {
    try {
      const created = await api.createScoreLog(form);
      setLogModal(false);
      setError('');
      await loadLogs();
      loadLog(created.id);
    } catch (e) { fail(e); }
  };

  const removeLog = async (l) => {
    if (!window.confirm(`¿Eliminar la bitácora "${l.name}" con todos sus Pokémon?`)) return;
    try {
      await api.deleteScoreLog(l.id);
      if (openLog?.id === l.id) setOpenLog(null);
      loadLogs();
    } catch (e) { fail(e); }
  };

  const finishLocke = async (l, status) => {
    const both = l.trainer2 ? ' Es un locke de dos entrenadores: se cierra para los dos.' : '';
    const msg = status === 'ganado'
      ? `¿Marcar "${l.locke_name}" como GANADO? La bitácora pasará al Historial.${both}`
      : `¿Marcar "${l.locke_name}" como PERDIDO? La bitácora pasará al Historial.${both}`;
    if (!window.confirm(msg)) return;
    try {
      await api.setLockeStatus(l.locke_id, status);
      if (openLog?.id === l.id) setOpenLog(null);
      setError('');
      loadLogs();
    } catch (e) { fail(e); }
  };

  // ---- Pokémon ----
  const merge = (updated) =>
    setOpenLog((log) => ({
      ...log,
      pokemon: log.pokemon.map((p) => (p.id === updated.id ? { ...p, ...updated } : p)),
    }));

  // Actualización optimista: se ve al instante y se confirma con el servidor
  const changeStat = (p, field, delta) => {
    const vals = { kills: p.kills, assists: p.assists, mvps: p.mvps };
    vals[field] = Math.max(0, vals[field] + delta);
    const score = vals.kills + vals.assists * 0.5 + vals.mvps * 3;

    merge({ id: p.id, ...vals, score });
    api.changeScoreStat(p.id, field, delta)
      .then(merge)
      .catch((e) => { merge(p); fail(e); });
  };

  const setDead = (p, dead) => {
    if (dead && !window.confirm(`¿Confirmas que ${p.nickname} murió?`)) return;
    api.setScoreDead(p.id, dead).then(merge).then(loadLogs).catch(fail);
  };

  const savePokemon = async (form) => {
    try {
      if (pokeModal.data) await api.updateScorePokemon(pokeModal.data.id, form);
      else await api.addScorePokemon(openLog.id, form);
      setPokeModal(null);
      setError('');
      loadLog(openLog.id);
      loadLogs();
    } catch (e) {
      fail(e);
      window.alert(e.message); // por ejemplo: "Ya existe ... en esta bitácora"
    }
  };

  const saveEvolution = async (data) => {
    try {
      await api.evolveScorePokemon(evolveModal.id, data);
      setEvolveModal(null);
      await loadLog(openLog.id); // recarga para traer también los tipos con su color
      loadLogs();
    } catch (e) { fail(e); }
  };

  const removePokemon = async () => {
    const p = pokeModal.data;
    if (!window.confirm(`¿Eliminar a ${p.nickname} definitivamente?`)) return;
    try {
      await api.deleteScorePokemon(p.id);
      setPokeModal(null);
      loadLog(openLog.id);
      loadLogs();
    } catch (e) { fail(e); }
  };

  const alive = openLog?.pokemon.filter((p) => !p.is_dead) || [];
  const dead = openLog?.pokemon.filter((p) => p.is_dead) || [];

  const readOnly = openLog ? !isMine(openLog.trainer) : true;
  const renderCard = (p) => (
    <ScoreCard
      key={p.id}
      p={p}
      readOnly={readOnly}
      highlight={p.id === focus}
      onStat={changeStat}
      onEdit={(x) => setPokeModal({ data: x })}
      onEvolve={setEvolveModal}
      onDead={setDead}
    />
  );

  const colorOf = (name) => trainers.find((t) => low(t.name) === low(name))?.color || '#3a3a48';
  // Pokémon de una bitácora: la abierta (al día) o la que se trajo al cargar
  const pokemonOf = (l) => (openLog?.id === l.id ? openLog.pokemon : details[l.id]?.pokemon);

  // Un Duallocke se muestra en una sola tarjeta con las dos bitácoras
  const groups = [];
  for (const l of allActive) {
    if (l.trainer2) {
      if (groups.some((g) => g.dual && g.lockeId === l.locke_id)) continue;
      const both = allActive.filter((x) => x.locke_id === l.locke_id);
      if (!both.some((x) => passes(owner, x.trainer))) continue;
      const order = [l.locke_trainer, l.trainer2];
      const sides = order.map((t) => ({ trainer: t, log: both.find((x) => low(x.trainer) === low(t)) }));
      groups.push({ dual: true, lockeId: l.locke_id, ref: both[0], sides });
    } else if (passes(owner, l.trainer)) {
      groups.push({ dual: false, log: l });
    }
  }

  const menuFor = (l, own) => [
    isMine(l.locke_trainer, l.trainer2) && { label: '🏆 Se ganó', tone: 'good', onClick: () => finishLocke(l, 'ganado') },
    isMine(l.locke_trainer, l.trainer2) && { label: '💀 Se perdió', tone: 'bad', onClick: () => finishLocke(l, 'perdido') },
    own && { label: 'Eliminar mi bitácora…', tone: 'muted', divider: true, onClick: () => removeLog(own) },
  ];

  const openBtn = (l, text) => {
    const isOpen = openLog?.id === l.id;
    return (
      <button type="button" className={`ball-btn light ${isOpen ? 'open' : ''}`} aria-expanded={isOpen} onClick={() => toggle(l.id)}>
        <span className="btn-ball" aria-hidden="true" />
        {isOpen ? 'Cerrar bitácora' : text}
      </button>
    );
  };

  const stats = (l, pk) => {
    const dead = pk ? pk.filter((p) => p.is_dead).length : l.dead;
    const alive = pk ? pk.length - dead : l.total - l.dead;
    return (
      <>
        <span className="chip-stat alive">{alive} {alive === 1 ? 'vivo' : 'vivos'}</span>
        <span className={`chip-stat ${dead ? 'dead' : 'none'}`}>{dead} {dead === 1 ? 'muerto' : 'muertos'}</span>
      </>
    );
  };

  // Panel de la bitácora abierta
  const panel = (l) => {
    if (openLog?.id !== l.id) return null;
    const mine = isMine(openLog.trainer);
    const rival = openLog.trainer2
      ? [openLog.locke_trainer, openLog.trainer2].find((t) => low(t) !== low(openLog.trainer))
      : null;
    const b = battles[openLog.locke_id];
    return (
      <div className="log-panel">
        <div className="log-summary">
          <div className="sum-tile alive"><strong>{alive.length}</strong><span>Vivos</span></div>
          <div className="sum-tile dead"><strong>{dead.length}</strong><span>Muertos</span></div>
          {rival && b && (
            <div className="sum-tile duel">
              <strong>{winsOf(b, openLog.trainer)} – {winsOf(b, rival)}</strong><span>vs {rival}</span>
            </div>
          )}
          {mine && (
            <button className="btn-primary add-poke" onClick={() => setPokeModal({ data: null })}>
              + Añadir Pokémon
            </button>
          )}
        </div>

        <Podium pokemon={openLog.pokemon} />

        <h4 className="score-section">Equipo · {alive.length} vivos</h4>
        <PokemonList
          items={alive}
          focusId={focus}
          empty="No hay Pokémon vivos."
          render={renderCard}
        />

        <details className="graveyard" open={dead.some((p) => p.id === focus) || undefined}>
          <summary>
            <span className="grave-sprites" aria-hidden="true">
              {dead.slice(0, 3).map((p) => p.image_url && <img key={p.id} src={p.image_url} alt="" />)}
            </span>
            Cementerio · {dead.length} {dead.length === 1 ? 'Pokémon' : 'Pokémon'}
          </summary>
          <PokemonList
            items={dead}
            focusId={focus}
            empty="Nadie ha muerto todavía."
            render={renderCard}
          />
        </details>

        {openLog.trainer2 && <DuelBattles lockeId={openLog.locke_id} />}

        {mine && (
          <button className="fab" onClick={() => setPokeModal({ data: null })} aria-label="Añadir Pokémon">
            <span className="btn-ball" aria-hidden="true" />Pokémon
          </button>
        )}
      </div>
    );
  };

  const meters = trainers.length
    ? trainers.map((t) => ({ name: t.name, color: t.color, used: perTrainer[Object.keys(perTrainer).find((k) => low(k) === low(t.name))] || 0 }))
    : Object.entries(perTrainer).map(([name, used]) => ({ name, used, color: '#3a3a48' }));

  return (
    <>
      <Navbar />
      <main className="content logs-page">
        <div className="logs-head">
          <div>
            <h1>Bitácoras de puntuación</h1>
            <div className="meters">
              {meters.map((m) => <BallMeter key={m.name} {...m} max={MAX_LOGS} />)}
            </div>
          </div>
          <button
            className="ball-btn"
            onClick={() => { loadActiveLockes(); setLogModal(true); }}
          >
            <span className="btn-ball" aria-hidden="true" />Nueva bitácora
          </button>
        </div>
        <OwnerFilter value={owner} onChange={setOwner} />
        {error && <p className="error" style={{ padding: 0 }}>⚠ {error}</p>}

        <div className="log-list">
          {groups.length === 0 && (
            <div className="hall-empty big">
              <div>
                <strong>Sin bitácoras en curso</strong>
                <p className="muted">
                  {owner === 'all' || isMine(owner)
                    ? 'Crea una nueva o revisa el Historial.'
                    : `${owner} no tiene bitácoras en curso.`}
                </p>
              </div>
            </div>
          )}

          {groups.map((g) => {
            if (!g.dual) {
              const l = g.log;
              const pk = pokemonOf(l);
              const mvp = mvpOf(pk);
              const own = isMine(l.trainer) ? l : null;
              return (
                <article key={l.id} className={`log-card ${openLog?.id === l.id ? 'is-open' : ''}`}>
                  <div className="log-card-head">
                    <div className="hall-card-info">
                      <div className="hall-card-title">
                        <h2>{l.name}</h2>
                        <span className="hall-status ongoing"><span className="dot" />En curso</span>
                      </div>
                      <div className="hall-chips">
                        <span>{l.trainer}</span>
                        {stats(l, pk)}
                        {mvp && <span className="chip-stat mvp">MVP: {mvp}</span>}
                        <LivesBadge series={l.series} />
                      </div>
                    </div>
                    <div className="hall-card-side">
                      {pk && pk.length > 0 && <TeamStrip items={teamOf(pk)} label={`Equipo de ${l.trainer}`} />}
                      <div className="log-actions">
                        {openBtn(l, 'Abrir bitácora')}
                        <ActionMenu items={menuFor(l, own)} />
                      </div>
                    </div>
                  </div>
                  {panel(l)}
                </article>
              );
            }

            const { ref, sides } = g;
            const b = battles[g.lockeId] || [];
            const [w1, w2] = sides.map((s) => winsOf(b, s.trainer));
            const total = w1 + w2;
            const own = sides.find((s) => s.log && isMine(s.log.trainer))?.log;
            const openSide = sides.find((s) => s.log && openLog?.id === s.log.id);
            return (
              <article key={`d${g.lockeId}`} className={`log-card dual ${openSide ? 'is-open' : ''}`}>
                <div className="dual-head">
                  <div className="hall-card-title">
                    <h2>{ref.locke_name}</h2>
                    <span className="hall-status ongoing"><span className="dot" />En curso</span>
                    <span className="hall-status duo">Duallocke</span>
                  </div>
                  <ActionMenu items={menuFor(ref, own)} />
                </div>
                <div className="dual-body">
                  {sides.map((s, i) => {
                    const pk = s.log ? pokemonOf(s.log) : null;
                    return (
                      <div key={s.trainer} className={`dual-side ${i ? 'right' : 'left'}`}>
                        <div className="dual-name">
                          <span className="owner-avatar big" style={{ background: colorOf(s.trainer) }}>{s.trainer[0]?.toUpperCase()}</span>
                          <strong>{s.trainer}</strong>
                        </div>
                        {s.log ? (
                          <>
                            <div className="hall-chips">
                              {stats(s.log, pk)}
                              <LivesBadge series={s.log.series} />
                            </div>
                            {pk && pk.length > 0 && <TeamStrip items={teamOf(pk)} label={`Equipo de ${s.trainer}`} />}
                            {openBtn(s.log, isMine(s.trainer) ? 'Abrir mi bitácora' : `Ver bitácora de ${s.trainer}`)}
                          </>
                        ) : (
                          <p className="muted">Aún no crea su bitácora.</p>
                        )}
                      </div>
                    );
                  })}
                  <div className="dual-score">
                    <span className="dual-score-label">Combates</span>
                    <div className="dual-score-nums">
                      <span style={{ color: colorOf(sides[0].trainer) }}>{w1}</span>
                      <small>VS</small>
                      <span style={{ color: colorOf(sides[1].trainer) }}>{w2}</span>
                    </div>
                    <div className="dual-bar" style={{ background: colorOf(sides[1].trainer) }}>
                      <span style={{ width: `${total ? (w1 / total) * 100 : 50}%`, background: colorOf(sides[0].trainer) }} />
                    </div>
                  </div>
                </div>
                {openSide && panel(openSide.log)}
              </article>
            );
          })}
        </div>
      </main>

      {logModal && (
        <Modal title="Nueva bitácora" onClose={() => setLogModal(false)}>
          <ScoreLogForm lockes={activeLockes.filter((l) => isMine(l.trainer, l.trainer2))} me={myName()} logs={logs} onSave={saveLog} onCancel={() => setLogModal(false)} />
        </Modal>
      )}

      {pokeModal && (
        <Modal
          title={pokeModal.data ? 'Editar ficha' : 'Añadir Pokémon'}
          onClose={() => setPokeModal(null)}
        >
          <ScorePokemonForm
            initial={pokeModal.data}
            frozen={!!pokeModal.data?.is_dead}
            pokemonTypes={pokemonTypes}
            onSave={savePokemon}
            onCancel={() => setPokeModal(null)}
            onDelete={pokeModal.data ? removePokemon : null}
          />
        </Modal>
      )}

      {evolveModal && (
        <Modal title="Evolucionar" onClose={() => setEvolveModal(null)}>
          <EvolveForm
            pokemon={evolveModal}
            pokemonTypes={pokemonTypes}
            onSave={saveEvolution}
            onCancel={() => setEvolveModal(null)}
          />
        </Modal>
      )}
    </>
  );
}