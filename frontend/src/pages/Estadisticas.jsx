import { useEffect, useMemo, useState } from 'react';
import * as api from '../api';
import useOnSync from '../useOnSync';
import Navbar from '../components/Navbar';
import Modal from '../components/Modal';
import { imageSrc } from '../api';
import OwnerFilter, { passes, useTrainers } from '../components/OwnerFilter';
import { Tile, StackedBar, Legend, BarList, Donut, Ring, Podium, SpriteCards, TagCloud, CountUp } from '../components/Charts';
import {
  STATUS, low, cap, pct, lockeOf, summary, groupLockes, countBy,
  byIdentity, bySpecies, byElement, duelTable,
  trainerProfile, VERSUS, timeline, deathTiming, lockeDeathList, livesLeft, ACHIEVEMENTS, ACH_CATS, isComeback,
} from '../stats';
import TrainerAvatar from '../components/TrainerAvatar';

const FALLBACK = ['#38bdf8', '#3b82f6', '#a855f7', '#14b8a6'];
const CLOUD = ['#f472b6', '#a78bfa', '#60a5fa', '#34d399', '#fbbf24', '#fb7185'];
const statusLegend = Object.values(STATUS).map((s) => ({ label: s.label, color: s.color }));

const TABS = [
  { key: 'general', label: 'General', icon: '📊' },
  { key: 'pokemon', label: 'Pokémon', icon: '🐾' },
  { key: 'gloria', label: 'Hall y Leyendas', icon: '🏆' },
  { key: 'dual', label: 'Duallocke', icon: '⚔️' },
  { key: 'logros', label: 'Logros', icon: '🏅' },
];

function Section({ title, icon, hint, children, wide, accent }) {
  return (
    <section className={`stat-card ${wide ? 'wide' : ''}`} style={accent ? { '--accent': accent } : undefined}>
      <header className="stat-card-head">
        <h3>{icon && <span className="stat-icon">{icon}</span>}{title}</h3>
        {hint && <p className="muted">{hint}</p>}
      </header>
      {children}
    </section>
  );
}

function Who({ p }) {
  return (
    <span className="stat-who">
      <TrainerAvatar name={p.name} className="profile-avatar small" color={p.color} />
      {p.name}
    </span>
  );
}

// Tarjeta de un entrenador: dona de resultados con su probabilidad de victoria al centro
function TrainerHero({ p, lockes, prof, onPick }) {
  const r = summary(lockes);
  const slices = Object.entries(STATUS).map(([k, v]) => ({ label: v.label, color: v.color, value: r[k] }));
  const win = r.streak?.status === 'ganado';
  const n = r.streak?.n;
  return (
    <div className="trainer-hero" style={{ '--c': p.color }}>
      <div className="trainer-hero-top">
        <Who p={p} />
        {r.streak && (
          <span className={`streak ${win ? 'win' : 'loss'}`} title="Lockes terminados seguidos con el mismo resultado">
            {win ? '🔥' : '💀'} Racha de {n} {win ? (n === 1 ? 'victoria' : 'victorias') : (n === 1 ? 'derrota' : 'derrotas')}
          </span>
        )}
      </div>
      <div className="trainer-hero-body">
        <Donut slices={slices} size={150} thickness={18} center={pct(r.rate)} sub="de victoria" />
        <div className="hero-stats">
          <div className="hero-stat"><strong>{r.total}</strong><span>Jugados</span></div>
          {Object.entries(STATUS).map(([k, v]) => (
            <div key={k} className="hero-stat">
              <strong style={{ color: v.color }}>{r[k]}</strong>
              <span><i className="chart-swatch" style={{ background: v.color }} />{v.label}</span>
            </div>
          ))}
        </div>
      </div>
      <p className="muted hero-note">Ganó {r.ganado} de {r.ganado + r.perdido} lockes terminados</p>
      {prof && (
        <>
          <div className="hero-chips">
            <span className="hc red">⚔️ <b><CountUp value={prof.kills} /></b> kills</span>
            <span className="hc gold">⭐ <b><CountUp value={prof.mvps} /></b> MVP</span>
            <span className="hc cyan">✨ <b><CountUp value={prof.shinies} /></b> shinys</span>
            <span className="hc purple">🎖️ <b><CountUp value={prof.champs} /></b> campeones</span>
            <span className="hc gray">💀 <b><CountUp value={prof.deaths} /></b> muertes</span>
          </div>
          {prof.best && (
            <button type="button" className="hero-best" onClick={() => onPick(prof.best.key)}>
              {prof.best.image && <img src={imageSrc(prof.best.image)} alt="" />}
              <span><small>Su mejor Pokémon</small><strong>{prof.best.nickname}</strong>
                <em>{cap(prof.best.species)} · {prof.best.score} pts en {prof.best.runs} locke{prof.best.runs === 1 ? '' : 's'}</em></span>
              <span className="hero-best-go" aria-hidden="true">›</span>
            </button>
          )}
        </>
      )}
    </div>
  );
}

// Tarjetitas por tipo de locke o juego, con un anillo de victoria por entrenador
function RingCards({ people, lockes, keyFn }) {
  const keyOf = (l) => keyFn(l) || 'Sin dato';
  const groups = groupLockes(lockes, keyOf);
  if (!groups.length) return <p className="muted chart-empty">Aún no hay lockes aquí.</p>;
  return (
    <div className="ring-cards">
      {groups.map((g) => (
        <div key={g.key} className="ring-card">
          <p className="ring-card-title">{g.key}</p>
          <div className="ring-card-rings">
            {people.map((p) => {
              const mine = groupLockes(lockes.filter((l) => lockeOf(l, p.name) && keyOf(l) === g.key), keyOf)[0];
              return (
                <Ring key={p.name} size={people.length > 1 ? 70 : 84} color={p.color}
                  value={mine ? mine.rate : null}
                  label={people.length > 1 ? p.name : null}
                  sub={mine ? `${mine.ganado}G · ${mine.perdido}P${mine.en_curso ? ` · ${mine.en_curso}▶` : ''}` : 'sin lockes'} />
              );
            })}
          </div>
          <StackedBar height={6} segments={Object.entries(STATUS).map(([k, v]) => ({ label: v.label, color: v.color, value: g[k] }))} />
        </div>
      ))}
    </div>
  );
}

