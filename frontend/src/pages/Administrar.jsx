import { useEffect, useState } from 'react';
import * as api from '../api';
import useOnSync from '../useOnSync';
import Navbar from '../components/Navbar';
import Modal from '../components/Modal';
import LockeForm from '../components/LockeForm';
import ChampionForm from '../components/ChampionForm';
import LivesBadge from '../components/LivesBadge';
import OwnerFilter, { passes } from '../components/OwnerFilter';
import { isMine, myName } from '../session';
import ZoomImage from '../components/ZoomImage';

const STATUS_LABEL = { ganado: 'Ganado', perdido: 'Perdido', en_curso: 'En curso' };
const MAX_CHAMPIONS = 6; // por entrenador

const trainersOf = (l) => [l.trainer, l.trainer2].filter(Boolean);
const champsOf = (l, t) =>
  l.champions.filter((c) => (c.trainer || l.trainer).toLowerCase() === t.toLowerCase());

export default function Administrar() {
  const [lockeTypes, setLockeTypes] = useState([]);
  const [pokemonTypes, setPokemonTypes] = useState([]);
  const [natures, setNatures] = useState([]);
  const [lockes, setLockes] = useState([]);
  const [series, setSeries] = useState([]);
  const [selected, setSelected] = useState(null); // locke desplegado con sus campeones
  const [lockeModal, setLockeModal] = useState(null);
  const [champModal, setChampModal] = useState(null);
  const [logPokemon, setLogPokemon] = useState(null); // Pokémon de tu bitácora del locke (null = cargando)
  const [error, setError] = useState('');
  const [owner, setOwner] = useState('all');

  const fail = (e) => setError(e.message);
  const loadLockes = () => api.getLockes().then(setLockes).catch(fail);
  const loadSeries = () => api.getSeries().then(setSeries).catch(fail);
  const loadSelected = (id) => api.getLocke(id).then(setSelected).catch(fail);

  useOnSync(() => { loadLockes(); loadSeries(); });

  useEffect(() => {
    Promise.all([
      api.getLockeTypes(), api.getPokemonTypes(), api.getNatures(),
      api.getLockes(), api.getSeries(),
    ])
      .then(([lt, pt, n, l, s]) => {
        setLockeTypes(lt); setPokemonTypes(pt); setNatures(n); setLockes(l); setSeries(s);
      })
      .catch(fail);
  }, []);

  // Desplegar / comprimir un locke
  const toggle = (id) => {
    if (selected?.id === id) setSelected(null);
    else loadSelected(id);
  };

  // ---- Lockes ----
  const saveLocke = async (form) => {
    try {
      const { new_series, ...data } = form;
      if (new_series) {
        const created = await api.createSeries({
          name: new_series.name,
          start_lives: new_series.start_lives,
          trainer: data.trainer,
          locke_type_id: data.locke_type_id,
        });
        data.series_id = created.id;
      }
      if (lockeModal.data) await api.updateLocke(lockeModal.data.id, data);
      else await api.createLocke(data);
      setLockeModal(null);
      setError('');
      await Promise.all([loadLockes(), loadSeries()]);
      if (selected) loadSelected(selected.id);
    } catch (e) { fail(e); }
  };

  const removeLocke = async (l) => {
    if (!window.confirm(`¿Eliminar "${l.name}" y todos sus campeones?`)) return;
    try {
      await api.deleteLocke(l.id);
      if (selected?.id === l.id) setSelected(null);
      loadLockes();
      loadSeries();
    } catch (e) { fail(e); }
  };

  // ---- Campeones ----
  const saveChampion = async (form) => {
    try {
      if (champModal.data) await api.updateChampion(selected.id, champModal.data.id, form);
      else await api.addChampion(selected.id, form);
      setChampModal(null);
      loadSelected(selected.id);
    } catch (e) { fail(e); }
  };

  // Al añadir un campeón: trae los Pokémon (vivos y muertos) de tu bitácora en ese locke
  const openNewChampion = async (t) => {
    setLogPokemon(null);
    setChampModal({ data: null, trainer: t });
    try {
      const me = myName().toLowerCase();
      const logs = await api.getScoreLogs();
      const log = logs.find((g) => g.locke_id === selected.id && (g.trainer || '').toLowerCase() === me);
      setLogPokemon(log ? (await api.getScoreLog(log.id)).pokemon : []);
    } catch {
      setLogPokemon([]);
    }
  };

  const removeChampion = async (c) => {
    if (!window.confirm(`¿Eliminar a ${c.nickname} (${c.species})?`)) return;
    try {
      await api.deleteChampion(selected.id, c.id);
      loadSelected(selected.id);
    } catch (e) { fail(e); }
  };

  const shown = lockes.filter((l) => passes(owner, l.trainer, l.trainer2));

  return (
    <>
      <Navbar />
      <main className="content">
        <div className="admin-title">
          <h2>Administrar lockes</h2>
          <button className="btn-primary" onClick={() => setLockeModal({ data: null })}>
            + Nuevo locke
          </button>
        </div>
        <OwnerFilter value={owner} onChange={setOwner} />
        {error && <p className="error" style={{ padding: 0 }}>⚠ {error}</p>}

        <div className="admin-list">
          {shown.length === 0 && <p className="muted">Aún no hay lockes aquí.</p>}

          {shown.map((l) => {
            const isOpen = selected?.id === l.id;
            const mine = isMine(l.trainer, l.trainer2);
            return (
              <div key={l.id} className={`admin-block ${isOpen ? 'selected' : ''}`}>
                <div className="admin-item-row">
                  <div>
                    <strong>{l.name}</strong>
                    <p className="muted">
                      {l.locke_type} · {STATUS_LABEL[l.status]} ·{' '}
                      {l.trainer2 ? `Entrenadores: ${l.trainer} y ${l.trainer2}` : `Entrenador: ${l.trainer}`}
                    </p>
                    <LivesBadge series={l.series} />
                    <LivesBadge series={l.series2} />
                  </div>
                  <div className="admin-actions">
                    {mine && (
                      <>
                        <button className="btn-ghost" onClick={() => setLockeModal({ data: l })}>Editar</button>
                        <button className="btn-danger" onClick={() => removeLocke(l)}>Eliminar</button>
                      </>
                    )}
                    <button className="toggle-btn" onClick={() => toggle(l.id)}>
                      Campeones {isOpen ? '▲' : '▼'}
                    </button>
                  </div>
                </div>

                {isOpen && selected && trainersOf(selected).map((t) => {
                  const champs = champsOf(selected, t);
                  const dual = trainersOf(selected).length > 1;
                  return (
                    <div key={t} className="admin-panel">
                      <div className="admin-panel-head">
                        <span className="muted">
                          {dual ? `Hall de la Fama de ${t}` : 'Campeones'} ({champs.length}/{MAX_CHAMPIONS})
                        </span>
                        {isMine(t) && (
                          <button
                            className="btn-primary"
                            disabled={champs.length >= MAX_CHAMPIONS}
                            onClick={() => openNewChampion(t)}
                          >
                            + Añadir campeón
                          </button>
                        )}
                      </div>

                      {champs.length === 0 && (
                        <p className="muted">
                          {dual ? `${t} todavía no tiene campeones.` : 'Este locke todavía no tiene campeones.'}
                        </p>
                      )}

                      {champs.map((c) => (
                        <div key={c.id} className="admin-item">
                          <div className="admin-champ">
                            {c.image_url && (
                              <ZoomImage src={c.image_url} alt={c.species} caption={`${c.nickname} (${c.species})`} loading="lazy" />
                            )}
                            <div>
                              <strong>{c.position ? `#${c.position} ` : ''}{c.nickname}</strong>
                              <p className="muted">{c.species}</p>
                            </div>
                          </div>
                          {isMine(c.trainer || selected.trainer) && (
                            <div className="admin-actions">
                              <button className="btn-ghost" onClick={() => setChampModal({ data: c })}>Editar</button>
                              <button className="btn-danger" onClick={() => removeChampion(c)}>Eliminar</button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </main>

      {lockeModal && (
        <Modal
          title={lockeModal.data ? 'Editar locke' : 'Nuevo locke'}
          onClose={() => setLockeModal(null)}
        >
          <LockeForm
            initial={lockeModal.data}
            lockeTypes={lockeTypes}
            series={series}
            onSave={saveLocke}
            onCancel={() => setLockeModal(null)}
          />
        </Modal>
      )}

      {champModal && (
        <Modal
          title={champModal.data ? 'Editar campeón' : 'Añadir campeón'}
          onClose={() => setChampModal(null)}
        >
          <ChampionForm
            initial={champModal.data}
            pokemonTypes={pokemonTypes}
            natures={natures}
            trainers={[myName()]}
            defaultTrainer={myName()}
            logPokemon={champModal.data ? undefined : logPokemon}
            taken={champsOf(selected, myName())}
            onSave={saveChampion}
            onCancel={() => setChampModal(null)}
          />
        </Modal>
      )}
    </>
  );
}