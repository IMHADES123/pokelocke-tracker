import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getLockeTypes, getLockesFull, createLockeType } from '../api';
import useOnSync from '../useOnSync';
import { lockeTypeColor } from '../logUtils';
import Navbar from '../components/Navbar';
import ChampionCard from '../components/ChampionCard';
import LivesBadge from '../components/LivesBadge';
import Modal from '../components/Modal';
import LockeTypeForm from '../components/LockeTypeForm';
import OwnerFilter, { passes } from '../components/OwnerFilter';
import Icon from '../components/Icon';
import TeamStrip from '../components/TeamStrip';

const STATUS = {
  ganado: { label: 'Ganado', cls: 'won' },
  perdido: { label: 'Perdido', cls: 'lost' },
  en_curso: { label: 'En curso', cls: 'ongoing' },
};
// Pokémon simpático para los estados vacíos (Froakie)
const EMPTY_IMG = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/656.png';
const byPosition = (a, b) => (a.position ?? 99) - (b.position ?? 99) || a.id - b.id;

function LockeCard({ locke, focus }) {
  const won = locke.status === 'ganado';
  const lost = locke.status === 'perdido';
  // Todo aparece plegado (salvo el que se pidió desde el Historial); un locke perdido no tiene campeones que mostrar
  const [open, setOpen] = useState(!!focus && !lost);
  const ref = useRef(null);
  useEffect(() => {
    if (focus) setTimeout(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 200);
  }, [focus]);
  const [spin, setSpin] = useState(0);
  const status = STATUS[locke.status] || STATUS.en_curso;
  // En un Duallocke cada entrenador tiene su propio Hall de la Fama
  const halls = [locke.trainer, locke.trainer2].filter(Boolean).map((t) => ({
    trainer: t,
    champions: locke.champions
      .filter((c) => (c.trainer || locke.trainer).toLowerCase() === t.toLowerCase())
      .sort(byPosition),
  }));
  const dual = halls.length > 1;
  const toggle = () => { setOpen(!open); setSpin(spin + 1); };

  return (
    <article ref={ref} className={`hall-card ${status.cls}${focus ? ' focus' : ''}`}>
      <div className="hall-card-head">
        <div className="hall-card-info">
          <div className="hall-card-title">
            <h2>{locke.name}</h2>
            <span className={`hall-status ${status.cls}`}>
              {won ? <Icon name="trophy" size={13} strokeWidth={2.5} />
                : lost ? <span aria-hidden="true">💀</span> : <span className="dot" />}
              {status.label}
            </span>
          </div>
          <div className="hall-chips">
            <span>{dual ? `Entrenadores: ${locke.trainer} y ${locke.trainer2}` : `Entrenador: ${locke.trainer}`}</span>
            <span>Dificultad: {locke.difficulty || '—'}</span>
            <span className={`rules ${locke.rules ? '' : 'none'}`} title={locke.rules || ''}>
              {locke.rules || 'Sin reglas extra'}
            </span>
            <LivesBadge series={locke.series} />
            <LivesBadge series={locke.series2} />
          </div>
        </div>

        <div className="hall-card-side">
          {lost ? (
            <div className="lost-strip" aria-label="Locke perdido, sin campeones">
              <div className="team-strip">
                {Array.from({ length: 6 }, (_, i) => (
                  <span key={i} className="team-slot skull" aria-hidden="true">💀</span>
                ))}
              </div>
              <span className="lost-caption">Sin campeones</span>
            </div>
          ) : (
            <>
              <div className="team-strips">
                {halls.map((h) => (
                  <div key={h.trainer} className="team-row">
                    {dual && <span className="team-owner">{h.trainer}</span>}
                    <TeamStrip items={h.champions} label={`Equipo de ${h.trainer}`} fill />
                  </div>
                ))}
              </div>
              <button type="button" className={`ball-btn ${won ? '' : 'light'}`} aria-expanded={open} onClick={toggle}>
                <span key={spin} className={`btn-ball ${spin ? 'spin' : ''}`} aria-hidden="true" />
                {open ? 'Ocultar campeones' : 'Ver campeones'}
              </button>
            </>
          )}
        </div>
      </div>

      {open && !lost && (
        <div className="hall-card-body">
          {halls.map(({ trainer, champions }) => (
            <div key={trainer} className="hall-team">
              <h3>Equipo campeón de {trainer}</h3>
              {champions.length > 0 ? (
                <div className="grid champ-grid">
                  {champions.map((c, i) => <ChampionCard key={c.id} champion={c} delay={i * 0.1} />)}
                </div>
              ) : (
                <div className="hall-empty">
                  <img src={EMPTY_IMG} alt="" loading="lazy" />
                  <div>
                    <strong>Aún no hay campeones</strong>
                    <p className="muted">
                      {locke.status === 'en_curso'
                        ? '¡La liga te espera! Cuando ganes, elige tu equipo en Administrar y aparecerá aquí.'
                        : 'Este locke no tiene campeones registrados.'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </article>
  );
}

export default function Mostrar() {
  const [lockeTypes, setLockeTypes] = useState([]);
  const [activeTypeId, setActiveTypeId] = useState(null);
  const [lockes, setLockes] = useState([]);
  const [error, setError] = useState('');
  const [owner, setOwner] = useState('all');
  // Desde el Historial: /?type=<tipo>&locke=<id> abre ese locke
  const [params] = useSearchParams();
  const focusId = Number(params.get('locke')) || null;
  const wantType = useRef(Number(params.get('type')));

  useEffect(() => {
    getLockeTypes()
      .then((t) => {
        setLockeTypes(t);
        const want = wantType.current;
        if (t.length) setActiveTypeId(t.some((x) => x.id === want) ? want : t[0].id);
      })
      .catch((e) => setError(e.message));
  }, []);

  // Al subir cambios hechos sin conexión o llegar datos nuevos, se vuelve a cargar
  const [reload, setReload] = useState(0);
  useOnSync(() => setReload((n) => n + 1));

  // Un solo endpoint devuelve todos los lockes del tipo con sus campeones
  useEffect(() => {
    if (!activeTypeId) return;
    let cancelled = false;
    getLockesFull(activeTypeId)
      .then((full) => { if (!cancelled) setLockes(full); })
      .catch((e) => setError(e.message));
    return () => { cancelled = true; };
  }, [activeTypeId, reload]);

  const [typeModal, setTypeModal] = useState(false);

  const saveType = async (data) => {
    try {
      const t = await createLockeType(data);
      setLockeTypes((prev) => [...prev, t]);
      setActiveTypeId(t.id);
      setTypeModal(false);
      setError('');
    } catch (e) {
      setError(e.message);
    }
  };

  const shown = lockes.filter((l) => passes(owner, l.trainer, l.trainer2));
  // Ganados primero, luego en curso y al final perdidos
  const ORDER = { ganado: 0, en_curso: 1, perdido: 2 };
  const sorted = [...shown].sort((a, b) => (ORDER[a.status] ?? 1) - (ORDER[b.status] ?? 1));
  const count = (s) => shown.filter((l) => l.status === s).length;
  const champs = shown.reduce((n, l) => n + l.champions.length, 0);

  return (
    <>
      <Navbar />

      <section className="hall-hero">
        <span className="hall-spark s1" aria-hidden="true" />
        <span className="hall-spark s2" aria-hidden="true" />
        <span className="hall-spark s3" aria-hidden="true" />
        <span className="hall-trophy"><Icon name="trophy" size={30} /></span>
        <h1>Salón de la Fama</h1>
        <p>Los equipos que llegaron hasta el final. Cada locke ganado deja aquí a sus campeones.</p>
        <div className="hall-counts">
          <span className="won">{count('ganado')} {count('ganado') === 1 ? 'ganado' : 'ganados'}</span>
          <span className="ongoing">{count('en_curso')} en curso</span>
          {count('perdido') > 0 && <span className="lost">{count('perdido')} {count('perdido') === 1 ? 'perdido' : 'perdidos'}</span>}
          <span className="gold">{champs} {champs === 1 ? 'campeón' : 'campeones'}</span>
        </div>
      </section>

      <div className="hall-filters">
        <OwnerFilter value={owner} onChange={setOwner} />
        <div className="type-chips" role="group" aria-label="Tipo de locke">
          <span className="type-chips-label">Tipo de locke</span>
          {lockeTypes.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`chip typed ${t.id === activeTypeId ? 'active' : ''}`}
              style={{ '--tc': lockeTypeColor(t.name) }}
              aria-pressed={t.id === activeTypeId}
              onClick={() => setActiveTypeId(t.id)}
            >
              {t.name}
            </button>
          ))}
          <button type="button" className="chip add" onClick={() => setTypeModal(true)}>+ Nuevo tipo</button>
        </div>
      </div>

      {error && <p className="error">⚠ {error}</p>}

      <main className="hall-list">
        {sorted.length === 0 && !error && (
          <div className="hall-empty big">
            <img src={EMPTY_IMG} alt="" loading="lazy" />
            <div>
              <strong>No hay lockes de este tipo todavía</strong>
              <p className="muted">Créalos en “Administrar” y aparecerán aquí.</p>
            </div>
          </div>
        )}
        {sorted.map((locke) => <LockeCard key={locke.id} locke={locke} focus={locke.id === focusId} />)}
      </main>

      {typeModal && (
        <Modal title="Nuevo tipo de locke" onClose={() => setTypeModal(false)}>
          <LockeTypeForm onSave={saveType} onCancel={() => setTypeModal(false)} />
        </Modal>
      )}
    </>
  );
}
