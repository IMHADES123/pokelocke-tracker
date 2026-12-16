import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as api from '../api';
import Navbar from '../components/Navbar';
import Modal from '../components/Modal';
import LegendForm from '../components/LegendForm';
import LegendImageForm from '../components/LegendImageForm';
import OwnerFilter, { passes, useTrainers } from '../components/OwnerFilter';
import ActionMenu from '../components/ActionMenu';
import { useConfirm } from '../components/ConfirmDialog';
import { isMine } from '../session';
import useOnSync from '../useOnSync';
import ZoomImage from '../components/ZoomImage';
import { TIERS, tierOf, tierRange } from '../rarity';
import TypeBadge from '../components/TypeBadge';
import { lockeTypeColor } from '../logUtils';

const GENDER = {
  M: { symbol: '♂', color: '#4aa3ff' },
  F: { symbol: '♀', color: '#ff5fa2' },
};
const SORTS = [
  { key: 'total', label: 'Puntos', icon: '⭐' },
  { key: 'total_score', label: 'Score', icon: '⚔️' },
  { key: 'shiny_count', label: 'Shiny', icon: '✨' },
];
const MEDALS = ['gold', 'silver', 'bronze'];

const cap = (s) => (s || '').charAt(0).toUpperCase() + (s || '').slice(1);
const low = (s) => (s || '').trim().toLowerCase();

// Nombre con su género y shiny
function Name({ l, as: Tag = 'strong', className }) {
  const g = GENDER[l.gender];
  return (
    <Tag className={className}>
      {l.nickname}
      {g && <span className="lg-gender" style={{ color: g.color }}> {g.symbol}</span>}
      {l.shiny && <span title={`Shiny en ${l.shiny_count} locke(s)`}> ✨</span>}
    </Tag>
  );
}

function Art({ l, zoom }) {
  if (!l.image_url) return <span className="lg-art-empty" aria-hidden="true" />;
  const src = api.imageSrc(l.image_url);
  return zoom
    ? <ZoomImage src={src} alt={l.nickname} className="lg-art" />
    : <img src={src} alt={l.nickname} className="lg-art" loading="lazy" />;
}

// Carta del podio (top 3)
function PodiumCard({ l, place, selected, onSelect, trColor }) {
  const t = tierOf(l.total);
  return (
    <button type="button" className={`lg-podium-item p${place}`} onClick={onSelect} aria-pressed={selected}>
      <div className={`lg-frame tier-${t.index}${selected ? ' sel' : ''}`}>
        <div className="lg-podium-card">
          <span className={`lg-medal ${MEDALS[place - 1]}`}>{place}</span>
          <span className="lg-tier-tag">{t.icon} {t.name}</span>
          <Art l={l} />
          <Name l={l} className="lg-podium-name" />
          <span className="lg-sub">{l.species[0] || cap(l.evo_line)} · <span style={{ color: trColor }}>{l.trainer}</span></span>
          <span className="lg-points">{l.total}<small> pts</small></span>
        </div>
      </div>
      <span className={`lg-step ${MEDALS[place - 1]}`} aria-hidden="true" />
    </button>
  );
}

// Color del tipo principal de la leyenda (para su carta y su panel)
const typeColor = (l) => l.type1_color || '#64748b';

// Carta de las demás leyendas: fondo y borde del tipo del Pokémon; el rango va en la pastilla
function LegendTile({ l, rank, selected, onSelect, trColor }) {
  const t = tierOf(l.total);
  return (
    <button type="button" className="lg-tile-btn" onClick={onSelect} aria-pressed={selected}>
      <div className={`lg-tcard${selected ? ' sel' : ''}`} style={{ '--pc': typeColor(l) }}>
        <div className="lg-tcard-top">
          <span className="lg-rank">#{rank}</span>
          <span className={`lg-tier-tag tier-${t.index}`}>{t.icon} {t.name}</span>
        </div>
        <Art l={l} />
        <div className="lg-tile-info">
          <Name l={l} className="lg-tile-name" />
          <span className="lg-sub">{l.species[0] || cap(l.evo_line)} · <span style={{ color: trColor }}>{l.trainer}</span></span>
          <span className={`lg-bar tier-${t.index}`}><span style={{ width: `${t.pct}%` }} /></span>
        </div>
        <div className="lg-tcard-foot">
          <span className="lg-points">{l.total}<small> pts</small></span>
          {l.type1 && <TypeBadge name={l.type1} color={l.type1_color} solid />}
        </div>
      </div>
    </button>
  );
}

