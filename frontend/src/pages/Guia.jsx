import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { TYPES, effectiveness, multLabel } from '../data/typeChart';
import {
  loadGuia, findExact, artwork, sprite, fetchLearnset, fetchLearners, ABILITY_DEFENSE,
} from '../guia';
import { femaleArtwork } from '../data/genderDiff';
import useOnline from '../useOnline';
import GuiaHome from '../components/GuiaHome';
import GuiaCompare from '../components/GuiaCompare';
import { SearchBox, Pill, OtherNames } from '../components/GuiaParts';
import { TYPE_ICON, typeBg, typeColor, useGuiaMemory, STAT_INFO } from '../guiaUi';

const GAME_KEY = 'pl_guia_juego';
const CAT = {
  fisico: { label: 'Físico', icon: '💥', color: '#f97316' },
  especial: { label: 'Especial', icon: '🌀', color: '#60a5fa' },
  estado: { label: 'Estado', icon: '✨', color: '#a1a1aa' },
};
const METHODS = [
  { key: 'nivel', label: 'Por nivel' },
  { key: 'mt', label: 'MT / MO' },
  { key: 'huevo', label: 'Huevo' },
  { key: 'tutor', label: 'Tutor' },
];
const DEF_GROUPS = [
  { mult: 4, title: 'Muy débil', cls: 'x4' },
  { mult: 2, title: 'Débil', cls: 'x2' },
  { mult: 0.5, title: 'Resiste', cls: 'x05' },
  { mult: 0.25, title: 'Resiste mucho', cls: 'x025' },
  { mult: 0, title: 'Inmune', cls: 'x0' },
];
const TABS = [
  { key: 'info', label: '📋 Info' },
  { key: 'combate', label: '🛡️ Combate' },
  { key: 'movs', label: '⚔️ Movimientos' },
];
// Ícono según cómo evoluciona (el texto viene en español de guia.json)
const EVO_ICONS = [
  [/intercambio/i, '🔁'], [/piedra/i, '💎'], [/amistad|afecto/i, '💖'], [/noche/i, '🌙'], [/día/i, '☀️'],
  [/^usar/i, '🎒'], [/nivel/i, '⬆️'],
];
const evoIcon = (txt) => EVO_ICONS.find(([re]) => re.test(txt))?.[1] || '✨';
const cry = (id) => `https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest/${id}.ogg`;
const num = (id) => `#${String(id).padStart(3, '0')}`;

function AbilityCard({ a, tag, highlight, onOpen, onRemove }) {
  return (
    <div className={`gd-ability${highlight ? ' highlight' : ''}${tag === 'Oculta' ? ' hidden-ab' : ''}`}>
      <div className="gd-ability-head">
        <button className="gd-link" onClick={() => onOpen('h', a)}>{a.es}</button>
        {tag && <span className="gd-tag">{tag}</span>}
        {onRemove && <button className="icon-btn" title="Quitar" onClick={onRemove}>✕</button>}
      </div>
      <OtherNames x={a} />
      <p>{a.d || 'Sin descripción.'}</p>
    </div>
  );
}

function Weaknesses({ types, ability }) {
  const mods = (ability && ABILITY_DEFENSE[ability.k]) || {};
  const calc = (atk) => effectiveness(atk, ...types) * (mods[atk] ?? 1);
  return (
    <>
      {ability && Object.keys(mods).length > 0 && (
        <p className="muted gd-note">Ya incluye el efecto de <strong>{ability.es}</strong>.</p>
      )}
      <div className="gx-weak">
        {DEF_GROUPS.map((gr) => {
          const list = TYPES.filter((t) => calc(t.key) === gr.mult);
          if (list.length === 0) return null;
          return (
            <section key={gr.mult} className={`gx-weak-group ${gr.cls}`}>
              <div className="gx-weak-head"><span className="gx-weak-mult">×{multLabel(gr.mult)}</span><strong>{gr.title}</strong></div>
              <div className="tt-pills">{list.map((t) => <Pill key={t.key} k={t.key} icon solid />)}</div>
            </section>
          );
        })}
      </div>
    </>
  );
}

