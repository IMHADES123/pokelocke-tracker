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
import ActionMenu from '../components/ActionMenu';
import TypeBadge from '../components/TypeBadge';
import { useTrainers } from '../components/OwnerFilter';
import { lockeTypeColor, norm } from '../logUtils';
import { useConfirm } from '../components/ConfirmDialog';
import './Administrar.css';

const STATUS = {
  en_curso: { label: 'En curso', icon: '⏳' },
  ganado: { label: 'Ganado', icon: '🏆' },
  perdido: { label: 'Perdido', icon: '💀' },
};
const ORDER = { en_curso: 0, ganado: 1, perdido: 2 };
const FILTERS = [
  { key: 'all', label: 'Todos' },
  { key: 'en_curso', label: '⏳ En curso' },
  { key: 'ganado', label: '🏆 Ganados' },
  { key: 'perdido', label: '💀 Perdidos' },
];
const MEDAL = { 1: '🥇', 2: '🥈', 3: '🥉' };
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
  const [openId, setOpenId] = useState(null); // locke desplegado con sus campeones
  const [lockeModal, setLockeModal] = useState(null);
  const [champModal, setChampModal] = useState(null);
  const [logPokemon, setLogPokemon] = useState(null); // Pokémon de tu bitácora del locke (null = cargando)
  const [error, setError] = useState('');
  const [owner, setOwner] = useState('all');
  const [status, setStatus] = useState('all');
  const [type, setType] = useState('');
  const [q, setQ] = useState('');
  const trainers = useTrainers();
  const [confirmUi, ask] = useConfirm();
  const colorOf = (n) => trainers.find((t) => norm(t.name) === norm(n))?.color || '#3a3a48';
  const selected = lockes.find((l) => l.id === openId) || null;

  const fail = (e) => setError(e.message);
  const loadLockes = () => api.getLockesFull().then(setLockes).catch(fail);
  const loadSeries = () => api.getSeries().then(setSeries).catch(fail);

  useOnSync(() => { loadLockes(); loadSeries(); });

  useEffect(() => {
    Promise.all([
      api.getLockeTypes(), api.getPokemonTypes(), api.getNatures(),
      api.getLockesFull(), api.getSeries(),
    ])
      .then(([lt, pt, n, l, s]) => {
        setLockeTypes(lt); setPokemonTypes(pt); setNatures(n); setLockes(l); setSeries(s);
      })
      .catch(fail);
  }, []);

  // Desplegar / comprimir un locke
  const toggle = (id) => setOpenId(openId === id ? null : id);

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
    } catch (e) { fail(e); }
  };

  const removeLocke = async (l) => {
    const champs = l.champions || [];
    const ok = await ask({
      title: `¿Eliminar "${l.name}"?`,
      subtitle: [l.game, l.locke_type, [l.trainer, l.trainer2].filter(Boolean).join(' y ')].filter(Boolean).join(' · '),
      intro: champs.length ? `Se borra para siempre, con sus ${champs.length} campeones:` : 'Se borra para siempre.',
      team: champs,
      note: <><b>No se puede deshacer.</b> Sus bitácoras, Pokémon{l.trainer2 ? ', combates' : ''} y Hall de la Fama desaparecen, y las Leyendas pierden los puntos de este locke.</>,
      confirmLabel: 'Eliminar locke',
    });
    if (!ok) return;
    try {
      await api.deleteLocke(l.id);
      if (openId === l.id) setOpenId(null);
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
      loadLockes();
    } catch (e) { fail(e); }
  };

  // Al añadir un campeón: trae los Pokémon (vivos y muertos) de tu bitácora en ese locke
  const openNewChampion = async (t, position) => {
    setLogPokemon(null);
    setChampModal({ data: null, trainer: t, position });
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
    const ok = await ask({
      title: `¿Quitar a ${c.nickname} del Hall de la Fama?`,
      subtitle: `${selected?.name || ''}${c.position ? ` · puesto #${c.position}` : ''}`,
      pokemon: c,
      note: <><b>Solo sale del Hall:</b> su ficha en la bitácora no se borra, pero su leyenda pierde los puntos de campeón de este locke.</>,
      noteTone: 'warn',
      confirmLabel: 'Quitar',
    });
    if (!ok) return;
    try {
      await api.deleteChampion(selected.id, c.id);
      loadLockes();
    } catch (e) { fail(e); }
  };

  const byOwner = lockes.filter((l) => passes(owner, l.trainer, l.trainer2));
  const types = [...new Set(byOwner.map((l) => l.locke_type).filter(Boolean))].sort();
  const needle = norm(q.trim());
  const shown = byOwner
    .filter((l) => status === 'all' || l.status === status)
    .filter((l) => !type || l.locke_type === type)
    .filter((l) => !needle || [l.name, l.game, l.locke_type].some((x) => norm(x).includes(needle)))
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || new Date(b.created_at) - new Date(a.created_at));
  const count = (s) => byOwner.filter((l) => l.status === s).length;
  const champCount = byOwner.reduce((n, l) => n + (l.champions?.length || 0), 0);

  return (
    <>
      <Navbar />
      <main className="content ad-page">
        <section className="ad-hero">
          <span className="ad-hero-icon" aria-hidden="true">🛠️</span>
          <div>
            <h2>Administrar lockes</h2>
            <p>Crea tus lockes, edítalos y arma su Hall de la Fama.</p>
          </div>
          <button className="ad-new" onClick={() => setLockeModal({ data: null })}>
            <span className="btn-ball" aria-hidden="true" /> Nuevo locke
          </button>
        </section>

        <OwnerFilter value={owner} onChange={setOwner} />
        {error && <p className="error" style={{ padding: 0 }}>⚠ {error}</p>}

        <div className="ad-summary">
          <button className={`ad-tile run ${status === 'en_curso' ? 'on' : ''}`} onClick={() => setStatus(status === 'en_curso' ? 'all' : 'en_curso')}>
            <b>{count('en_curso')}</b><span>⏳ En curso</span>
          </button>
          <button className={`ad-tile won ${status === 'ganado' ? 'on' : ''}`} onClick={() => setStatus(status === 'ganado' ? 'all' : 'ganado')}>
            <b>{count('ganado')}</b><span>🏆 Ganados</span>
          </button>
          <button className={`ad-tile lost ${status === 'perdido' ? 'on' : ''}`} onClick={() => setStatus(status === 'perdido' ? 'all' : 'perdido')}>
            <b>{count('perdido')}</b><span>💀 Perdidos</span>
          </button>
          <div className="ad-tile champ"><b>{champCount}</b><span>👑 Campeones</span></div>
        </div>

        <div className="ad-filters">
          <div className="ad-pills" role="group" aria-label="Estado">
            {FILTERS.map((x) => (
              <button key={x.key} className={`${x.key} ${status === x.key ? 'on' : ''}`} onClick={() => setStatus(x.key)}>{x.label}</button>
            ))}
          </div>
          {types.length > 1 && (
            <div className="ad-pills" role="group" aria-label="Tipo de locke">
              <button className={!type ? 'on' : ''} onClick={() => setType('')}>Todos los tipos</button>
              {types.map((t) => (
                <button key={t} className={`typed ${type === t ? 'on' : ''}`} style={{ '--tc': lockeTypeColor(t) }} onClick={() => setType(t)}>{t}</button>
              ))}
            </div>
          )}
          <input className="ad-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Buscar por nombre o juego…" />
        </div>

        <div className="ad-list">
          {shown.length === 0 && (
            <p className="muted">{byOwner.length ? 'Ningún locke coincide con el filtro.' : 'Aún no hay lockes aquí.'}</p>
          )}

          {shown.map((l) => {
            const isOpen = openId === l.id;
            const mine = isMine(l.trainer, l.trainer2);
            const st = STATUS[l.status] || STATUS.en_curso;
            const who = trainersOf(l);
            return (
              <article key={l.id} className={`ad-card st-${l.status} ${isOpen ? 'open' : ''}`}>
                <div className="ad-card-main">
                  <span className="ad-medal" aria-hidden="true">{st.icon}</span>
                  <div className="ad-card-info">
                    <div className="ad-card-title">
                      <h3>{l.name}</h3>
                      <span className="ad-status">{st.label}</span>
                    </div>
                    <div className="ad-chips">
                      {l.locke_type && <span className="ad-type" style={{ '--tc': lockeTypeColor(l.locke_type) }}>{l.locke_type}</span>}
                      {l.game && <span className="ad-chip">🎮 {l.game}</span>}
                      {l.difficulty && <span className="ad-chip">🔥 {l.difficulty}</span>}
                      <LivesBadge series={l.series} />
                      <LivesBadge series={l.series2} />
                    </div>
                    <div className="ad-teams">
                      {who.map((t) => {
                        const champs = champsOf(l, t);
                        return (
                          <div key={t} className="ad-team">
                            <span className="owner-avatar" style={{ background: colorOf(t) }} title={t}>{t[0]?.toUpperCase()}</span>
                            <span className="ad-sprites">
                              {Array.from({ length: MAX_CHAMPIONS }, (_, i) => {
                                const c = champs[i];
                                if (l.status === 'perdido' && !c) return <span key={i} className="ad-slot skull">💀</span>;
                                return c?.image_url
                                  ? (
                                    <span key={i} className={`ad-ball ${c.shiny ? 'shiny' : ''}`} style={{ '--tc': c.type1_color || '#55556a' }}
                                      title={`${c.nickname}${c.shiny ? ' · shiny' : ''}`}>
                                      <img src={c.image_url} alt={c.nickname} loading="lazy" />
                                      {c.shiny && <span className="slot-star" aria-label="Shiny">✦</span>}
                                    </span>
                                  )
                                  : <span key={i} className="ad-slot" />;
                              })}
                            </span>
                            <span className="ad-count">{champs.length}/{MAX_CHAMPIONS}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div className="ad-actions">
                    {mine && <button className="act-btn edit" onClick={() => setLockeModal({ data: l })}>✏️ Editar</button>}
                    <button className={`act-btn champs ${isOpen ? 'on' : ''}`} onClick={() => toggle(l.id)} aria-expanded={isOpen}>
                      👑 Campeones {isOpen ? '▲' : '▼'}
                    </button>
                    {mine && (
                      <ActionMenu items={[{ label: 'Eliminar locke', icon: '🗑️', desc: 'Borra bitácoras, Hall y combates', tone: 'bad', onClick: () => removeLocke(l) }]} />
                    )}
                  </div>
                </div>

                {isOpen && who.map((t) => {
                  const champs = champsOf(l, t);
                  const dual = who.length > 1;
                  const canEdit = isMine(t);
                  // Lugares 1..6: cada campeón en su posición; los que no tienen posición llenan los huecos
                  const slots = Array.from({ length: MAX_CHAMPIONS }, (_, i) => champs.find((c) => c.position === i + 1) || null);
                  champs.filter((c) => !c.position || c.position > MAX_CHAMPIONS).forEach((c) => {
                    const free = slots.indexOf(null);
                    if (free >= 0) slots[free] = c;
                  });
                  return (
                    <div key={t} className="ad-panel" style={{ '--owner': colorOf(t) }}>
                      <div className="ad-panel-head">
                        <span className="owner-avatar" style={{ background: colorOf(t) }}>{t[0]?.toUpperCase()}</span>
                        <strong>{dual ? `Hall de la Fama de ${t}` : 'Hall de la Fama'}</strong>
                        <span className="ad-balls" aria-label={`${champs.length} de ${MAX_CHAMPIONS} campeones`}>
                          {Array.from({ length: MAX_CHAMPIONS }, (_, i) => <span key={i} className={`meter-ball ${i < champs.length ? 'on' : ''}`} />)}
                        </span>
                        <span className="muted">{champs.length}/{MAX_CHAMPIONS}</span>
                      </div>

                      <div className="ad-slots">
                        {slots.map((c, i) => {
                          const pos = i + 1;
                          if (!c) {
                            return canEdit && l.status !== 'perdido' ? (
                              <button key={pos} className="ad-empty" onClick={() => openNewChampion(t, pos)}>
                                <span className="ad-empty-ball" aria-hidden="true">+</span>
                                <small>#{pos} · Añadir</small>
                              </button>
                            ) : (
                              <div key={pos} className="ad-empty off">
                                <span className="ad-empty-ball" aria-hidden="true" />
                                <small>#{pos} · Libre</small>
                              </div>
                            );
                          }
                          const tc = c.shiny ? '#facc15' : c.type1_color || '#555';
                          return (
                            <div key={c.id} className={`ad-champ pos-${c.position || pos}`} style={{ '--tc': tc }}>
                              <span className="ad-pos">{MEDAL[c.position] || `#${c.position || pos}`}</span>
                              {c.shiny && <span className="ad-shiny" title="Shiny">✨</span>}
                              {c.image_url && <ZoomImage src={c.image_url} alt={c.species} caption={`${c.nickname} (${c.species})`} loading="lazy" />}
                              <strong>{c.nickname}</strong>
                              <span className="muted">{c.species}</span>
                              <span className="ad-ctypes">
                                {c.type1 && <TypeBadge name={c.type1} color={c.type1_color} solid />}
                                {c.type2 && <TypeBadge name={c.type2} color={c.type2_color} solid />}
                              </span>
                              {isMine(c.trainer || l.trainer) && (
                                <div className="ad-champ-actions">
                                  <button className="act-btn edit" onClick={() => setChampModal({ data: c })} aria-label={`Editar a ${c.nickname}`}>✏️</button>
                                  <button className="act-btn dead" onClick={() => removeChampion(c)} aria-label={`Eliminar a ${c.nickname}`}>🗑️</button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </article>
            );
          })}
        </div>

        <button className="fab ad-fab" onClick={() => setLockeModal({ data: null })} aria-label="Nuevo locke">
          <span className="btn-ball" aria-hidden="true" /> Locke
        </button>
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
            defaultPosition={champModal.position}
            taken={champsOf(selected, myName())}
            onSave={saveChampion}
            onCancel={() => setChampModal(null)}
          />
        </Modal>
      )}
      {confirmUi}
    </>
  );
}