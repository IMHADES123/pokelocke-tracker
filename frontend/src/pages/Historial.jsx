import { useEffect, useState } from 'react';
import * as api from '../api';
import Navbar from '../components/Navbar';
import Modal from '../components/Modal';
import ScoreCard from '../components/ScoreCard';
import ScorePokemonForm from '../components/ScorePokemonForm';
import EvolveForm from '../components/EvolveForm';
import PokemonList from '../components/PokemonList';
import LivesBadge from '../components/LivesBadge';
import DuelBattles from '../components/DuelBattles';
import OwnerFilter, { passes } from '../components/OwnerFilter';
import { isMine } from '../session';
import useFocusPokemon from '../useFocusPokemon';

const noop = () => { };

export default function Historial() {
  const [logs, setLogs] = useState([]);
  const [openLog, setOpenLog] = useState(null);
  const [error, setError] = useState('');
  const [owner, setOwner] = useState('all');
  const [pokemonTypes, setPokemonTypes] = useState([]);
  const [pokeModal, setPokeModal] = useState(null); // pokemon a editar
  const [evolveModal, setEvolveModal] = useState(null); // pokemon a evolucionar

  const fail = (e) => setError(e.message);
  const loadLog = (id) => api.getScoreLog(id).then(setOpenLog).catch(fail);
  const focus = useFocusPokemon(openLog, loadLog); // al llegar desde Leyendas

  useEffect(() => {
    api.getScoreLogs()
      .then((l) => setLogs(l.filter((x) => x.locke_status !== 'en_curso')))
      .catch(fail);
    api.getPokemonTypes().then(setPokemonTypes).catch(fail);
  }, []);

  const toggle = (id) => {
    if (openLog?.id === id) return setOpenLog(null);
    loadLog(id);
  };

  // En el Historial solo se corrige la ficha (nombre, especie, imagen…) y la evolución:
  // el backend conserva kills, asistencias, MVP y shiny para que no gane puntos
  const savePokemon = async (form) => {
    try {
      await api.updateScorePokemon(pokeModal.id, form);
      setPokeModal(null);
      setError('');
      loadLog(openLog.id);
    } catch (e) {
      fail(e);
      window.alert(e.message);
    }
  };

  const saveEvolution = async (data) => {
    try {
      await api.evolveScorePokemon(evolveModal.id, data);
      setEvolveModal(null);
      loadLog(openLog.id);
    } catch (e) { fail(e); }
  };

  const shown = logs.filter((l) => passes(owner, l.trainer));

  return (
    <>
      <Navbar />
      <main className="content">
        <div className="admin-title">
          <h2>Historial de bitácoras</h2>
        </div>
        <OwnerFilter value={owner} onChange={setOwner} />
        {error && <p className="error" style={{ padding: 0 }}>⚠ {error}</p>}

        <div className="admin-list">
          {shown.length === 0 && (
            <p className="muted">
              Aún no hay bitácoras finalizadas. Aparecen aquí cuando marcas su locke
              como Ganado o Perdido.
            </p>
          )}

          {shown.map((l) => {
            const isOpen = openLog?.id === l.id;
            return (
              <div key={l.id} className={`admin-block ${isOpen ? 'selected' : ''}`}>
                <div className="admin-item-row">
                  <div>
                    <strong>{l.name}</strong>
                    <p className="muted">
                      Locke: {l.locke_name} · Entrenador: {l.trainer} ·{' '}
                      {l.locke_status === 'ganado' ? 'Ganado' : 'Perdido'} ·{' '}
                      {l.total - l.dead} vivos · {l.dead} muertos
                    </p>
                    <LivesBadge series={l.series} />
                  </div>
                  <button className="toggle-btn" onClick={() => toggle(l.id)}>
                    Pokémon {isOpen ? '▲' : '▼'}
                  </button>
                </div>

                {isOpen && (
                  <div className="admin-panel">
                    {openLog.trainer2 && <DuelBattles lockeId={openLog.locke_id} />}
                    <PokemonList
                      items={openLog.pokemon}
                      focusId={focus}
                      empty="Esta bitácora no tiene Pokémon."
                      render={(p) => (
                        <ScoreCard
                          key={p.id}
                          p={p}
                          readOnly={!isMine(openLog.trainer)}
                          closed
                          highlight={p.id === focus}
                          onStat={noop}
                          onEdit={setPokeModal}
                          onDead={noop}
                          onEvolve={setEvolveModal}
                        />
                      )}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </main>

      {pokeModal && (
        <Modal title="Editar ficha" onClose={() => setPokeModal(null)}>
          <ScorePokemonForm
            initial={pokeModal}
            frozen
            pokemonTypes={pokemonTypes}
            onSave={savePokemon}
            onCancel={() => setPokeModal(null)}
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