// Dona de tipos elementales: los 7 más usados y "Otros"
function TypeDonut({ rows }) {
  const counts = new Map();
  rows.forEach((r) => [[r.type1, r.type1_color], [r.type2, r.type2_color]].forEach(([n, c]) => {
    if (!n) return;
    const cur = counts.get(n) || { label: n, color: c, value: 0 };
    cur.value++;
    counts.set(n, cur);
  }));
  const all = [...counts.values()].sort((a, b) => b.value - a.value);
  const slices = all.slice(0, 7);
  const rest = all.slice(7).reduce((a, s) => a + s.value, 0);
  if (rest) slices.push({ label: 'Otros', color: '#55556a', value: rest });
  if (!slices.length) return <p className="muted chart-empty">Sin Pokémon en bitácoras.</p>;
  return (
    <div className="donut-wrap">
      <Donut slices={slices} center={slices[0].label} sub="favorito" />
      <ul className="donut-legend">
        {slices.map((s) => (
          <li key={s.label}>
            <span className="chart-swatch" style={{ background: s.color }} />
            <span>{s.label}</span>
            <strong>{s.value}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Una columna por entrenador, con franja de su color (en "Todos" quedan lado a lado)
function PerTrainer({ people, children }) {
  const multi = people.length > 1;
  return (
    <div className={`per-trainer ${multi ? 'many' : ''}`}>
      {people.map((p) => (
        <div key={p.name} className="per-trainer-col" style={{ '--c': p.color }}>
          {multi && <div className="per-trainer-head"><Who p={p} /></div>}
          {children(p)}
        </div>
      ))}
    </div>
  );
}

// Hades vs Kore: una barra de duelo por dato, con 👑 para quien va ganando
function VersusBoard({ profiles, colors }) {
  const [a, b] = profiles;
  return (
    <div className="vs-board">
      <div className="vs-head">
        <span style={{ color: colors[0] }}>{a.name}</span><span className="vs-badge">VS</span><span style={{ color: colors[1] }}>{b.name}</span>
      </div>
      {VERSUS.map((m) => {
        const va = m.get(a);
        const vb = m.get(b);
        const fmt = m.fmt || ((v) => v);
        const total = va + vb;
        const left = total ? (va / total) * 100 : 50;
        const winA = va !== vb && (m.lower ? va < vb : va > vb);
        const winB = va !== vb && !winA;
        return (
          <div key={m.key} className="vs-row">
            <strong className={`vs-val ${winA ? 'win' : ''}`}>{winA && '👑 '}{fmt(va)}</strong>
            <div className="vs-mid">
              <span className="vs-label">{m.icon} {m.label}</span>
              <div className="vs-bar">
                <span style={{ width: `${left}%`, background: colors[0] }} />
                <span style={{ width: `${100 - left}%`, background: colors[1] }} />
              </div>
            </div>
            <strong className={`vs-val right ${winB ? 'win' : ''}`}>{fmt(vb)}{winB && ' 👑'}</strong>
          </div>
        );
      })}
      <p className="muted chart-note">En muertes por locke gana quien tiene menos.</p>
    </div>
  );
}

// Columnas por mes: ganados, perdidos y en curso apilados
function Timeline({ lockes }) {
  const months = timeline(lockes);
  if (!months.length) return <p className="muted chart-empty">Aún no hay lockes.</p>;
  const max = Math.max(...months.map((m) => m.total), 1);
  return (
    <div className="timeline">
      {months.map((m) => (
        <div key={m.key} className="tl-col" title={`${m.label}: ${m.ganado} ganados · ${m.perdido} perdidos · ${m.en_curso} en curso`}>
          <span className="tl-total">{m.total}</span>
          <div className="tl-bar" style={{ height: `${(m.total / max) * 100}%` }}>
            {['ganado', 'en_curso', 'perdido'].map((k) => m[k] > 0 && (
              <span key={k} style={{ flex: m[k], background: STATUS[k].color }} />
            ))}
          </div>
          <span className="tl-label">{m.label}</span>
        </div>
      ))}
    </div>
  );
}

// Ficha al tocar un Pokémon: todos sus lockes con kills, MVP, si murió y sus Hall de la Fama
function PokeDetail({ ident, data, onClose }) {
  const [tr, line, nick] = ident.split('|');
  const same = (x) => low(x.trainer) === tr && x.evo_line === line && low(x.nickname) === nick;
  const rows = data.pokemon.filter(same);
  const halls = data.champions.filter(same);
  const lockeName = (id) => data.lockes.find((l) => l.id === id)?.name || 'Locke';
  const last = rows[rows.length - 1] || halls[halls.length - 1];
  if (!last) return null;
  const total = (f) => rows.reduce((a, r) => a + (Number(r[f]) || 0), 0);
  return (
    <Modal title={last.nickname} onClose={onClose}>
      <div className="pd-head">
        {last.image_url && <img src={imageSrc(last.image_url)} alt={last.species} />}
        <div>
          <strong>{last.nickname}</strong>
          <span className="muted">{cap(last.species)} · de {last.trainer}</span>
          <div className="pd-chips">
            <span className="hc red">⚔️ {total('kills')} kills</span>
            <span className="hc blue">🤝 {total('assists')} asist.</span>
            <span className="hc gold">⭐ {total('mvps')} MVP</span>
            <span className="hc purple">🏆 {halls.length} Hall</span>
          </div>
        </div>
      </div>
      <ul className="pd-list">
        {rows.map((r) => (
          <li key={`p${r.id}`} className={r.is_dead ? 'dead' : ''}>
            <span>{r.is_dead ? '💀' : '📖'}</span>
            <div><strong>{lockeName(r.locke_id)}</strong>
              <small>{r.kills} K · {r.assists} A · {r.mvps} MVP{r.shiny ? ' · ✨ shiny' : ''}{r.is_dead ? ' · murió' : ''}</small></div>
            <b>{r.score} pts</b>
          </li>
        ))}
        {halls.map((c) => (
          <li key={`c${c.id}`} className="hall">
            <span>🏆</span>
            <div><strong>{lockeName(c.locke_id)}</strong>
              <small>Campeón #{c.position || '—'}{c.nature ? ` · ${c.nature}` : ''}{c.ability ? ` · ${c.ability}` : ''}</small></div>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

function Highlight({ icon, color, label, value, sub }) {
  return (
    <div className="highlight" style={{ '--c': color }}>
      <span className="highlight-icon">{icon}</span>
      <div><small>{label}</small><strong>{value}</strong>{sub && <span>{sub}</span>}</div>
    </div>
  );
}

export default function Estadisticas() {
  const [data, setData] = useState(null);
  const [legends, setLegends] = useState([]);
  const [error, setError] = useState('');
  const [owner, setOwner] = useState('all');
  const [tab, setTab] = useState('general');
  const [achCat, setAchCat] = useState('all');
  const [achShow, setAchShow] = useState('all'); // all | done | todo
  const [query, setQuery] = useState('');
  const [detail, setDetail] = useState(null); // clave del Pokémon que se ve en grande
  const trainers = useTrainers();

  const load = () => {
    api.getStats().then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message));
    api.getLegends().then(setLegends).catch(() => {});
  };
  useEffect(load, []);
  useOnSync(load);

  // Entrenadores que se muestran (uno con el filtro, o todos lado a lado)
  const allPeople = useMemo(() => {
    const names = trainers.length ? trainers : [...new Set((data?.lockes || []).map((l) => l.trainer))].map((name) => ({ name }));
    return names.map((t, i) => ({ name: t.name, color: t.color || FALLBACK[i % FALLBACK.length] }));
  }, [trainers, data]);
  const people = allPeople.filter((p) => passes(owner, p.name));
  const colorOf = (name) => allPeople.find((p) => low(p.name) === low(name))?.color || 'var(--muted)';

  const s = useMemo(() => {
    if (!data) return null;
    const lockes = data.lockes.filter((l) => lockeOf(l, owner));
    const lockesById = new Map(data.lockes.map((l) => [l.id, l]));
    const pokemon = data.pokemon.filter((p) => passes(owner, p.trainer));
    const champions = data.champions.filter((c) => passes(owner, c.trainer));
    const deaths = pokemon.filter((p) => p.is_dead).length;
    const deathsIn = (status) => {
      const ls = lockes.filter((l) => l.status === status);
      if (!ls.length) return null;
      const set = new Set(ls.map((l) => l.id));
      return pokemon.filter((p) => p.is_dead && set.has(p.locke_id)).length / ls.length;
    };
    const games = groupLockes(lockes, (l) => l.game);
    const types = groupLockes(lockes, (l) => l.locke_type);
    const best = (list) => list.filter((g) => g.ganado + g.perdido > 0)
      .sort((a, b) => b.rate - a.rate || b.ganado - a.ganado)[0];

    // Apodos más repetidos (todas las especies que lo llevaron)
    const nickMap = new Map();
    pokemon.forEach((p) => {
      const k = low(p.nickname);
      if (!nickMap.has(k)) nickMap.set(k, { name: p.nickname.trim(), n: 0, species: new Set() });
      const g = nickMap.get(k);
      g.n++;
      g.species.add(cap(p.species));
    });

    // Hall de la Fama
    const hallSpecies = countBy(champions, (c) => cap(c.species));
    const hallImg = new Map(champions.map((c) => [cap(c.species), c.image_url]));
    const hallIds = new Map();
    champions.forEach((c) => {
      const k = `${low(c.trainer)}|${c.evo_line}|${low(c.nickname)}`;
      const g = hallIds.get(k) || { key: k, label: c.nickname, trainer: c.trainer, species: cap(c.species), image: c.image_url, value: 0, first: 0 };
      g.value++;
      if (c.position === 1) g.first++;
      g.image = c.image_url || g.image;
      hallIds.set(k, g);
    });

    // Duallocke: combates de los lockes que pasan el filtro
    const battles = data.battles.filter((b) => {
      const l = lockesById.get(b.locke_id);
      return l && lockeOf(l, owner);
    });
    const duelLockes = [...new Set(battles.map((b) => b.locke_id))].map((id) => {
      const l = lockesById.get(id);
      const bs = battles.filter((b) => b.locke_id === id);
      const w1 = bs.filter((b) => low(b.winner) === low(l.trainer)).length;
      return { l, w1, w2: bs.length - w1 };
    });

    return {
      lockes, lockesById, pokemon, champions, deaths, games, types,
      bestGame: best(games), bestType: best(types),
      ids: byIdentity(pokemon), species: bySpecies(pokemon),
      deathsWon: deathsIn('ganado'), deathsLost: deathsIn('perdido'),
      nicks: [...nickMap.values()].filter((n) => n.n > 1).sort((a, b) => b.n - a.n).slice(0, 18),
      hallSpecies: [...hallSpecies].sort((a, b) => b[1] - a[1]).slice(0, 12)
        .map(([label, value]) => ({ key: label, label, value, image: hallImg.get(label) || null })),
      hallIds: [...hallIds.values()].filter((h) => h.value > 1 || h.first)
        .sort((a, b) => b.value - a.value || b.first - a.first).slice(0, 12),
      elements: byElement(pokemon).sort((a, b) => b.survival - a.survival || b.total - a.total),
      battles, duel: duelTable(battles, lockesById), duelLockes,
      legends: legends.filter((l) => passes(owner, l.trainer)),
    };
  }, [data, legends, owner]);

  const graveyard = useMemo(() => {
    if (!s) return [];
    const q = low(query);
    return s.ids
      .filter((g) => (q ? low(g.nickname).includes(q) || low(g.species).includes(q) : g.deaths > 0))
      .sort((a, b) => b.deaths - a.deaths || b.runs - a.runs)
      .slice(0, q ? 24 : 12);
  }, [s, query]);

  const many = people.length > 1;
  const profiles = useMemo(
    () => (data ? people.map((p) => trainerProfile(p.name, data, legends)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, legends, people.map((p) => p.name).join('|')],
  );
  const profOf = (name) => profiles.find((x) => low(x.name) === low(name));
  const pick = (key) => setDetail(key);
  const identKey = (p) => `${low(p.trainer)}|${p.evo_line}|${low(p.nickname)}`;

  const legendRank = s ? s.legends.map((l) => ({
    l, n: new Set([...l.runs, ...l.halls].map((x) => x.locke_id)).size,
  })).sort((a, b) => b.n - a.n || b.l.total - a.l.total).slice(0, 10).map(({ l, n }) => ({
    key: l.key, label: l.nickname, image: l.image_url, value: n,
    sub: `${l.total} pts${many ? ` · ${l.trainer}` : ''}`,
  })) : [];

  const top = s ? [...s.pokemon].sort((a, b) => b.score - a.score).slice(0, 8).map((p) => ({
    key: p.id, label: p.nickname, image: p.image_url, value: p.score,
    sub: `${cap(p.species)} · ${s.lockesById.get(p.locke_id)?.name || ''}${many ? ` · ${p.trainer}` : ''}`,
    title: `${p.kills} kills · ${p.assists} asistencias · ${p.mvps} MVP`,
    onClick: () => pick(identKey(p)),
  })) : [];

  const dualTotal = s ? s.duel.reduce((a, d) => a + d.wins, 0) : 0;
  const alive = s ? s.pokemon.length - s.deaths : 0;

  return (
    <>
      <Navbar />
      <main className="content stats-page">
        <div className="stats-hero">
          <div>
            <h2>Estadísticas</h2>
            <p className="muted">Todo lo que han vivido en sus lockes, en un vistazo.</p>
          </div>
          <OwnerFilter value={owner} onChange={setOwner} />
        </div>

        <nav className="stats-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.key} role="tab" aria-selected={tab === t.key}
              className={`stats-tab ${tab === t.key ? 'active' : ''}`} onClick={() => setTab(t.key)}>
              <span>{t.icon}</span>{t.label}
            </button>
          ))}
        </nav>

        {error && <p className="error" style={{ padding: 0 }}>⚠ {error}</p>}
        {!s && !error && <p className="muted">Cargando estadísticas…</p>}

        {s && tab === 'general' && (
          <div className="stats-grid">
            <Section title="Resumen" icon="🎯" wide
              hint="La probabilidad de victoria es la tasa histórica: lockes ganados entre lockes terminados. Un Duallocke cuenta para los dos.">
              <div className={`summary-cols ${many ? 'many' : ''}`}>
                {people.map((p) => <TrainerHero key={p.name} p={p} lockes={s.lockes.filter((l) => lockeOf(l, p.name))}
                  prof={profOf(p.name)} onPick={pick} />)}
              </div>
            </Section>

            {profiles.length === 2 && (
              <Section title={`${profiles[0].name} vs ${profiles[1].name}`} icon="🥊" wide accent="#f472b6"
                hint="Quién va ganando en cada cosa. La barra se reparte según lo que lleva cada uno.">
                <VersusBoard profiles={profiles} colors={profiles.map((x) => colorOf(x.name))} />
              </Section>
            )}

            <Section title="Línea de tiempo" icon="📅" wide accent="#3b82f6"
              hint="Lockes por mes en que empezaron (no se guarda la fecha en que terminan).">
              <PerTrainer people={people}>
                {(p) => <Timeline lockes={s.lockes.filter((l) => lockeOf(l, p.name))} />}
              </PerTrainer>
              <Legend items={statusLegend} />
            </Section>

            <Section title="Locke más limpio y más trágico" icon="🧼" wide accent="#22c55e"
              hint="Ganado con menos muertes, y el que más Pokémon se llevó (solo lockes terminados con bitácora).">
              <PerTrainer people={people}>
                {(p) => {
                  const list = lockeDeathList(s.lockes.filter((l) => lockeOf(l, p.name)), s.pokemon.filter((x) => low(x.trainer) === low(p.name)));
                  const clean = list.filter((x) => x.l.status === 'ganado').sort((a, b) => a.deaths - b.deaths || b.caught - a.caught)[0];
                  const tragic = [...list].sort((a, b) => b.deaths - a.deaths)[0];
                  if (!list.length) return <p className="muted chart-empty">Aún no termina ningún locke con bitácora.</p>;
                  return (
                    <div className="highlight-row">
                      <Highlight icon="😇" color="#22c55e" label="Más limpio" value={clean ? clean.l.name : '—'}
                        sub={clean ? `${clean.deaths} muerte${clean.deaths === 1 ? '' : 's'} de ${clean.caught} Pokémon` : 'Sin lockes ganados'} />
                      <Highlight icon="🪦" color="#ef4444" label="Más trágico" value={tragic.deaths ? tragic.l.name : '—'}
                        sub={tragic.deaths ? `${tragic.deaths} muertes · ${tragic.l.status === 'ganado' ? 'ganado' : 'perdido'}` : 'Nadie ha muerto'} />
                    </div>
                  );
                }}
              </PerTrainer>
            </Section>

            <Section title="Vidas que sobraron" icon="❤️" wide accent="#ec4899"
              hint="Lockes terminados con vidas propias (Hardlocke, Randomlocke, Duallocke). Los Megalocke con serie no entran.">
              <PerTrainer people={people}>
                {(p) => {
                  const ls = livesLeft(s.lockes.filter((l) => lockeOf(l, p.name)), s.pokemon, p.name);
                  if (!ls.length) return <p className="muted chart-empty">Sin lockes con vidas terminados.</p>;
                  const avg = ls.reduce((a, x) => a + x.left, 0) / ls.length;
                  return (
                    <>
                      <Tile label="Promedio de vidas que sobraron" value={Math.round(avg * 10) / 10} accent="#ec4899" sub={`en ${ls.length} locke${ls.length === 1 ? '' : 's'}`} />
                      <ul className="lives-list">
                        {ls.map((x) => (
                          <li key={x.l.id}>
                            <span>{x.l.name}</span>
                            <span className="hearts" aria-label={`${x.left} de ${x.start} vidas`}>
                              {Array.from({ length: Math.min(x.start, 10) }, (_, i) => <i key={i} className={i < x.left ? 'on' : ''}>♥</i>)}
                              {x.start > 10 && <small> {x.left}/{x.start}</small>}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </>
                  );
                }}
              </PerTrainer>
            </Section>

            <div className="highlight-row wide">
              <Highlight icon="🏅" color="#22c55e" label="Mejor tipo de locke" value={s.bestType?.key || '—'}
                sub={s.bestType ? `${pct(s.bestType.rate)} de victoria` : 'sin lockes terminados'} />
              <Highlight icon="🎮" color="#3b82f6" label="Juego más jugado" value={s.games[0]?.key || '—'}
                sub={s.games[0] ? `${s.games[0].total} locke${s.games[0].total === 1 ? '' : 's'}` : ''} />
              <Highlight icon="⭐" color="#eab308" label="Donde mejor les va" value={s.bestGame?.key || '—'}
                sub={s.bestGame ? `${pct(s.bestGame.rate)} de victoria` : 'sin lockes terminados'} />
            </div>

            <Section title="Probabilidad de victoria por tipo de locke" icon="🧩" wide>
              <RingCards people={people} lockes={s.lockes} keyFn={(l) => l.locke_type} />
              <Legend items={[...(many ? people.map((p) => ({ label: p.name, color: p.color })) : []), ...statusLegend]} />
              <p className="muted chart-note">G = ganados · P = perdidos · ▶ = en curso. La barra de cada tarjeta muestra todos los lockes de ese tipo.</p>
            </Section>

            <Section title="Probabilidad de victoria por juego" icon="🕹️" wide>
              <RingCards people={people} lockes={s.lockes} keyFn={(l) => l.game} />
            </Section>
          </div>
        )}

        {s && tab === 'pokemon' && (
          <div className="stats-grid">
            <Section title="Asesino serial" icon="🗡️" wide accent="#ef4444"
              hint="Quién lleva más kills, más MVP y más asistencias sumando todos sus lockes. Toca uno para ver su historia.">
              <PerTrainer people={people}>
                {(p) => {
                  const ids = byIdentity(s.pokemon.filter((x) => low(x.trainer) === low(p.name)));
                  const best = (f) => ids.map((g) => ({ ...g, v: g.rows.reduce((a, r) => a + (Number(r[f]) || 0), 0) }))
                    .sort((a, b) => b.v - a.v)[0];
                  const cards = [
                    { f: 'kills', icon: '⚔️', label: 'Más kills', cls: 'red' },
                    { f: 'mvps', icon: '⭐', label: 'Más MVP', cls: 'gold' },
                    { f: 'assists', icon: '🤝', label: 'Jugador de equipo', cls: 'blue' },
                  ].map((c) => ({ ...c, g: best(c.f) })).filter((c) => c.g && c.g.v > 0);
                  if (!cards.length) return <p className="muted chart-empty">Sin stats todavía.</p>;
                  return (
                    <div className="killer-cards">
                      {cards.map((c) => (
                        <button key={c.f} type="button" className={`killer ${c.cls}`} onClick={() => pick(c.g.key)}>
                          <span className="killer-tag">{c.icon} {c.label}</span>
                          {c.g.image && <img src={imageSrc(c.g.image)} alt="" />}
                          <strong>{c.g.nickname}</strong>
                          <span className="killer-num"><CountUp value={c.g.v} /></span>
                        </button>
                      ))}
                    </div>
                  );
                }}
              </PerTrainer>
            </Section>

            <Section title="¿Cuándo mueren?" icon="⏳" wide accent="#f97316"
              hint="Días entre el inicio del locke y la muerte de cada Pokémon.">
              <PerTrainer people={people}>
                {(p) => {
                  const t = deathTiming(s.pokemon.filter((x) => low(x.trainer) === low(p.name)), s.lockesById);
                  if (!t.known) return <p className="muted chart-empty">Sin muertes con fecha.</p>;
                  return (
                    <>
                      <Tile label="En promedio mueren a los" value={Math.round(t.avg)} accent="#f97316" sub="días de empezar el locke" />
                      <BarList max={Math.max(...t.counts.map((c) => c.value), 1)}
                        items={t.counts.map((c) => ({ key: c.key, label: c.label, value: c.value, color: c.color }))} />
                    </>
                  );
                }}
              </PerTrainer>
            </Section>

            <Section title="Shinys" icon="✨" wide accent="#22d3ee" hint="Todos los shinys de bitácoras y del Hall de la Fama.">
              <PerTrainer people={people}>
                {(p) => {
                  const list = [
                    ...s.pokemon.filter((x) => x.shiny && low(x.trainer) === low(p.name)),
                    ...s.champions.filter((x) => x.shiny && low(x.trainer) === low(p.name)),
                  ];
                  const seen = new Map();
                  list.forEach((x) => { const k = `${identKey(x)}|${x.locke_id}`; if (!seen.has(k)) seen.set(k, x); });
                  const uniq = [...seen.values()];
                  return (
                    <>
                      <Tile label="Shinys" value={uniq.length} accent="#22d3ee"
                        sub={`en ${new Set(uniq.map((x) => s.lockesById.get(x.locke_id)?.game).filter(Boolean)).size} juego(s)`} />
                      <SpriteCards variant="small shiny" empty="Ningún shiny todavía."
                        items={uniq.map((x) => ({
                          key: `${x.id}-${x.locke_id}-${x.position ?? 'b'}`, label: x.nickname, image: x.image_url,
                          sub: s.lockesById.get(x.locke_id)?.game || s.lockesById.get(x.locke_id)?.name || '',
                          badge: '✨', badgeColor: '#0e7490', onClick: () => pick(identKey(x)),
                        }))} />
                    </>
                  );
                }}
              </PerTrainer>
            </Section>
            <Section title="El cementerio" icon="🪦" wide hint="Escribe un apodo o especie para ver cuántas veces ha muerto.">
              <div className="graveyard-top">
                <Donut size={140} thickness={16} center={s.pokemon.length ? pct(alive / s.pokemon.length) : '—'} sub="sobreviven"
                  slices={[{ label: 'Vivos', color: '#22c55e', value: alive }, { label: 'Muertos', color: '#ef4444', value: s.deaths }]} />
                <div className="tiles">
                  <Tile label="💀 Muertes" value={s.deaths} accent={STATUS.perdido.color} sub={`de ${s.pokemon.length} Pokémon`} />
                  <Tile label="En lockes ganados" value={s.deathsWon === null ? '—' : s.deathsWon.toFixed(1)} sub="muertes por locke" />
                  <Tile label="En lockes perdidos" value={s.deathsLost === null ? '—' : s.deathsLost.toFixed(1)} sub="muertes por locke" />
                </div>
              </div>
              <input className="stat-search" placeholder="🔍 Buscar apodo o especie…"
                value={query} onChange={(e) => setQuery(e.target.value)} />
              <SpriteCards variant="grave"
                empty={query ? 'Nadie con ese nombre.' : 'Nadie ha muerto todavía. ¡Bien!'}
                items={graveyard.map((g) => ({
                  key: g.key, label: g.nickname, image: g.image,
                  sub: `${cap(g.species)}${many ? ` · ${g.trainer}` : ''}`,
                  badge: `💀 ${g.deaths} de ${g.runs}`, badgeColor: g.deaths ? '#b91c1c' : '#15803d',
                  title: `${g.nickname} murió ${g.deaths} de ${g.runs} veces que se registró`,
                  onClick: () => pick(g.key),
                }))}
              />
            </Section>

            <Section title="Mejores actuaciones" icon="⚡" wide hint="Score más alto en un solo locke (kills + asistencias × 0.5 + MVP × 3).">
              <Podium items={top.slice(0, 3)} unit="pts" />
              {top.length > 3 && <BarList max={top[0].value} items={top.slice(3).map((t) => ({ ...t, color: '#f59e0b' }))} />}
            </Section>

            <Section title="Especies que más mueren" icon="☠️">
              <SpriteCards variant="grave small"
                empty="Sin muertes registradas."
                items={[...s.species].filter((x) => x.dead).sort((a, b) => b.dead - a.dead || b.total - a.total).slice(0, 9)
                  .map((x) => ({ key: x.key, label: x.species, image: x.image, badge: `💀 ${x.dead}`, badgeColor: '#b91c1c', sub: `de ${x.total} registros` }))}
              />
            </Section>

            <Section title="Los verdugos" icon="⚔️" hint="Quién o qué se llevó a más Pokémon (el motivo que se escribe al tocar 💀 Murió).">
              {(() => {
                const m = new Map();
                s.pokemon.filter((p) => p.is_dead && p.death_cause).forEach((p) => {
                  const k = low(p.death_cause.trim());
                  if (!m.has(k)) m.set(k, { key: k, label: p.death_cause.trim(), value: 0, victims: [] });
                  const g = m.get(k);
                  g.value++;
                  g.victims.push(p.nickname);
                });
                const list = [...m.values()].sort((x, y) => y.value - x.value).slice(0, 10);
                return (
                  <BarList empty="Aún no hay motivos de muerte registrados."
                    items={list.map((g) => ({
                      ...g, color: '#b91c1c', display: `💀 ${g.value}`,
                      sub: g.victims.slice(0, 3).join(', ') + (g.victims.length > 3 ? '…' : ''),
                      title: `${g.label}: ${g.victims.join(', ')}`,
                    }))} />
                );
              })()}
            </Section>

            <Section title="Especies más resistentes" icon="🛡️" hint="Con 2 o más registros, las que más sobreviven.">
              <SpriteCards variant="small"
                empty="Hace falta registrar una especie al menos 2 veces."
                items={s.species.filter((x) => x.total >= 2)
                  .sort((a, b) => b.survival - a.survival || b.total - a.total).slice(0, 9)
                  .map((x) => ({ key: x.key, label: x.species, image: x.image, badge: pct(x.survival), badgeColor: '#15803d', sub: `${x.alive} de ${x.total} vivos` }))}
              />
            </Section>

            <Section title="Supervivencia por tipo" icon="🌈" wide hint="Porcentaje de Pokémon vivos de cada tipo (cuenta sus dos tipos).">
              <div className="ring-grid">
                {s.elements.map((e) => (
                  <Ring key={e.key} value={e.survival} color={e.color} size={76} label={e.key} sub={`${e.total - e.dead}/${e.total}`} />
                ))}
              </div>
            </Section>

            <Section title="Tipos favoritos" icon="💖" hint="Tipos de los Pokémon registrados en bitácoras.">
              <div className="summary-cols">
                {people.map((p) => (
                  <div key={p.name} className="summary-col">
                    {many && <Who p={p} />}
                    <TypeDonut rows={s.pokemon.filter((x) => low(x.trainer) === low(p.name))} />
                  </div>
                ))}
              </div>
            </Section>

            <Section title="Apodos más repetidos" icon="🏷️" hint="Más grande = lo han usado más veces.">
              <TagCloud colors={CLOUD} empty="Todavía no repiten apodos."
                items={s.nicks.map((n) => ({
                  label: n.name, value: n.n,
                  title: `${n.name} ×${n.n}: ${[...n.species].join(', ')}`,
                }))} />
            </Section>
          </div>
        )}

        {s && tab === 'gloria' && (
          <div className="stats-grid">
            <Section title="Leyendas que más aparecen" icon="👑" wide hint="En cuántos lockes distintos ha salido cada leyenda (bitácora o Hall).">
              <div className="highlight-row">
                {people.map((p) => {
                  const mine = s.legends.filter((l) => low(l.trainer) === low(p.name));
                  return (
                    <Highlight key={p.name} icon="✨" color={p.color} label={`Leyendas de ${p.name}`} value={mine.length}
                      sub={mine[0] ? `La mejor: ${mine[0].nickname} (${mine[0].total} pts)` : 'Aún ninguna'} />
                  );
                })}
              </div>
              <Podium items={legendRank.slice(0, 3)} unit="lockes" empty="Sin leyendas todavía." />
              {legendRank.length > 3 && (
                <BarList max={legendRank[0].value} items={legendRank.slice(3).map((l) => ({ ...l, color: '#f59e0b', display: `${l.value} lockes` }))} />
              )}
            </Section>

            <Section title="Especies en el Hall de la Fama" icon="🏆" wide hint="Especies que más veces llegaron al Hall de la Fama.">
              <Podium items={s.hallSpecies.slice(0, 3)} unit="veces" empty="Sin campeones todavía." />
              {s.hallSpecies.length > 3 && (
                <SpriteCards variant="small"
                  items={s.hallSpecies.slice(3).map((h) => ({ ...h, badge: `×${h.value}`, badgeColor: '#a16207' }))} />
              )}
            </Section>

            <Section title="Naturalezas y habilidades de tus campeones" icon="🧬" wide accent="#a855f7"
              hint="Las más comunes en el Hall de la Fama.">
              <PerTrainer people={people}>
                {(p) => {
                  const ch = s.champions.filter((c) => low(c.trainer) === low(p.name));
                  const top = (f) => [...countBy(ch, (c) => c[f])].sort((a, b) => b[1] - a[1]).slice(0, 5)
                    .map(([label, value]) => ({ key: label, label, value }));
                  const nat = top('nature');
                  const abi = top('ability');
                  if (!nat.length && !abi.length) return <p className="muted chart-empty">Sin campeones con naturaleza o habilidad.</p>;
                  return (
                    <div className="nat-cols">
                      <div><p className="ring-card-title">🌿 Naturalezas</p>
                        <BarList items={nat.map((x) => ({ ...x, color: '#a855f7' }))} empty="Sin naturalezas." /></div>
                      <div><p className="ring-card-title">💫 Habilidades</p>
                        <BarList items={abi.map((x) => ({ ...x, color: '#14b8a6' }))} empty="Sin habilidades." /></div>
                    </div>
                  );
                }}
              </PerTrainer>
            </Section>

            <Section title="Campeones repetidos" icon="🎖️" wide hint="El mismo Pokémon (apodo y línea) en varios Hall de la Fama, o nº 1 de su equipo.">
              <SpriteCards
                empty="Ningún Pokémon ha repetido Hall de la Fama todavía."
                items={s.hallIds.map((h) => ({
                  key: h.key, label: h.label, image: h.image, badge: `🏆 ×${h.value}`, badgeColor: '#a16207', onClick: () => pick(h.key),
                  sub: `${h.species}${many ? ` · ${h.trainer}` : ''}${h.first ? ` · ${h.first}× nº 1` : ''}`,
                }))}
              />
            </Section>
          </div>
        )}

        {s && tab === 'dual' && (
          <div className="stats-grid">
            <Section title="Combates al mejor de 3" icon="⚔️" wide
              hint="Marcador histórico de los Duallocke. Orden: victorias, luego 2-0, luego Pokémon vivos.">
              {s.battles.length === 0 ? <p className="muted chart-empty">Aún no hay combates registrados.</p> : (
                <>
                  <div className="versus">
                    {s.duel.slice(0, 2).map((d, i) => (
                      <div key={d.name} className={`versus-side ${i ? 'right' : ''}`}>
                        <TrainerAvatar name={d.name} className="profile-avatar" color={colorOf(d.name)} />
                        <span className="versus-name">{d.name}{i === 0 && d.wins > (s.duel[1]?.wins || 0) ? ' 👑' : ''}</span>
                        <strong className="versus-wins">{d.wins}</strong>
                      </div>
                    ))}
                    <span className="versus-vs">VS</span>
                  </div>
                  {s.duel.length >= 2 && (
                    <div className="tug" role="img" aria-label="Proporción de victorias">
                      {s.duel.slice(0, 2).map((d) => (
                        <span key={d.name} style={{ width: `${(d.wins / (dualTotal || 1)) * 100}%`, background: colorOf(d.name) }}
                          title={`${d.name}: ${d.wins} victorias`} />
                      ))}
                    </div>
                  )}
                  <div className="duel-ring-row">
                    {s.duel.map((d) => (
                      <div key={d.name} className="duel-rings">
                        <Ring value={d.played ? d.wins / d.played : null} color={colorOf(d.name)} label={`Victorias de ${d.name}`} sub={`${d.wins} de ${d.played}`} />
                        <Ring value={d.wins ? d.sweeps / d.wins : null} color="#22c55e" label="Ganadas 2-0" sub={`${d.sweeps} de ${d.wins}`} />
                      </div>
                    ))}
                  </div>
                  <div className="highlight-row">
                    {s.duel.map((d) => {
                      const st = profOf(d.name)?.duelStreak;
                      const cb = s.battles.filter((b) => low(b.winner) === low(d.name) && isComeback(b)).length;
                      return (
                        <div key={d.name} className="duel-extra" style={{ '--c': colorOf(d.name) }}>
                          <strong>{d.name}</strong>
                          <span>{st ? `${st.won ? '🔥' : '🥶'} Racha de ${st.n} ${st.won ? (st.n === 1 ? 'victoria' : 'victorias') : (st.n === 1 ? 'derrota' : 'derrotas')}` : 'Sin combates'}</span>
                          <span>🔄 {cb} remontada{cb === 1 ? '' : 's'} <small className="muted">(perdió la 1ª pelea y ganó)</small></span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="table-scroll">
                    <table className="stat-table">
                      <thead>
                        <tr><th>Entrenador</th><th>Victorias</th><th>2-0</th><th>Peleas ganadas</th><th>Pokémon vivos</th></tr>
                      </thead>
                      <tbody>
                        {s.duel.map((d) => (
                          <tr key={d.name}>
                            <td>{d.name}</td><td>{d.wins}</td><td>{d.sweeps}</td><td>{d.rounds}</td><td>{d.survivors}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </Section>
            {s.duelLockes.length > 0 && (
              <Section title="Marcador por locke" icon="📜" wide>
                <div className="duel-lockes">
                  {s.duelLockes.map(({ l, w1, w2 }) => (
                    <div key={l.id} className="duel-locke">
                      <p className="ring-card-title">{l.name}</p>
                      <div className="duel-locke-score">
                        <span style={{ color: colorOf(l.trainer) }}>{l.trainer}</span>
                        <strong>{w1} – {w2}</strong>
                        <span style={{ color: colorOf(l.trainer2) }}>{l.trainer2}</span>
                      </div>
                      <div className="tug thin">
                        <span style={{ width: `${(w1 / ((w1 + w2) || 1)) * 100}%`, background: colorOf(l.trainer) }} />
                        <span style={{ width: `${(w2 / ((w1 + w2) || 1)) * 100}%`, background: colorOf(l.trainer2) }} />
                      </div>
                    </div>
                  ))}
                </div>
              </Section>
            )}
          </div>
        )}
        {s && tab === 'logros' && (
          <div className="stats-grid">
            <Section title="Logros" icon="🏅" wide accent="#eab308" hint={`${ACHIEVEMENTS.length} medallas que se desbloquean con lo que van logrando en sus lockes: bronce, plata, oro y diamante.`}>
              <div className="ach-filters">
                <div className="ach-cats" role="group" aria-label="Categoría">
                  <button className={achCat === 'all' ? 'on' : ''} onClick={() => setAchCat('all')}>🏅 Todos</button>
                  {ACH_CATS.map((c) => (
                    <button key={c.key} className={achCat === c.key ? 'on' : ''} onClick={() => setAchCat(c.key)}>{c.icon} {c.label}</button>
                  ))}
                </div>
                <div className="ach-cats show" role="group" aria-label="Mostrar">
                  {[['all', 'Todos'], ['done', '✅ Logrados'], ['todo', '🔒 Pendientes']].map(([k, label]) => (
                    <button key={k} className={achShow === k ? 'on' : ''} onClick={() => setAchShow(k)}>{label}</button>
                  ))}
                </div>
              </div>
              <PerTrainer people={people}>
                {(p) => {
                  const pr = profOf(p.name);
                  if (!pr) return null;
                  const list = ACHIEVEMENTS.map((a) => ({ ...a, v: a.get(pr) })).map((a) => ({ ...a, done: a.v >= a.goal }));
                  const done = list.filter((a) => a.done).length;
                  const medals = [1, 2, 3, 4].map((t) => list.filter((a) => a.done && a.tier === t).length);
                  const shown = list
                    .filter((a) => achCat === 'all' || a.cat === achCat)
                    .filter((a) => achShow === 'all' || (achShow === 'done' ? a.done : !a.done))
                    .sort((a, b) => b.done - a.done || (b.v / b.goal) - (a.v / a.goal));
                  return (
                    <>
                      <div className="ach-count"><span><strong>{done}</strong> de {list.length} desbloqueados</span>
                        <div className="ach-total"><span style={{ width: `${(done / list.length) * 100}%` }} /></div>
                        <div className="ach-medals">
                          {['Bronce', 'Plata', 'Oro', 'Diamante'].map((m, i) => (
                            <span key={m} className={`ach-medal t${i + 1}`} title={m}><i />{medals[i]}</span>
                          ))}
                        </div>
                      </div>
                      {shown.length === 0 && <p className="muted">Nada por aquí con ese filtro.</p>}
                      <div className="ach-grid">
                        {shown.map((a) => (
                          <div key={a.key} className={`ach t${a.tier} ${a.done ? 'done' : ''}`} title={a.desc}>
                            <span className="ach-icon">{a.done ? a.icon : '🔒'}</span>
                            <strong>{a.name}</strong>
                            <small>{a.desc}</small>
                            {!a.done && (
                              <span className="ach-bar"><span style={{ width: `${Math.min(100, (a.v / a.goal) * 100)}%` }} /></span>
                            )}
                            <small className="ach-num">{a.done ? '¡Logrado!' : `${Math.floor(a.v)} / ${a.goal}`}</small>
                          </div>
                        ))}
                      </div>
                    </>
                  );
                }}
              </PerTrainer>
            </Section>
          </div>
        )}
      </main>

      {detail && data && <PokeDetail ident={detail} data={data} onClose={() => setDetail(null)} />}
    </>
  );
}