// A quién les pegan fuerte sus ataques de su propio tipo
function Offense({ types }) {
  return (
    <div className="gx-offense">
      {types.map((t) => {
        const strong = TYPES.filter((d) => effectiveness(t, d.key) === 2);
        return (
          <div key={t} className="gx-offense-row">
            <Pill k={t} icon solid />
            <span className="muted">le pega ×2 a</span>
            <div className="tt-pills">
              {strong.length ? strong.map((d) => <Pill key={d.key} k={d.key} small />) : <span className="muted">nadie</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Orden alrededor del hexágono: PS, Ataque, Defensa, Velocidad, Def. Esp., At. Esp.
const HEX_ORDER = [0, 1, 2, 5, 4, 3];
function hexPoints(values, r, cx = 120, cy = 122) {
  return HEX_ORDER.map((idx, i) => {
    const ang = ((-90 + 60 * i) * Math.PI) / 180;
    const rr = r * Math.min(1, values[idx] / 180);
    return `${(cx + rr * Math.cos(ang)).toFixed(1)},${(cy + rr * Math.sin(ang)).toFixed(1)}`;
  }).join(' ');
}

function Stats({ g, poke }) {
  const s = poke.s;
  const total = s.reduce((a, b) => a + b, 0);
  const color = typeColor(poke.t[0]);
  const ring = (v) => hexPoints([v, v, v, v, v, v], 95);
  const faster = Math.round((g.pokemon.filter((p) => p.s[5] < s[5]).length / g.pokemon.length) * 100);
  const diff = s[1] - s[3];
  const style = diff >= 20
    ? { icon: '💥', txt: <>Pega más con ataques <strong>físicos</strong></> }
    : diff <= -20
      ? { icon: '🌀', txt: <>Pega más con ataques <strong>especiales</strong></> }
      : { icon: '💪', txt: <>Ataque y At. Esp. parecidos: <strong>mixto</strong></> };
  const labels = HEX_ORDER.map((idx, i) => {
    const ang = ((-90 + 60 * i) * Math.PI) / 180;
    return { ...STAT_INFO[idx], x: 120 + 110 * Math.cos(ang), y: 126 + 110 * Math.sin(ang) };
  });

  return (
    <div className="gx-stats">
      <svg viewBox="0 0 240 244" role="img" aria-label="Hexágono de estadísticas" className="gx-hex">
        <polygon points={ring(60)} fill="none" stroke="#2c2c38" />
        <polygon points={ring(120)} fill="none" stroke="#2c2c38" />
        <polygon points={ring(180)} fill="#ffffff05" stroke="#3a3a48" />
        <polygon points={hexPoints(s, 95)} fill={`${color}55`} stroke={color} strokeWidth="3" strokeLinejoin="round" />
        {labels.map((l) => (
          <text key={l.short} x={l.x} y={l.y} fill={l.color} fontSize="12" fontWeight="700" textAnchor="middle">{l.short}</text>
        ))}
      </svg>
      <div className="gx-bars">
        {s.map((v, i) => (
          <div key={STAT_INFO[i].label} className="gx-bar-row">
            <span>{STAT_INFO[i].label}</span>
            <strong>{v}</strong>
            <span className="gx-bar"><span style={{ width: `${Math.min(100, (v / 180) * 100)}%`, background: STAT_INFO[i].color }} /></span>
          </div>
        ))}
        <div className="gx-bar-row total"><span>Total</span><strong>{total}</strong><span /></div>
      </div>
      <div className="gx-facts">
        <p className="gx-fact pink">⚡ Más rápido que el <strong>{faster}%</strong> de los Pokémon</p>
        <p className="gx-fact red">{style.icon} {style.txt}</p>
      </div>
    </div>
  );
}

function EvoTree({ g, poke, onOpen }) {
  const chain = g.pokemon.filter((p) => p.c === poke.c);
  if (chain.length < 2) return <p className="muted">No evoluciona.</p>;
  const children = (id) => chain.filter((p) => p.f === id);
  const root = chain.find((p) => !p.f || !chain.some((q) => q.id === p.f));

  const node = (p) => (
    <div className="gd-evo-branch" key={p.id}>
      <button className={`gd-evo-mon${p.id === poke.id ? ' current' : ''}`} onClick={() => onOpen('p', p)}>
        <img src={sprite(p.id)} alt="" loading="lazy" />
        <span>{p.es}</span>
      </button>
      {children(p.id).length > 0 && (
        <div className="gd-evo-next">
          {children(p.id).map((c) => (
            <div className="gd-evo-step" key={c.id}>
              <div className="gd-evo-how">
                <span className="gd-evo-arrow">➜</span>
                {(c.e.length ? c.e : ['Método especial']).map((t) => (
                  <small key={t} className="gx-evo-chip">{evoIcon(t)} {t}</small>
                ))}
              </div>
              {node(c)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
  return (
    <>
      <div className="gd-evo">{node(root)}</div>
      <p className="gx-evo-legend muted">⬆️ nivel · 💎 piedra · 🔁 intercambio · 💖 amistad · ☀️/🌙 hora · 🎒 objeto</p>
    </>
  );
}

function MoveRow({ m, left, onOpen }) {
  const cat = CAT[m.c];
  return (
    <div className="gd-move gx-move" style={{ '--tc': typeColor(m.t) }}>
      <span className="gd-move-left">{left}</span>
      <div className="gd-move-main">
        <div className="gd-move-title">
          <button className="gd-link" onClick={() => onOpen('m', m)}>{m.es}</button>
          {m.en !== m.es && <small className="muted">{m.en}</small>}
        </div>
        <p className="gd-move-desc">{m.d}</p>
      </div>
      <div className="gd-move-meta">
        <Pill k={m.t} small />
        {cat && <span className={`gd-cat c-${m.c}`} title={cat.label}>{cat.icon} {cat.label}</span>}
        <span title="Potencia"><small className="muted">Pot</small> {m.p ?? '—'}</span>
        <span title="Precisión"><small className="muted">Prec</small> {m.a ?? '—'}</span>
        <span title="Usos"><small className="muted">PP</small> {m.pp ?? '—'}</span>
      </div>
    </div>
  );
}

function Learnset({ g, poke, game, setGame, onOpen }) {
  const [res, setRes] = useState({});
  const [method, setMethod] = useState('nivel');
  const [filter, setFilter] = useState('');

  useEffect(() => {
    let alive = true;
    fetchLearnset(g, poke.id)
      .then((data) => alive && setRes({ id: poke.id, data }))
      .catch((e) => alive && setRes({ id: poke.id, error: e.message }));
    return () => { alive = false; };
  }, [g, poke.id]);
  const data = res.id === poke.id ? res.data : null;
  const error = res.id === poke.id ? res.error : '';

  const available = data ? g.games.filter((x) => data[x.k]) : [];
  const set = data?.[game];
  const machines = g.machines[g.gameByKey[game]?.id] || {};

  let rows = set?.[method] || [];
  if (method === 'nivel') rows = [...rows].sort((a, b) => a.level - b.level || a.move.es.localeCompare(b.move.es));
  else if (method === 'mt') {
    const n = (r) => machines[r.move.id] || 'ZZ';
    rows = [...rows].sort((a, b) => n(a).localeCompare(n(b), undefined, { numeric: true }));
  } else rows = [...rows].sort((a, b) => a.move.es.localeCompare(b.move.es));

  // Filtros: tipos que aparecen en la lista y categoría
  const typesHere = TYPES.filter((t) => rows.some((r) => r.move.t === t.key));
  const filters = [
    { key: '', label: 'Todos', color: '#e53935' },
    ...typesHere.map((t) => ({ key: `t:${t.key}`, label: `${TYPE_ICON[t.key]} ${t.label}`, color: t.color })),
    ...Object.entries(CAT).filter(([k]) => rows.some((r) => r.move.c === k)).map(([k, c]) => ({ key: `c:${k}`, label: `${c.icon} ${c.label}`, color: c.color })),
  ];
  const activeFilter = filters.some((f) => f.key === filter) ? filter : '';
  const shown = rows.filter((r) => !activeFilter
    || (activeFilter.startsWith('t:') ? r.move.t === activeFilter.slice(2) : r.move.c === activeFilter.slice(2)));

  const left = (r) => {
    if (method === 'nivel') return r.level === 0 ? 'Evo' : `Nv ${r.level}`;
    if (method === 'mt') return machines[r.move.id] || 'MT';
    return '';
  };

  return (
    <>
      <div className="gd-game gx-game">
        <label>
          <span className="muted">🎮 Juego</span>
          <select value={game} onChange={(e) => setGame(e.target.value)}>
            {g.games.map((x) => (
              <option key={x.k} value={x.k} disabled={data && !data[x.k]}>
                {x.n}{data && !data[x.k] ? ' (no está)' : ''}
              </option>
            ))}
          </select>
        </label>
        <p className="muted gd-note">¿Romhack (Re Light Platinum…)? Elige su juego base; puede no coincidir del todo.</p>
      </div>

      {error && <p className="form-msg">{error}</p>}
      {!data && !error && <p className="muted">Cargando movimientos…</p>}
      {data && !set && (
        <p className="muted">
          {poke.es} no aparece en {g.gameByKey[game]?.n}.
          {available.length > 0 && <> Está en: {available.map((x) => x.n).join(', ')}.</>}
        </p>
      )}
      {set && (
        <>
          <div className="gx-seg">
            {METHODS.map((x) => (
              <button key={x.key} className={method === x.key ? 'on' : ''} onClick={() => setMethod(x.key)}>
                {x.label} <small>{set[x.key].length}</small>
              </button>
            ))}
          </div>
          {rows.length > 0 && (
            <div className="gx-filters" role="group" aria-label="Filtrar movimientos">
              {filters.map((f) => (
                <button
                  key={f.key || 'all'}
                  className={activeFilter === f.key ? 'on' : ''}
                  style={{ '--fc': f.color }}
                  onClick={() => setFilter(f.key)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
          {rows.length === 0 && <p className="muted">No aprende movimientos de esta forma en este juego.</p>}
          <div className="gd-moves gx-moves">
            {shown.map((r, i) => <MoveRow key={`${r.move.id}-${i}`} m={r.move} left={left(r)} onOpen={onOpen} />)}
          </div>
        </>
      )}
    </>
  );
}

function CryButton({ id }) {
  const [state, setState] = useState('idle');
  const audio = useRef(null);
  useEffect(() => () => audio.current?.pause(), [id]);
  const play = () => {
    audio.current?.pause();
    const a = new Audio(cry(id));
    a.volume = 0.6;
    audio.current = a;
    a.onended = () => setState('idle');
    a.play().then(() => setState('play')).catch(() => setState('error'));
  };
  const label = state === 'play' ? '🔊 ¡Sonando!' : state === 'error' ? '🔇 No se pudo oír' : '🔈 Escuchar grito';
  return <button className="gx-btn white" onClick={play}>{label}</button>;
}

function PokemonView({ g, poke, hab, setHab, game, setGame, onOpen, tab, setTab, memory, onCompare }) {
  const [shiny, setShiny] = useState(false);
  const [female, setFemale] = useState(false);
  const femaleImg = femaleArtwork(poke.id, shiny); // solo si la hembra se ve distinta
  const own = poke.h.map((id) => ({ a: g.abilityById[Math.abs(id)], hidden: id < 0 })).filter((x) => x.a);
  const extra = hab && !own.some((x) => x.a.id === hab.id) ? hab : null;
  const prev = g.pokemonById[poke.id - 1];
  const next = g.pokemonById[poke.id + 1];
  const fav = memory.isFav(poke.k);
  const accent = typeColor(poke.t[0]);

  return (
    <div className="gd-view" style={{ '--accent': accent }}>
      <div className="gx-topbar">
        {prev ? (
          <button className="gx-nav" onClick={() => onOpen('p', prev)}>
            <img src={sprite(prev.id)} alt="" />‹ <span>{num(prev.id)} {prev.es}</span>
          </button>
        ) : <span />}
        <SearchBox g={g} placeholder="Buscar otro Pokémon, movimiento o habilidad…" onPick={onOpen} className="gx-top-search" />
        {next ? (
          <button className="gx-nav right" onClick={() => onOpen('p', next)}>
            <span>{num(next.id)} {next.es}</span> ›<img src={sprite(next.id)} alt="" />
          </button>
        ) : <span />}
      </div>

      <section className="gx-hero" style={{ background: typeBg(poke.t) }}>
        <span className="gx-hero-ring" aria-hidden="true" />
        <button className="gx-art" onClick={() => setShiny(!shiny)} title="Ver normal / shiny">
          <img src={(female && femaleImg) || artwork(poke.id, shiny)} alt={poke.es} />
          {shiny && (
            <>
              <span className="gx-sparkle a" aria-hidden="true">✨</span>
              <span className="gx-sparkle b" aria-hidden="true">✨</span>
              <span className="gx-sparkle c" aria-hidden="true">✨</span>
            </>
          )}
          <span className="gx-art-tag">{shiny ? '✨ Shiny · toca para normal' : 'Normal · toca para shiny'}</span>
        </button>
        <div className="gx-hero-info">
          <span className="gx-num big">{num(poke.id)}</span>
          <h2>{poke.es}</h2>
          <span className="gx-hero-sub">{poke.g}ª generación{poke.f && g.pokemonById[poke.f] ? <> · evoluciona de{' '}
            <button className="gd-link" onClick={() => onOpen('p', g.pokemonById[poke.f])}>{g.pokemonById[poke.f].es}</button></> : null}
          </span>
          <div className="tt-pills gx-hero-types">{poke.t.map((t) => <Pill key={t} k={t} icon solid />)}</div>
          <div className="gx-hero-actions">
            <CryButton id={poke.id} />
            <button className={`gx-btn outline${fav ? ' fav' : ''}`} onClick={() => memory.toggleFav(poke.k)} aria-pressed={fav}>
              {fav ? '⭐ En favoritos' : '☆ Favorito'}
            </button>
            <button className="gx-btn glass" onClick={onCompare}>⚖️ Comparar</button>
            {femaleImg && (
              <span className="gx-gender" role="group" aria-label="Ver macho o hembra">
                <button className={female ? '' : 'on m'} onClick={() => setFemale(false)} title="Macho">♂</button>
                <button className={female ? 'on f' : ''} onClick={() => setFemale(true)} title="Hembra">♀</button>
              </span>
            )}
          </div>
        </div>
      </section>

      <nav className="gx-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} className={tab === t.key ? 'on' : ''} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </nav>

      {tab === 'info' && (
        <div className="gx-info">
          <div className="gx-col">
            <section className="gd-card gx-card" style={{ '--accent': accent }}>
              <h3>Habilidades</h3>
              <div className="gd-abilities">
                {own.map(({ a, hidden }) => (
                  <AbilityCard key={a.id} a={a} tag={hidden ? 'Oculta' : null} onOpen={onOpen} highlight={hab?.id === a.id} />
                ))}
                {extra && (
                  <AbilityCard a={extra} tag="Habilidad de tu Pokémon" highlight onOpen={onOpen} onRemove={() => setHab(null)} />
                )}
              </div>
            </section>
            <section className="gd-card gx-card" style={{ '--accent': '#a855f7' }}>
              <h3>Evoluciones</h3>
              <EvoTree g={g} poke={poke} onOpen={onOpen} />
            </section>
          </div>
          <section className="gd-card gx-card" style={{ '--accent': '#22c55e' }}>
            <h3>Estadísticas base</h3>
            <Stats g={g} poke={poke} />
          </section>
        </div>
      )}

      {tab === 'combate' && (
        <>
          <section className="gd-card gx-card" style={{ '--accent': '#ef4444' }}>
            <h3>Debilidades y resistencias</h3>
            <p className="muted gd-note">Cuánto daño le hace cada tipo de ataque.</p>
            <Weaknesses types={poke.t} ability={hab} />
            <div className="gd-random">
              <span className="muted">¿Tu {poke.es} tiene otra habilidad (Randomlocke)?</span>
              {extra && <AbilityCard a={extra} tag="Habilidad de tu Pokémon" highlight onOpen={onOpen} onRemove={() => setHab(null)} />}
              <SearchBox g={g} kinds="h" placeholder="Escribe la habilidad, p. ej. Absorbe Fuego" onPick={(_, a) => setHab(a)} />
            </div>
          </section>
          <section className="gd-card gx-card" style={{ '--accent': '#f59e0b' }}>
            <h3>Sus ataques de su tipo</h3>
            <Offense types={poke.t} />
          </section>
        </>
      )}

      {tab === 'movs' && (
        <section className="gd-card gx-card" style={{ '--accent': '#3b82f6' }}>
          <h3>Movimientos que aprende</h3>
          <Learnset g={g} poke={poke} game={game} setGame={setGame} onOpen={onOpen} />
        </section>
      )}
    </div>
  );
}

function MonGrid({ list, onOpen, tagOf }) {
  return (
    <div className="gx-mons">
      {list.map((p) => (
        <button key={p.id} className="gx-mon" onClick={() => onOpen('p', p)}>
          <img src={sprite(p.id)} alt="" loading="lazy" />
          <span className="gx-mon-name">{p.es}</span>
          {tagOf?.(p) && <small className="gd-tag">{tagOf(p)}</small>}
        </button>
      ))}
    </div>
  );
}

function MoveView({ g, move, onOpen }) {
  const [res, setRes] = useState({});
  const cat = CAT[move.c];

  useEffect(() => {
    let alive = true;
    fetchLearners(g, move.k)
      .then((list) => alive && setRes({ k: move.k, list }))
      .catch((e) => alive && setRes({ k: move.k, error: e.message }));
    return () => { alive = false; };
  }, [g, move.k]);
  const learners = res.k === move.k ? res.list : null;
  const error = res.k === move.k ? res.error : '';
  const stat = (label, v) => <div className="gx-tile"><small>{label}</small><strong>{v ?? '—'}</strong></div>;

  return (
    <div className="gd-view">
      <section className="gx-hero small" style={{ background: typeBg([move.t]) }}>
        <span className="gx-hero-ring" aria-hidden="true" />
        <span className="gx-hero-icon" aria-hidden="true">{TYPE_ICON[move.t]}</span>
        <div className="gx-hero-info">
          <span className="gx-hero-sub">Movimiento · {move.g}ª generación</span>
          <h2>{move.es}</h2>
          <OtherNames x={move} />
          <div className="tt-pills gx-hero-types">
            <Pill k={move.t} icon solid />
            {cat && <span className="gx-cat-pill">{cat.icon} {cat.label}</span>}
          </div>
        </div>
      </section>
      <section className="gd-card gx-card" style={{ '--accent': typeColor(move.t) }}>
        <div className="gx-tiles">
          {stat('Potencia', move.p)}
          {stat('Precisión', move.a)}
          {stat('PP', move.pp)}
          {move.pr !== 0 && stat('Prioridad', move.pr > 0 ? `+${move.pr}` : move.pr)}
        </div>
        <p className="gd-desc">{move.d || 'Sin descripción.'}</p>
      </section>
      <section className="gd-card gx-card" style={{ '--accent': '#22c55e' }}>
        <h3>Pokémon que lo pueden aprender {learners && <small className="muted">({learners.length})</small>}</h3>
        <p className="muted gd-note">En algún juego. Abre la ficha del Pokémon para ver cómo y en qué juego.</p>
        {error && <p className="form-msg">{error}</p>}
        {!learners && !error && <p className="muted">Cargando…</p>}
        {learners && <MonGrid list={learners} onOpen={onOpen} />}
      </section>
    </div>
  );
}

function AbilityView({ g, ability, onOpen }) {
  const list = g.pokemon.filter((p) => p.h.some((id) => Math.abs(id) === ability.id));
  const hidden = (p) => (p.h.includes(-ability.id) ? 'Oculta' : null);
  return (
    <div className="gd-view">
      <section className="gx-hero small ability">
        <span className="gx-hero-ring" aria-hidden="true" />
        <span className="gx-hero-icon" aria-hidden="true">🧠</span>
        <div className="gx-hero-info">
          <span className="gx-hero-sub">Habilidad · {ability.g}ª generación</span>
          <h2>{ability.es}</h2>
          <OtherNames x={ability} />
        </div>
      </section>
      <section className="gd-card gx-card" style={{ '--accent': '#a855f7' }}>
        <p className="gd-desc">{ability.d || 'Sin descripción.'}</p>
      </section>
      <section className="gd-card gx-card" style={{ '--accent': '#22c55e' }}>
        <h3>Pokémon que la tienen <small className="muted">({list.length})</small></h3>
        {list.length ? <MonGrid list={list} onOpen={onOpen} tagOf={hidden} /> : <p className="muted">Ninguno de forma normal.</p>}
      </section>
    </div>
  );
}

export default function Guia() {
  const online = useOnline();
  const [g, setG] = useState(null);
  const [params, setParams] = useSearchParams();
  const [game, setGameState] = useState(() => localStorage.getItem(GAME_KEY) || 'platinum');
  const [tab, setTab] = useState('info');
  const memory = useGuiaMemory();

  useEffect(() => { loadGuia().then(setG); }, []);

  const setGame = (k) => { setGameState(k); localStorage.setItem(GAME_KEY, k); };

  const open = (kind, x) => {
    const next = { [kind]: x.k };
    if (kind === 'p' && params.get('p') === x.k && params.get('hab')) next.hab = params.get('hab');
    memory.remember(kind, x.k);
    setParams(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const poke = g && params.get('p') ? findExact(g, 'p', params.get('p')) : null;
  const move = g && params.get('m') ? findExact(g, 'm', params.get('m')) : null;
  const ability = g && params.get('h') ? findExact(g, 'h', params.get('h')) : null;
  const hab = g && params.get('hab') ? findExact(g, 'h', params.get('hab')) : null;
  const comparing = params.has('vs');
  const vs = g && params.get('vs') ? findExact(g, 'p', params.get('vs')) : null;
  const setHab = (a) => setParams(a ? { p: poke.k, hab: a.k } : { p: poke.k }, { replace: true });
  const notFound = g && (params.get('p') || params.get('m') || params.get('h')) && !poke && !move && !ability;

  const pickCompare = (side, x) => {
    memory.remember('p', x.k);
    setParams({ p: side === 'p' ? x.k : poke.k, vs: side === 'vs' ? x.k : params.get('vs') || '' });
  };

  return (
    <>
      <Navbar />
      <main className="content gd-page">
        {!online ? (
          <p className="empty">La guía necesita internet. Sin conexión puedes usar tus bitácoras y la tabla de tipos.</p>
        ) : !g ? (
          <p className="muted">Cargando guía…</p>
        ) : (
          <>
            {(poke || move || ability || notFound) && !comparing && (
              <button className="gx-back" onClick={() => setParams({})}>‹ Inicio de la Guía</button>
            )}
            {notFound && <p className="form-msg">No encontré “{params.get('p') || params.get('m') || params.get('h')}”.</p>}
            {poke && comparing && (
              <GuiaCompare g={g} a={poke} b={vs} onOpen={open} onPick={pickCompare} />
            )}
            {poke && !comparing && (
              <PokemonView
                key={poke.id} g={g} poke={poke} hab={hab} setHab={setHab} game={game} setGame={setGame}
                onOpen={open} tab={tab} setTab={setTab} memory={memory}
                onCompare={() => setParams({ p: poke.k, vs: '' })}
              />
            )}
            {move && <MoveView g={g} move={move} onOpen={open} />}
            {ability && <AbilityView g={g} ability={ability} onOpen={open} />}
            {!poke && !move && !ability && !notFound && <GuiaHome g={g} onOpen={open} memory={memory} />}
          </>
        )}
      </main>
    </>
  );
}
