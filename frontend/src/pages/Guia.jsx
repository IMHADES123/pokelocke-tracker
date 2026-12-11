import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { TYPES, TYPE_BY_KEY, effectiveness, textOn } from '../data/typeChart';
import {
  loadGuia, search, findExact, otherNames, artwork, sprite, fetchLearnset, fetchLearners, ABILITY_DEFENSE,
} from '../guia';
import { femaleArtwork } from '../data/genderDiff';
import useOnline from '../useOnline';

const GAME_KEY = 'pl_guia_juego';
const STAT_LABELS = ['PS', 'Ataque', 'Defensa', 'At. Esp.', 'Def. Esp.', 'Velocidad'];
const CAT = {
  fisico: { label: 'Físico', icon: '💥' },
  especial: { label: 'Especial', icon: '🌀' },
  estado: { label: 'Estado', icon: '✨' },
};
const METHODS = [
  { key: 'nivel', label: 'Por nivel' },
  { key: 'mt', label: 'MT / MO' },
  { key: 'huevo', label: 'Huevo' },
  { key: 'tutor', label: 'Tutor' },
];
const DEF_GROUPS = [
  { mult: 4, title: 'Muy débil (x4)', cls: 'x4' },
  { mult: 2, title: 'Débil (x2)', cls: 'x2' },
  { mult: 0.5, title: 'Resiste (x½)', cls: 'x05' },
  { mult: 0.25, title: 'Resiste mucho (x¼)', cls: 'x025' },
  { mult: 0, title: 'Inmune (x0)', cls: 'x0' },
];
const KIND_LABEL = { p: 'Pokémon', m: 'Movimiento', h: 'Habilidad' };

function Pill({ k, small }) {
  const t = TYPE_BY_KEY[k];
  if (!t) return null;
  return (
    <span className={`tt-pill${small ? ' gd-pill-sm' : ''}`} style={{ background: t.color, color: textOn(t.color) }}>
      {t.label}
    </span>
  );
}

function OtherNames({ x }) {
  const extra = otherNames(x);
  if (extra.length === 0) return null;
  return (
    <span className="gd-other">
      {extra.map((e) => <span key={e.label}>{e.label}: <strong>{e.name}</strong></span>)}
    </span>
  );
}