// Una hazaña: ícono y franja del color de su tipo de locke (dorado si fue campeón)
function Feat({ to, icon, color, chip, title, sub, dim }) {
  const body = (
    <>
      <span className="lg-feat-icon" aria-hidden="true">{icon}</span>
      <span className="lg-feat-text">
        <strong>{title}</strong>
        <span>{sub}</span>
      </span>
      {chip && <span className="lg-feat-chip" style={{ '--lc': chip.color }}>{chip.name}</span>}
    </>
  );
  const cls = `lg-feat${dim ? ' dim' : ''}`;
  return (
    <li>
      {to
        ? <Link to={to} className={cls} style={{ '--fc': color }}>{body}</Link>
        : <div className={cls} style={{ '--fc': color }}>{body}</div>}
    </li>
  );
}

// Panel con las hazañas de la leyenda elegida (colores de su tipo)
function LegendPanel({ l, rank, trColor, onEdit, onDelete, onCustomize }) {
  const t = tierOf(l.total);
  const wins = l.halls.filter((h) => h.locke_status === 'ganado').length;
  const mine = isMine(l.trainer);
  const chipOf = (name) => (name ? { name, color: lockeTypeColor(name) } : null);
  return (
    <section
      className={`lg-panel typed tier-${t.index}`}
      style={{ '--pc': typeColor(l) }}
      aria-label={`Hazañas de ${l.nickname}`}
    >
      <div className="lg-panel-art">
        <Art l={l} zoom />
      </div>

      <div className="lg-panel-main">
        <div className="lg-panel-tags">
          <span className="lg-tier-tag big">{t.icon} {t.name} · #{rank}</span>
          {l.type1 && <TypeBadge name={l.type1} color={l.type1_color} solid />}
          {l.type2 && <TypeBadge name={l.type2} color={l.type2_color} solid />}
        </div>
        <Name l={l} as="h2" className="lg-panel-name" />
        <p className="lg-sub">
          Línea de {cap(l.evo_line)}{l.species.length ? ` (${l.species.join(', ')})` : ''} · de{' '}
          <strong style={{ color: trColor }}>{l.trainer}</strong>
          {l.auto ? ' · automática' : ''}
        </p>

        <div className="lg-stats">
          <div className="lg-stat red" title={`Faltan ${l.next_in} de score para el siguiente punto`}>
            <span aria-hidden="true">⚔️</span><strong>{l.total_score}</strong><small>Score · +{l.score_points}</small>
          </div>
          <div className="lg-stat gold">
            <span aria-hidden="true">🏆</span><strong>{wins}</strong><small>Ligas · +{l.win_points}</small>
          </div>
          <div className="lg-stat cyan">
            <span aria-hidden="true">✨</span><strong>{l.shiny_count}</strong><small>Shiny · +{l.shiny_points}</small>
          </div>
          <div className="lg-stat purple">
            <span aria-hidden="true">⭐</span><strong>{l.extra_points > 0 ? '+' : ''}{l.extra_points}</strong><small>Extra</small>
          </div>
        </div>

        <div className="lg-progress">
          <div className="lg-progress-text">
            <span><strong>{l.total}</strong> pts</span>
            <span>{t.next ? `Faltan ${t.toNext} pts para ${t.next.name}` : 'Rango máximo alcanzado'}</span>
          </div>
          <span className="lg-bar big"><span style={{ width: `${t.pct}%` }} /></span>
          <small className="muted">Faltan {l.next_in} de score para el siguiente punto</small>
        </div>

        {l.extra_notes && <blockquote className="lg-quote">“{l.extra_notes}”</blockquote>}

        {mine && (
          <div className="lg-actions">
            <button type="button" className="lg-btn purple" onClick={() => onCustomize(l)}>🎨 Personalizar</button>
            <button type="button" className="lg-btn blue" onClick={() => onEdit(l)}>
              ✏️ {l.auto ? 'Añadir extras' : 'Editar / extras'}
            </button>
            <ActionMenu items={[!l.auto && { label: 'Restablecer', icon: '♻️', desc: 'Quita la ficha manual y los extras', tone: 'bad', onClick: () => onDelete(l) }]} />
          </div>
        )}
      </div>

      <div className="lg-feats">
        <h3>Hazañas</h3>
        {l.runs.length === 0 && l.halls.length === 0 && <p className="muted">Todavía ninguna.</p>}
        <ol className="lg-feat-list">
          {l.halls.map((h) => {
            const won = h.locke_status === 'ganado';
            return (
              <Feat
                key={`h${h.id}`}
                icon="🏆"
                color="#eab308"
                dim={!won}
                chip={chipOf(h.locke_type)}
                title={h.locke_name}
                sub={`Campeón #${h.pos} · ${h.species}${won ? ` · +${h.points}` : ' · locke sin ganar (+0)'}${h.shiny ? ' ✨' : ''}`}
              />
            );
          })}
          {l.runs.map((r) => (
            // Lleva a la bitácora (o al Historial si el locke ya terminó) con el Pokémon resaltado
            <Feat
              key={`r${r.id}`}
              to={`/${r.locke_status === 'en_curso' ? 'bitacoras' : 'historial'}?log=${r.log_id}&p=${r.id}`}
              icon={r.shiny ? '✨' : '📖'}
              color={r.shiny ? '#06b6d4' : r.locke_type ? lockeTypeColor(r.locke_type) : '#3b82f6'}
              chip={chipOf(r.locke_type)}
              title={r.log_name}
              sub={`Bitácora · ${r.species} · ${r.score} de score${r.shiny ? ' · shiny' : ''}`}
            />
          ))}
        </ol>
      </div>
    </section>
  );
}

