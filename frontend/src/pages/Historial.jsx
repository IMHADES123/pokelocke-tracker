import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as api from '../api';
import Navbar from '../components/Navbar';
import Modal from '../components/Modal';
import ScoreCard from '../components/ScoreCard';
import ScorePokemonForm from '../components/ScorePokemonForm';
import EvolveForm from '../components/EvolveForm';
import PokemonList from '../components/PokemonList';
import LivesBadge from '../components/LivesBadge';
import DuelBattles from '../components/DuelBattles';
import TeamStrip from '../components/TeamStrip';
import Podium from '../components/LogPodium';
import OwnerFilter, { passes } from '../components/OwnerFilter';
import { isMine } from '../session';
import useFocusPokemon from '../useFocusPokemon';
import useOnSync from '../useOnSync';
import { teamOf, mvpOf, byScore } from '../logUtils';
import './Historial.css';

const noop = () => { };
const RESULTS = [
  { key: 'all', label: 'Todos' },
  { key: 'ganado', label: '🏆 Ganados' },
  { key: 'perdido', label: '💀 Perdidos' },
];
const SORTS = [
  { key: 'recent', label: 'Más reciente' },
  { key: 'old', label: 'Más antiguo' },
  { key: 'dead', label: 'Más muertes' },
  { key: 'alive', label: 'Más vivos' },
];
const TYPE_COLORS = ['#3b82f6', '#a855f7', '#f97316', '#14b8a6', '#ec4899', '#eab308', '#22c55e', '#ef4444'];
const typeColor = (name = '') => TYPE_COLORS[[...name].reduce((h, c) => h + c.charCodeAt(0), 0) % TYPE_COLORS.length];
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('es-MX', { month: 'short', year: 'numeric' }) : '');
const alive = (l) => l.total - l.dead;
const partnerOf = (l) => (norm(l.trainer) === norm(l.locke_trainer) ? l.trainer2 : l.locke_trainer);

function Summary({ logs }) {
  const won = logs.filter((l) => l.locke_status === 'ganado').length;
  const lost = logs.length - won;
  const pct = logs.length ? Math.round((won / logs.length) * 100) : 0;
  const fallen = logs.reduce((n, l) => n + l.dead, 0);
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <div className="hx-summary">
      <div className="hx-tile"><strong>{logs.length}</strong><span>📚 Terminados</span></div>
      <div className="hx-tile won"><strong>{won}</strong><span>🏆 Ganados</span></div>
      <div className="hx-tile lost"><strong>{lost}</strong><span>💀 Perdidos</span></div>
      <div className="hx-tile ring">
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r={r} className="hx-ring-track" />
          <circle cx="32" cy="32" r={r} className="hx-ring-fill" strokeDasharray={`${(c * pct) / 100} ${c}`} transform="rotate(-90 32 32)" />
        </svg>
        <div><strong>{pct}%</strong><span>🎯 Victoria</span></div>
      </div>
      <div className="hx-tile grave"><strong>{fallen}</strong><span>🪦 Caídos</span></div>
    </div>
  );
}

// Los lockes en orden, de más viejo a más nuevo, con la racha actual
function Timeline({ logs, onPick }) {
  if (logs.length < 2) return null;
  const list = [...logs].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  const last = list[list.length - 1].locke_status;
  let streak = 0;
  for (let i = list.length - 1; i >= 0 && list[i].locke_status === last; i--) streak++;
  return (
    <section className="hx-timeline">
      <div className="hx-timeline-head">
        <h3>Línea de tiempo</h3>
        <span className={`hx-streak ${last}`}>Racha: {streak} {last === 'ganado' ? '🏆' : '💀'}</span>
      </div>
      <div className="hx-track">
        {list.map((l) => (
          <button key={l.id} className={`hx-dot ${l.locke_status}`} onClick={() => onPick(l.id)}
            title={`${l.name} · ${l.locke_status === 'ganado' ? 'Ganado' : 'Perdido'} · ${fmtDate(l.created_at)}`}>
            <span aria-hidden="true">{l.locke_status === 'ganado' ? '🏆' : '💀'}</span>
            <small>{fmtDate(l.created_at)}</small>
          </button>
        ))}
      </div>
    </section>
  );
}

