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
import OwnerFilter, { passes } from '../components/OwnerFilter';
import { isMine, myName } from '../session';
import useOnSync from '../useOnSync';
import useFocusPokemon from '../useFocusPokemon';

const MAX_LOGS = 5; // bitácoras en curso por entrenador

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

  const fail = (e) => setError(e.message);
  const loadLogs = () =>
    api.getScoreLogs()
      .then((all) => {
        setLogs(all);
        // Guarda en el dispositivo las bitácoras en curso para poder usarlas sin conexión
        all.filter((l) => l.locke_status === 'en_curso')
          .forEach((l) => api.getScoreLog(l.id).catch(() => {}));
      })
      .catch(fail);
  const loadLog = (id) => api.getScoreLog(id).then(setOpenLog).catch(fail);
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
  const activeLogs = allActive.filter((l) => passes(owner, l.trainer));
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

  return (
    <>
      <Navbar />
      <main className="content">
        <div className="admin-title">
          <h2>
            Bitácoras de puntuación{' '}
            <span className="muted">
              ({Object.entries(perTrainer).map(([t, n]) => `${t} ${n}/${MAX_LOGS}`).join(' · ') || `0/${MAX_LOGS}`} en curso)
            </span>
          </h2>
          <button
            className="btn-primary"
            onClick={() => { loadActiveLockes(); setLogModal(true); }}
          >
            + Nueva bitácora
          </button>
        </div>
        <OwnerFilter value={owner} onChange={setOwner} />
        {error && <p className="error" style={{ padding: 0 }}>⚠ {error}</p>}

        <div className="admin-list">
          {activeLogs.length === 0 && (
            <p className="muted">
              {owner === 'all' || isMine(owner)
                ? 'No tienes bitácoras en curso. Crea una nueva o revisa el Historial.'
                : `${owner} no tiene bitácoras en curso.`}
            </p>
          )}

          {activeLogs.map((l) => {
            const isOpen = openLog?.id === l.id;
            const mine = isMine(l.trainer);
            // El locke se puede cerrar si juegas en él (en un Duallocke, cualquiera de los dos)
            const canClose = isMine(l.locke_trainer, l.trainer2);
            return (
              <div key={l.id} className={`admin-block ${isOpen ? 'selected' : ''}`}>
                <div className="admin-item-row">
                  <div>
                    <strong>{l.name}</strong>
                    <p className="muted">
                      Locke: {l.locke_name} · Entrenador: {l.trainer} · En curso ·{' '}
                      {l.total - l.dead} vivos · {l.dead} muertos
                    </p>
                    <LivesBadge series={l.series} />
                  </div>
                  <div className="admin-actions">
                    {canClose && (
                      <>
                        <button className="btn-revive" onClick={() => finishLocke(l, 'ganado')}>🏆 Se ganó</button>
                        <button className="btn-danger" onClick={() => finishLocke(l, 'perdido')}>💀 Se perdió</button>
                      </>
                    )}
                    {mine && <button className="btn-danger" onClick={() => removeLog(l)}>Eliminar</button>}
                    <button className="toggle-btn" onClick={() => toggle(l.id)}>
                      Pokémon {isOpen ? '▲' : '▼'}
                    </button>
                  </div>
                </div>

                {isOpen && openLog && (
                  <div className="admin-panel">
                    <div className="admin-panel-head">
                      <span className="muted">Equipo de la bitácora</span>
                      {mine && (
                        <button className="btn-primary" onClick={() => setPokeModal({ data: null })}>
                          + Añadir Pokémon
                        </button>
                      )}
                    </div>

                    {openLog.trainer2 && <DuelBattles lockeId={openLog.locke_id} />}

                    <h4 className="score-section">Vivos ({alive.length})</h4>
                    <PokemonList
                      items={alive}
                      focusId={focus}
                      empty="No hay Pokémon vivos."
                      render={renderCard}
                    />

                    <h4 className="score-section">💀 Muertos ({dead.length})</h4>
                    <PokemonList
                      items={dead}
                      focusId={focus}
                      empty="Nadie ha muerto todavía."
                      render={renderCard}
                    />
                  </div>
                )}
              </div>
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