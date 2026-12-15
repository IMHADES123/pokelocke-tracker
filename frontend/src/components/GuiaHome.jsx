// Portada de la Guía: Pokédex con buscador, Pokémon del día, explorar por tipo y tu equipo en curso.
import { useEffect, useMemo, useState } from 'react';
import { TYPES, textOn } from '../data/typeChart';
import { artwork, sprite, findExact } from '../guia';
import { getScoreLogs, getScoreLog } from '../api';
import { isMine } from '../session';
import { SearchBox, Pill } from './GuiaParts';
import { TYPE_ICON, KIND_LABEL, typeBg, pokemonOfDay } from '../guiaUi';

const PAGE = 24;

function Pokedex({ g, onOpen, memory }) {
  const look = (kind, k) => (kind === 'p' ? g.pokemonByKey[k] : kind === 'm' ? g.moveByKey[k] : g.abilityByKey[k]);
  const recent = memory.recent.map((r) => ({ ...r, x: look(r.kind, r.k) })).filter((r) => r.x);
  const favs = memory.favs.map((k) => g.pokemonByKey[k]).filter(Boolean);
  const examples = [['p', 'eevee'], ['m', 'swords-dance'], ['h', 'flash-fire']]
    .map(([kind, k]) => ({ kind, k, x: look(kind, k) })).filter((r) => r.x);

  return (
    <section className="gx-dex">
      <div className="gx-dex-head">
        <span className="gx-dex-lens" aria-hidden="true" />
        <span className="gx-dex-led r" aria-hidden="true" />
        <span className="gx-dex-led y" aria-hidden="true" />
        <span className="gx-dex-led g" aria-hidden="true" />
        <div>
          <h2>Guía Pokémon</h2>
          <p>Busca como lo conozcas: en inglés, como en los juegos o como en el anime latino.</p>
        </div>
      </div>
      <div className="gx-dex-screen">
        <SearchBox g={g} autoFocus placeholder="Pokémon, movimiento o habilidad…" onPick={onOpen} className="gx-dex-search" />
        <div className="gx-chips">
          {recent.length > 0 ? (
            <>
              <span className="gx-chips-label">Recientes:</span>
              {recent.map((r) => (
                <button key={`${r.kind}${r.k}`} className="gx-chip" onClick={() => onOpen(r.kind, r.x)} title={KIND_LABEL[r.kind]}>
                  {r.kind === 'p' && <img src={sprite(r.x.id)} alt="" loading="lazy" />}
                  {r.x.es}
                </button>
              ))}
            </>
          ) : (
            <>
              <span className="gx-chips-label">Prueba:</span>
              {examples.map((r) => (
                <button key={r.k} className="gx-chip" onClick={() => onOpen(r.kind, r.x)}>
                  {r.x.es} <small>{KIND_LABEL[r.kind]}</small>
                </button>
              ))}
            </>
          )}
        </div>
        {favs.length > 0 && (
          <div className="gx-chips">
            <span className="gx-chips-label">Favoritos:</span>
            {favs.map((p) => (
              <button key={p.k} className="gx-chip fav" onClick={() => onOpen('p', p)}>
                <img src={sprite(p.id)} alt="" loading="lazy" />⭐ {p.es}
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function DailyPokemon({ g, onOpen }) {
  const p = pokemonOfDay(g);
  return (
    <section className="gx-daily" style={{ background: typeBg(p.t) }}>
      <span className="gx-spark s1" aria-hidden="true" />
      <span className="gx-spark s2" aria-hidden="true" />
      <span className="gx-daily-label">Pokémon del día</span>
      <div className="gx-daily-body">
        <img src={artwork(p.id)} alt={p.es} />
        <div>
          <span className="gx-num">#{String(p.id).padStart(3, '0')}</span>
          <h3>{p.es}</h3>
          <div className="tt-pills">{p.t.map((t) => <Pill key={t} k={t} icon solid />)}</div>
          <button className="gx-btn white" onClick={() => onOpen('p', p)}>Ver ficha ›</button>
        </div>
      </div>
    </section>
  );
}

function TypeExplorer({ g, onOpen }) {
  const [type, setType] = useState(() => pokemonOfDay(g).t[0]);
  const [gen, setGen] = useState(0);
  const [shown, setShown] = useState(PAGE);
  const gens = useMemo(() => [...new Set(g.pokemon.map((p) => p.g))].sort((a, b) => a - b), [g]);
  const list = g.pokemon.filter((p) => p.t.includes(type) && (!gen || p.g === gen));
  const color = TYPES.find((t) => t.key === type).color;
  const label = TYPES.find((t) => t.key === type).label;

  const pickType = (k) => { setType(k); setShown(PAGE); };
  const pickGen = (n) => { setGen(n); setShown(PAGE); };

  return (
    <section className="gx-explore">
      <div className="gx-explore-head">
        <h2>Explorar por tipo</h2>
        <div className="gx-gens" role="group" aria-label="Generación">
          {[0, ...gens].map((n) => (
            <button key={n} className={gen === n ? 'on' : ''} onClick={() => pickGen(n)}>
              {n ? n : 'Todas'}
            </button>
          ))}
        </div>
      </div>
      <div className="gx-types">
        {TYPES.map((t) => (
          <button
            key={t.key}
            className={`gx-type${type === t.key ? ' on' : ''}`}
            style={{ background: t.color, color: textOn(t.color) }}
            onClick={() => pickType(t.key)}
            aria-pressed={type === t.key}
          >
            <span aria-hidden="true">{TYPE_ICON[t.key]}</span> {t.label}
          </button>
        ))}
      </div>
      <div className="gx-explore-box" style={{ '--tc': color }}>
        <p className="gx-explore-title">
          Pokémon tipo <strong style={{ color }}>{label}</strong> · {gen ? `Generación ${gen}` : 'todas las generaciones'}
          <span className="muted"> ({list.length})</span>
        </p>
        {list.length === 0 && <p className="muted">No hay Pokémon de este tipo en esa generación.</p>}
        <div className="gx-mons">
          {list.slice(0, shown).map((p) => (
            <button key={p.id} className="gx-mon" onClick={() => onOpen('p', p)}>
              <img src={sprite(p.id)} alt="" loading="lazy" />
              <span className="gx-num">#{String(p.id).padStart(3, '0')}</span>
              <span className="gx-mon-name">{p.es}</span>
            </button>
          ))}
        </div>
        {list.length > shown && (
          <button className="gx-more" onClick={() => setShown(shown + PAGE * 2)}>
            Ver más ({list.length - shown})
          </button>
        )}
      </div>
    </section>
  );
}

// Tus Pokémon vivos de las bitácoras en curso
function MyTeam({ g, onOpen }) {
  const [logs, setLogs] = useState([]);
  const [sel, setSel] = useState(null);
  const [team, setTeam] = useState({});

  useEffect(() => {
    getScoreLogs()
      .then((all) => {
        const mine = all.filter((l) => l.locke_status === 'en_curso' && isMine(l.trainer));
        setLogs(mine);
        if (mine.length) setSel(mine[0].id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!sel || team[sel]) return;
    getScoreLog(sel).then((log) => setTeam((t) => ({ ...t, [sel]: log.pokemon || [] }))).catch(() => {});
  }, [sel, team]);

  if (!logs.length) return null;
  const alive = (team[sel] || [])
    .filter((p) => !p.is_dead)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  return (
    <section className="gx-team">
      <div className="gx-team-head">
        <h2>Tu equipo en curso</h2>
        {logs.length > 1 ? (
          <div className="gx-gens">
            {logs.map((l) => (
              <button key={l.id} className={sel === l.id ? 'on' : ''} onClick={() => setSel(l.id)}>{l.locke_name}</button>
            ))}
          </div>
        ) : (
          <span className="muted">De tu bitácora · {logs[0].locke_name}</span>
        )}
      </div>
      {!team[sel] && <p className="muted">Cargando…</p>}
      {team[sel] && alive.length === 0 && <p className="muted">Aún no hay Pokémon vivos en esta bitácora.</p>}
      <div className="gx-team-list">
        {alive.map((p) => {
          const x = findExact(g, 'p', p.species);
          return (
            <button key={p.id} className="gx-team-mon" disabled={!x} onClick={() => x && onOpen('p', x)}>
              <img src={p.image_url || (x && sprite(x.id))} alt="" loading="lazy" />
              <span>
                <strong>{p.nickname || p.species}</strong>
                <small className="muted">{x?.es || p.species}</small>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default function GuiaHome({ g, onOpen, memory }) {
  return (
    <div className="gx-home">
      <div className="gx-home-top">
        <Pokedex g={g} onOpen={onOpen} memory={memory} />
        <DailyPokemon g={g} onOpen={onOpen} />
      </div>
      <MyTeam g={g} onOpen={onOpen} />
      <TypeExplorer g={g} onOpen={onOpen} />
    </div>
  );
}