// Buscador en inglés, español y latino
function SearchBox({ g, kinds = 'pmh', placeholder, onPick, autoFocus }) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(0);
  const ref = useRef(null);
  const results = useMemo(() => (g ? search(g, text, { kinds }) : []), [g, text, kinds]);

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const pick = (r) => { onPick(r.kind, r.x); setText(''); setOpen(false); };

  return (
    <div className="gd-search" ref={ref}>
      <input
        autoFocus={autoFocus}
        value={text}
        placeholder={placeholder}
        onChange={(e) => { setText(e.target.value); setOpen(true); setSel(0); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
          if (e.key === 'Enter' && results[sel]) pick(results[sel]);
          if (e.key === 'Escape') setOpen(false);
        }}
      />
      {open && text.trim() && (
        <div className="gd-results">
          {results.length === 0 && <p className="muted gd-noresult">Sin resultados</p>}
          {results.map((r, i) => (
            <button
              key={`${r.kind}${r.x.id}`}
              className={`gd-result${i === sel ? ' active' : ''}`}
              onMouseEnter={() => setSel(i)}
              onClick={() => pick(r)}
            >
              {r.kind === 'p' && <img src={sprite(r.x.id)} alt="" loading="lazy" />}
              {r.kind === 'm' && <Pill k={r.x.t} small />}
              <span className="gd-result-name">
                <strong>{r.x.es}</strong>
                {otherNames(r.x).map((o) => <small key={o.label} className="muted"> · {o.name}</small>)}
              </span>
              <span className={`gd-kind k-${r.kind}`}>{KIND_LABEL[r.kind]}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function AbilityCard({ a, tag, highlight, onOpen, onRemove }) {
  return (
    <div className={`gd-ability${highlight ? ' highlight' : ''}`}>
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
      <div className="tt-groups">
        {DEF_GROUPS.map((gr) => {
          const list = TYPES.filter((t) => calc(t.key) === gr.mult);
          if (list.length === 0) return null;
          return (
            <section key={gr.mult} className={`tt-group ${gr.cls}`}>
              <h3>{gr.title}</h3>
              <div className="tt-pills">{list.map((t) => <Pill key={t.key} k={t.key} />)}</div>
            </section>
          );
        })}
      </div>
    </>
  );
}

function Stats({ s }) {
  const total = s.reduce((a, b) => a + b, 0);
  return (
    <div className="gd-stats">
      {s.map((v, i) => (
        <div key={STAT_LABELS[i]} className="gd-stat">
          <span className="muted">{STAT_LABELS[i]}</span>
          <strong>{v}</strong>
          <div className="gd-bar">
            <div style={{ width: `${Math.min(100, (v / 180) * 100)}%`, background: v >= 110 ? '#22c55e' : v >= 75 ? '#eab308' : '#ef4444' }} />
          </div>
        </div>
      ))}
      <div className="gd-stat total">
        <span className="muted">Total</span>
        <strong>{total}</strong>
        <span />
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
                {c.e.length ? c.e.map((t) => <small key={t}>{t}</small>) : <small>Método especial</small>}
              </div>
              {node(c)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
  return <div className="gd-evo">{node(root)}</div>;
}

function MoveRow({ m, left, onOpen }) {
  const cat = CAT[m.c];
  return (
    <div className="gd-move">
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
    const num = (r) => machines[r.move.id] || 'ZZ';
    rows = [...rows].sort((a, b) => num(a).localeCompare(num(b), undefined, { numeric: true }));
  } else rows = [...rows].sort((a, b) => a.move.es.localeCompare(b.move.es));

  const left = (r) => {
    if (method === 'nivel') return r.level === 0 ? 'Evo' : `Nv ${r.level}`;
    if (method === 'mt') return machines[r.move.id] || 'MT';
    return '';
  };

  return (
    <>
      <div className="gd-game">
        <label>
          <span className="muted">Juego</span>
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
          <div className="tt-tabs gd-methods">
            {METHODS.map((x) => (
              <button key={x.key} className={method === x.key ? 'active' : ''} onClick={() => setMethod(x.key)}>
                {x.label} <small>{set[x.key].length}</small>
              </button>
            ))}
          </div>
          {rows.length === 0 && <p className="muted">No aprende movimientos de esta forma en este juego.</p>}
          <div className="gd-moves">
            {rows.map((r, i) => <MoveRow key={`${r.move.id}-${i}`} m={r.move} left={left(r)} onOpen={onOpen} />)}
          </div>
        </>
      )}
    </>
  );
}

function PokemonView({ g, poke, hab, setHab, game, setGame, onOpen }) {
  const [shiny, setShiny] = useState(false);
  const [female, setFemale] = useState(false);
  const femaleImg = femaleArtwork(poke.id, shiny); // solo si la hembra se ve distinta
  const own = poke.h.map((id) => ({ a: g.abilityById[Math.abs(id)], hidden: id < 0 })).filter((x) => x.a);
  const extra = hab && !own.some((x) => x.a.id === hab.id) ? hab : null;
  const from = poke.f ? g.pokemonById[poke.f] : null;

  return (
    <div className="gd-view">
      <section className="gd-hero">
        <div className="gd-art-col">
          <button className="gd-art" onClick={() => setShiny(!shiny)} title="Ver normal / shiny">
            <img src={(female && femaleImg) || artwork(poke.id, shiny)} alt={poke.es} />
            <span className="gd-shiny">{shiny ? '✨ Shiny' : 'Normal'} · toca para cambiar</span>
          </button>
          {femaleImg && (
            <div className="gd-gender" role="group" aria-label="Ver macho o hembra">
              <button className={female ? '' : 'on'} onClick={() => setFemale(false)}>♂ Macho</button>
              <button className={female ? 'on' : ''} onClick={() => setFemale(true)}>♀ Hembra</button>
            </div>
          )}
        </div>
        <div className="gd-hero-info">
          <span className="muted">#{String(poke.id).padStart(4, '0')} · Gen {poke.g}</span>
          <h2>{poke.es}</h2>
          <div className="tt-pills">{poke.t.map((t) => <Pill key={t} k={t} />)}</div>
          {from && (
            <p className="muted">Evoluciona de <button className="gd-link" onClick={() => onOpen('p', from)}>{from.es}</button></p>
          )}
        </div>
      </section>

      <section className="gd-card">
        <h3>Habilidades</h3>
        <div className="gd-abilities">
          {own.map(({ a, hidden }) => (
            <AbilityCard key={a.id} a={a} tag={hidden ? 'Oculta' : null} onOpen={onOpen}
              highlight={hab?.id === a.id} />
          ))}
          {extra && (
            <AbilityCard a={extra} tag="Habilidad de tu Pokémon" highlight onOpen={onOpen} onRemove={() => setHab(null)} />
          )}
        </div>
        <div className="gd-random">
          <span className="muted">¿Tu {poke.es} tiene otra habilidad (Randomlocke)?</span>
          <SearchBox g={g} kinds="h" placeholder="Escribe la habilidad, p. ej. Absorbe Fuego" onPick={(_, a) => setHab(a)} />
        </div>
      </section>

      <div className="gd-two">
        <section className="gd-card">
          <h3>Estadísticas base</h3>
          <Stats s={poke.s} />
        </section>
        <section className="gd-card">
          <h3>Evoluciones</h3>
          <EvoTree g={g} poke={poke} onOpen={onOpen} />
        </section>
      </div>

      <section className="gd-card">
        <h3>Debilidades y resistencias</h3>
        <Weaknesses types={poke.t} ability={hab} />
      </section>

      <section className="gd-card">
        <h3>Movimientos que aprende</h3>
        <Learnset g={g} poke={poke} game={game} setGame={setGame} onOpen={onOpen} />
      </section>
    </div>
  );
}

function MonGrid({ list, onOpen, tagOf }) {
  return (
    <div className="gd-mons">
      {list.map((p) => (
        <button key={p.id} className="gd-mon" onClick={() => onOpen('p', p)}>
          <img src={sprite(p.id)} alt="" loading="lazy" />
          <span>{p.es}</span>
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

  return (
    <div className="gd-view">
      <section className="gd-card gd-detail">
        <span className="muted">Movimiento · Gen {move.g}</span>
        <h2>{move.es}</h2>
        <OtherNames x={move} />
        <div className="gd-move-meta big">
          <Pill k={move.t} />
          {cat && <span className={`gd-cat c-${move.c}`}>{cat.icon} {cat.label}</span>}
          <span><small className="muted">Potencia</small> {move.p ?? '—'}</span>
          <span><small className="muted">Precisión</small> {move.a ?? '—'}</span>
          <span><small className="muted">PP</small> {move.pp ?? '—'}</span>
          {move.pr !== 0 && <span><small className="muted">Prioridad</small> {move.pr > 0 ? `+${move.pr}` : move.pr}</span>}
        </div>
        <p className="gd-desc">{move.d || 'Sin descripción.'}</p>
      </section>
      <section className="gd-card">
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
      <section className="gd-card gd-detail">
        <span className="muted">Habilidad · Gen {ability.g}</span>
        <h2>{ability.es}</h2>
        <OtherNames x={ability} />
        <p className="gd-desc">{ability.d || 'Sin descripción.'}</p>
      </section>
      <section className="gd-card">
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

  useEffect(() => { loadGuia().then(setG); }, []);

  const setGame = (k) => { setGameState(k); localStorage.setItem(GAME_KEY, k); };

  const open = (kind, x) => {
    const next = { [kind]: x.k };
    if (kind === 'p' && params.get('p') === x.k && params.get('hab')) next.hab = params.get('hab');
    setParams(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const poke = g && params.get('p') ? findExact(g, 'p', params.get('p')) : null;
  const move = g && params.get('m') ? findExact(g, 'm', params.get('m')) : null;
  const ability = g && params.get('h') ? findExact(g, 'h', params.get('h')) : null;
  const hab = g && params.get('hab') ? findExact(g, 'h', params.get('hab')) : null;
  const setHab = (a) => setParams(a ? { p: poke.k, hab: a.k } : { p: poke.k }, { replace: true });
  const notFound = g && (params.get('p') || params.get('m') || params.get('h')) && !poke && !move && !ability;

  return (
    <>
      <Navbar />
      <main className="content gd-page">
        <div className="admin-title">
          <h2>Guía Pokémon</h2>
        </div>

        {!online ? (
          <p className="empty">La guía necesita internet. Sin conexión puedes usar tus bitácoras y la tabla de tipos.</p>
        ) : !g ? (
          <p className="muted">Cargando guía…</p>
        ) : (
          <>
            <SearchBox
              g={g}
              autoFocus={!poke && !move && !ability}
              placeholder="Pokémon, movimiento o habilidad…"
              onPick={open}
            />
            {notFound && <p className="form-msg">No encontré “{params.get('p') || params.get('m') || params.get('h')}”.</p>}
            {poke && <PokemonView g={g} poke={poke} hab={hab} setHab={setHab} game={game} setGame={setGame} onOpen={open} />}
            {move && <MoveView g={g} move={move} onOpen={open} />}
            {ability && <AbilityView g={g} ability={ability} onOpen={open} />}
            {!poke && !move && !ability && !notFound && (
              <div className="gd-home">
                <p className="muted">Escribe el nombre como lo conozcas: en inglés, como en los juegos o como en el anime latino.</p>
                <div className="gd-examples">
                  {[['p', 'electivire'], ['m', 'tackle'], ['h', 'flash-fire'], ['p', 'eevee'], ['m', 'swords-dance']].map(([k, key]) => {
                    const x = k === 'p' ? g.pokemonByKey[key] : k === 'm' ? g.moveByKey[key] : g.abilityByKey[key];
                    return (
                      <button key={key} className="btn-ghost" onClick={() => open(k, x)}>
                        {x.es} <small className="muted">{KIND_LABEL[k]}</small>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
}