export default function Leyendas() {
  const [legends, setLegends] = useState([]);
  const [sources, setSources] = useState({ entries: [], trainers: [] });
  const [modal, setModal] = useState(null); // { data: null | legend }
  const [custom, setCustom] = useState(null); // leyenda a la que se le cambia la imagen
  const [error, setError] = useState('');
  const [owner, setOwner] = useState('all');
  const [sort, setSort] = useState('total');
  const [query, setQuery] = useState('');
  const [selKey, setSelKey] = useState(null);
  const panelRef = useRef(null);
  const trainers = useTrainers();
  const [confirmUi, ask] = useConfirm();

  const fail = (e) => setError(e.message);
  const load = () => api.getLegends().then(setLegends).catch(fail);

  useEffect(() => { load(); }, []);
  useOnSync(load); // al subir cambios de bitácoras hechos sin conexión

  const openModal = async (data) => {
    try {
      setSources(await api.getLegendSources());
      setError('');
      setModal({ data });
    } catch (e) { fail(e); }
  };

  const save = async (form) => {
    try {
      // Con id: actualiza la ficha manual. Sin id: crea (o actualiza por clave)
      if (modal.data?.id) await api.updateLegend(modal.data.id, form);
      else await api.createLegend(form);
      setModal(null);
      setError('');
      load();
    } catch (e) { fail(e); }
  };

  // Lanza el error para que el formulario lo muestre
  const saveImage = async (body) => {
    await api.setLegendImage({ nickname: custom.nickname, evo_line: custom.evo_line, ...body });
    setCustom(null);
    setError('');
    load();
  };

  const remove = async (l) => {
    const ok = await ask({
      tone: 'warn',
      icon: '♻️',
      title: `¿Restablecer a ${l.nickname}?`,
      subtitle: `${l.species?.[0] || l.evo_line} · ${l.trainer}`,
      intro: `Se quitan los puntos extra (${l.extra_points || 0}), la frase${l.custom_image ? ' y la imagen personalizada' : ''}.`,
      note: <><b>Los Pokémon no se borran.</b> Si sus puntos alcanzan, seguirá apareciendo como leyenda automática.</>,
      noteTone: 'warn',
      confirmLabel: 'Restablecer',
    });
    if (!ok) return;
    try { await api.deleteLegend(l.id); load(); } catch (e) { fail(e); }
  };

  const trColor = (name) => trainers.find((t) => low(t.name) === low(name))?.color || '#c9c9d4';

  // El backend ya las manda por puntos; el puesto (#) se cuenta en el orden elegido
  const shown = legends
    .filter((l) => passes(owner, l.trainer))
    .sort((a, b) => (b[sort] || 0) - (a[sort] || 0) || b.total - a.total || b.total_score - a.total_score);
  const rankOf = new Map(shown.map((l, i) => [l.key, i + 1]));
  const q = low(query);
  const found = q
    ? shown.filter((l) => low(l.nickname).includes(q) || l.species.some((s) => low(s).includes(q)) || low(l.evo_line).includes(q))
    : shown;
  const podium = q ? [] : found.slice(0, 3);
  const rest = q ? found : found.slice(3);
  const selected = found.find((l) => l.key === selKey) || found[0];

  const pick = (l) => {
    setSelKey(l.key);
    // En celular el panel queda arriba: lo trae a la vista
    requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const ultra = shown.filter((l) => tierOf(l.total).index === TIERS.length - 1).length;
  const shinies = shown.filter((l) => l.shiny).length;

  return (
    <>
      <Navbar />
      <main className="content legends-page">
        <header className="lg-hero">
          <div>
            <span className="lg-kicker">Los que hicieron historia</span>
            <h1>Salón de Leyendas</h1>
            <div className="lg-counts">
              <span>⭐ <strong>{shown.length}</strong> leyendas</span>
              <span className="cyan">💎 <strong>{ultra}</strong> ultra</span>
              <span className="gold">✨ <strong>{shinies}</strong> shiny</span>
            </div>
          </div>
          <button type="button" className="lg-btn red" onClick={() => openModal(null)}>+ Nueva leyenda</button>
        </header>

        <div className="lg-toolbar">
          <OwnerFilter value={owner} onChange={setOwner} />
          <div className="lg-sorts" role="group" aria-label="Ordenar por">
            {SORTS.map((s) => (
              <button key={s.key} type="button" className={`lg-chip${sort === s.key ? ' on' : ''}`}
                aria-pressed={sort === s.key} onClick={() => setSort(s.key)}>
                {s.icon} {s.label}
              </button>
            ))}
          </div>
          <input className="lg-search" type="search" placeholder="🔍 Buscar apodo o especie…"
            value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar leyenda" />
        </div>

        <div className="lg-scale" aria-label="Rangos por puntos">
          {TIERS.map((t, i) => (
            <span key={t.name} className={`lg-scale-item tier-${i}`}>
              <i aria-hidden="true" />
              <span><strong>{t.name}</strong><small>{tierRange(i)} pts</small></span>
            </span>
          ))}
        </div>

        {error && <p className="error" style={{ padding: 0 }}>⚠ {error}</p>}
        {shown.length === 0 && (
          <p className="muted">
            Todavía ningún Pokémon llega a 1 punto (100 de score, un shiny o un locke ganado).
          </p>
        )}
        {shown.length > 0 && found.length === 0 && <p className="muted">Ninguna leyenda coincide con “{query}”.</p>}

        {podium.length > 0 && (
          <div className="lg-podium">
            {podium.map((l, i) => (
              <PodiumCard key={l.key} l={l} place={i + 1} selected={selected?.key === l.key}
                onSelect={() => pick(l)} trColor={trColor(l.trainer)} />
            ))}
          </div>
        )}

        {selected && (
          <div ref={panelRef} className="lg-panel-wrap">
            <LegendPanel l={selected} rank={rankOf.get(selected.key)} trColor={trColor(selected.trainer)}
              onEdit={openModal} onDelete={remove} onCustomize={setCustom} />
          </div>
        )}

        {rest.length > 0 && (
          <section>
            {!q && <h2 className="lg-section-title">Más leyendas</h2>}
            <div className="lg-grid">
              {rest.map((l) => (
                <LegendTile key={l.key} l={l} rank={rankOf.get(l.key)} selected={selected?.key === l.key}
                  onSelect={() => pick(l)} trColor={trColor(l.trainer)} />
              ))}
            </div>
          </section>
        )}
      </main>

      {modal && (
        <Modal title={modal.data ? 'Editar leyenda' : 'Nueva leyenda'} onClose={() => setModal(null)}>
          <LegendForm
            initial={modal.data}
            sources={sources}
            onSave={save}
            onCancel={() => setModal(null)}
          />
        </Modal>
      )}

      {custom && (
        <Modal title={`Personalizar a ${custom.nickname}`} onClose={() => setCustom(null)}>
          <LegendImageForm legend={custom} onSave={saveImage} onCancel={() => setCustom(null)} />
        </Modal>
      )}
      {confirmUi}
    </>
  );
}