function SurvivalBar({ l }) {
  const a = alive(l);
  const pctAlive = l.total ? (a / l.total) * 100 : 0;
  const brutal = l.dead >= Math.max(10, a * 3);
  return (
    <div className="hx-surv">
      <div className="hx-surv-bar" role="img" aria-label={`${a} vivos y ${l.dead} caídos`}>
        <span className="a" style={{ width: `${pctAlive}%` }} />
        <span className="d" style={{ width: `${100 - pctAlive}%` }} />
      </div>
      <span className="hx-surv-txt">
        <b className="a">{a} vivos</b> · <b className="d">{l.dead} caídos</b>{brutal && ' 😱'}
      </span>
    </div>
  );
}

export default function Historial() {
  const [logs, setLogs] = useState([]);
  const [details, setDetails] = useState({}); // id → bitácora completa
  const [openLog, setOpenLog] = useState(null);
  const [error, setError] = useState('');
  const [owner, setOwner] = useState('all');
  const [result, setResult] = useState('all');
  const [type, setType] = useState('');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('recent');
  const [pokemonTypes, setPokemonTypes] = useState([]);
  const [pokeModal, setPokeModal] = useState(null); // pokemon a editar
  const [evolveModal, setEvolveModal] = useState(null); // pokemon a evolucionar

  const fail = (e) => setError(e.message);
  const loadLog = (id) => api.getScoreLog(id).then((log) => {
    setOpenLog(log);
    setDetails((d) => ({ ...d, [id]: log }));
  }).catch(fail);
  const focus = useFocusPokemon(openLog, loadLog); // al llegar desde Leyendas o Series

  const load = () => api.getScoreLogs()
    .then((all) => {
      const done = all.filter((x) => x.locke_status !== 'en_curso');
      setLogs(done);
      // Cada bitácora completa para ver su equipo en la tarjeta
      done.forEach((l) => api.getScoreLog(l.id)
        .then((log) => setDetails((d) => ({ ...d, [l.id]: log })))
        .catch(() => {}));
    })
    .catch(fail);

  useOnSync(load);
  useEffect(() => {
    load();
    api.getPokemonTypes().then(setPokemonTypes).catch(fail);
  }, []);

  const open = (id) => {
    if (openLog?.id === id) return setOpenLog(null);
    if (details[id]) setOpenLog(details[id]);
    loadLog(id);
  };
  const jumpTo = (id) => {
    if (openLog?.id !== id) open(id);
    setTimeout(() => document.getElementById(`hx-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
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

  const mine = logs.filter((l) => passes(owner, l.trainer));
  const types = [...new Set(mine.map((l) => l.locke_type).filter(Boolean))].sort();
  const needle = norm(q.trim());
  const shown = mine
    .filter((l) => result === 'all' || l.locke_status === result)
    .filter((l) => !type || l.locke_type === type)
    .filter((l) => !needle || [l.name, l.locke_name, l.game, l.locke_type].some((x) => norm(x).includes(needle)))
    .sort((a, b) => {
      if (sort === 'dead') return b.dead - a.dead;
      if (sort === 'alive') return alive(b) - alive(a);
      const d = new Date(b.created_at) - new Date(a.created_at);
      return sort === 'old' ? -d : d;
    });

  const renderCard = (p) => (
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
  );

  const renderPanel = () => {
    const pk = openLog.pokemon || [];
    const living = pk.filter((p) => !p.is_dead).sort(byScore);
    const dead = pk.filter((p) => p.is_dead);
    const mvp = mvpOf(pk, { anyone: true });
    return (
      <div className="hx-panel">
        <div className="hx-panel-tiles">
          <div className="hx-ptile a"><strong>{living.length}</strong><span>Vivos</span></div>
          <div className="hx-ptile d"><strong>{dead.length}</strong><span>Caídos</span></div>
          {mvp && (
            <div className="hx-ptile mvp">
              {mvp.image_url && <img src={mvp.image_url} alt="" />}
              <div><strong>{mvp.nickname}</strong><span>⭐ MVP · {Number(mvp.score)} pts</span></div>
            </div>
          )}
        </div>
        <Podium pokemon={pk} anyone />
        <h4 className="score-section">Sobrevivientes · {living.length}</h4>
        <PokemonList items={living} focusId={focus} empty="Nadie sobrevivió." render={renderCard} />
        <details className="graveyard" open={dead.some((p) => p.id === focus) || undefined}>
          <summary>
            <span className="grave-sprites" aria-hidden="true">
              {dead.slice(0, 3).map((p) => p.image_url && <img key={p.id} src={p.image_url} alt="" />)}
            </span>
            Cementerio · {dead.length} Pokémon
          </summary>
          <PokemonList items={dead} focusId={focus} empty="Nadie murió en este locke. 🙌" render={renderCard} />
        </details>
        {openLog.trainer2 && <DuelBattles lockeId={openLog.locke_id} />}
      </div>
    );
  };

  return (
    <>
      <Navbar />
      <main className="content hx-page">
        <section className="hx-hero">
          <span className="hx-hero-icon" aria-hidden="true">📜</span>
          <div>
            <h2>Historial de bitácoras</h2>
            <p>Cada locke terminado, con su equipo, sus caídos y cómo acabó.</p>
          </div>
        </section>

        <OwnerFilter value={owner} onChange={setOwner} />
        {error && <p className="error" style={{ padding: 0 }}>⚠ {error}</p>}

        {mine.length > 0 && <Summary logs={mine} />}
        <Timeline logs={mine} onPick={jumpTo} />

        <div className="hx-filters">
          <div className="hx-pills" role="group" aria-label="Resultado">
            {RESULTS.map((r) => (
              <button key={r.key} className={`${result === r.key ? 'on' : ''} ${r.key}`} onClick={() => setResult(r.key)}>{r.label}</button>
            ))}
          </div>
          {types.length > 1 && (
            <div className="hx-pills" role="group" aria-label="Tipo de locke">
              <button className={!type ? 'on' : ''} onClick={() => setType('')}>Todos los tipos</button>
              {types.map((t) => (
                <button key={t} className={type === t ? 'on' : ''} style={{ '--tc': typeColor(t) }} onClick={() => setType(t)}>{t}</button>
              ))}
            </div>
          )}
          <div className="hx-tools">
            <input className="hx-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Buscar por nombre o juego…" aria-label="Buscar" />
            <select className="hx-sort" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Ordenar">
              {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </div>
        </div>

        <div className="hx-list">
          {logs.length === 0 && (
            <p className="muted">
              Aún no hay bitácoras finalizadas. Aparecen aquí cuando marcas su locke como Ganado o Perdido.
            </p>
          )}
          {logs.length > 0 && shown.length === 0 && <p className="muted">Nada coincide con esos filtros.</p>}

          {shown.map((l) => {
            const isOpen = openLog?.id === l.id;
            const won = l.locke_status === 'ganado';
            const pk = details[l.id]?.pokemon;
            return (
              <article key={l.id} id={`hx-${l.id}`} className={`hx-card ${won ? 'won' : 'lost'}${isOpen ? ' open' : ''}`}>
                <div className="hx-card-main">
                  <span className="hx-medal" aria-hidden="true">{won ? '🏆' : '💀'}</span>
                  <div className="hx-card-info">
                    <div className="hx-card-title">
                      <h3>{l.name}</h3>
                      <span className={`hx-result ${won ? 'won' : 'lost'}`}>{won ? 'Ganado' : 'Perdido'}</span>
                    </div>
                    <p className="hx-sub">
                      {l.game && <>🎮 {l.game} · </>}👤 {l.trainer}{l.created_at && <> · 📅 {fmtDate(l.created_at)}</>}
                    </p>
                    <div className="hx-chips">
                      {l.locke_type && <span className="hx-type" style={{ '--tc': typeColor(l.locke_type) }}>{l.locke_type}</span>}
                      {l.trainer2 && <span className="hx-type" style={{ '--tc': '#ec4899' }}>👥 Duallocke con {partnerOf(l)}</span>}
                      <LivesBadge series={l.series} />
                    </div>
                    {pk && pk.length > 0 && <TeamStrip items={teamOf(pk)} max={8} label={`Equipo de ${l.trainer}`} />}
                    <SurvivalBar l={l} />
                  </div>
                  <div className="hx-actions">
                    <button className="hx-btn open" onClick={() => open(l.id)} aria-expanded={isOpen}>
                      {isOpen ? 'Cerrar ▲' : 'Abrir ficha ▼'}
                    </button>
                    {won && l.locke_type_id && (
                      <Link className="hx-btn hall" to={`/?type=${l.locke_type_id}&locke=${l.locke_id}`}>🏆 Ver en el Hall</Link>
                    )}
                  </div>
                </div>
                {isOpen && renderPanel()}
              </article>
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
