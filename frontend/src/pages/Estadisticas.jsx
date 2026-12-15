import { useEffect, useMemo, useState } from 'react';
import * as api from '../api';
import useOnSync from '../useOnSync';
import Navbar from '../components/Navbar';
import OwnerFilter, { passes, useTrainers } from '../components/OwnerFilter';
import { Tile, StackedBar, Legend, BarList, Donut } from '../components/Charts';
import {
  STATUS, low, cap, pct, lockeOf, summary, groupLockes, countBy,
  byIdentity, bySpecies, byElement, duelTable,
} from '../stats';

const FALLBACK = ['#e53935', '#3b82f6', '#a855f7', '#14b8a6'];
const statusLegend = Object.values(STATUS).map((s) => ({ label: s.label, color: s.color }));

function Section({ title, hint, children, wide }) {
  return (
    <section className={`stat-card ${wide ? 'wide' : ''}`}>
      <header className="stat-card-head">
        <h3>{title}</h3>
        {hint && <p className="muted">{hint}</p>}
      </header>
      {children}
    </section>
  );
}

function Who({ p }) {
  return (
    <span className="stat-who">
      <span className="profile-avatar small" style={{ background: p.color }}>{p.name[0]?.toUpperCase()}</span>
      {p.name}
    </span>
  );
}

// Filas por tipo de locke o por juego: una barra por entrenador con su tasa de victoria
function GroupRows({ people, lockes, keyFn }) {
  const keys = groupLockes(lockes, keyFn).map((g) => g.key);
  const per = people.map((p) => ({
    p, map: new Map(groupLockes(lockes.filter((l) => lockeOf(l, p.name)), keyFn).map((g) => [g.key, g])),
  }));
  if (!keys.length) return <p className="muted chart-empty">Aún no hay lockes aquí.</p>;
  return (
    <div className="group-rows">
      {keys.map((k) => (
        <div key={k} className="group-row">
          <p className="group-name">{k}</p>
          {per.map(({ p, map }) => {
            const g = map.get(k);
            return (
              <div key={p.name} className="group-line">
                {people.length > 1 && <span className="group-who" style={{ color: p.color }} title={p.name}>{p.name}</span>}
                {g ? (
                  <>
                    <StackedBar segments={Object.entries(STATUS).map(([s, v]) => ({ label: v.label, color: v.color, value: g[s] }))} />
                    <span className="group-count" title="Ganados · Perdidos · En curso">
                      {g.ganado}-{g.perdido}{g.en_curso ? `-${g.en_curso}` : ''}
                    </span>
                    <strong className="group-rate" title={`Ganó ${g.ganado} de ${g.ganado + g.perdido} terminados`}>
                      {pct(g.rate)}
                    </strong>
                  </>
                ) : <span className="muted group-none">Sin lockes</span>}
              </div>
            );
          })}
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
      <Donut slices={slices} center={rows.length} sub="Pokémon" />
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

export default function Estadisticas() {
  const [data, setData] = useState(null);
  const [legends, setLegends] = useState([]);
  const [error, setError] = useState('');
  const [owner, setOwner] = useState('all');
  const [query, setQuery] = useState('');
  const trainers = useTrainers();

  const load = () => {
    api.getStats().then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message));
    api.getLegends().then(setLegends).catch(() => {});
  };
  useEffect(load, []);
  useOnSync(load);

  // Entrenadores que se muestran (uno con el filtro, o todos lado a lado)
  const people = useMemo(() => {
    const names = trainers.length ? trainers : [...new Set((data?.lockes || []).map((l) => l.trainer))].map((name) => ({ name }));
    return names
      .map((t, i) => ({ name: t.name, color: t.color || FALLBACK[i % FALLBACK.length] }))
      .filter((p) => passes(owner, p.name));
  }, [trainers, data, owner]);

  const s = useMemo(() => {
    if (!data) return null;
    const lockes = data.lockes.filter((l) => lockeOf(l, owner));
    const lockesById = new Map(data.lockes.map((l) => [l.id, l]));
    const pokemon = data.pokemon.filter((p) => passes(owner, p.trainer));
    const champions = data.champions.filter((c) => passes(owner, c.trainer));
    const ids = byIdentity(pokemon);
    const species = bySpecies(pokemon);
    const deaths = pokemon.filter((p) => p.is_dead).length;
    const done = lockes.filter((l) => l.status !== 'en_curso');
    const deathsIn = (status) => {
      const ls = lockes.filter((l) => l.status === status);
      if (!ls.length) return null;
      const set = new Set(ls.map((l) => l.id));
      return pokemon.filter((p) => p.is_dead && set.has(p.locke_id)).length / ls.length;
    };
    const games = groupLockes(lockes, (l) => l.game);
    const bestGame = games.filter((g) => g.ganado + g.perdido > 0)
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
      lockes, pokemon, champions, ids, species, deaths, done, games, bestGame,
      deathsWon: deathsIn('ganado'), deathsLost: deathsIn('perdido'),
      nicks: [...nickMap.values()].filter((n) => n.n > 1).sort((a, b) => b.n - a.n).slice(0, 10),
      hallSpecies: [...hallSpecies].sort((a, b) => b[1] - a[1]).slice(0, 10)
        .map(([label, value]) => ({ label, value, image: hallImg.get(label) || null })),
      hallIds: [...hallIds.values()].sort((a, b) => b.value - a.value || b.first - a.first).slice(0, 10),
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
      .slice(0, q ? 20 : 10);
  }, [s, query]);

  const many = people.length > 1;

  return (
    <>
      <Navbar />
      <main className="content stats-page">
        <div className="admin-title">
          <h2>Estadísticas</h2>
          <OwnerFilter value={owner} onChange={setOwner} />
        </div>
        {error && <p className="error" style={{ padding: 0 }}>⚠ {error}</p>}
        {!s && !error && <p className="muted">Cargando estadísticas…</p>}

        {s && (
          <div className="stats-grid">
            {/* Resumen */}
            <Section title="Resumen" wide
              hint="La probabilidad de victoria es la tasa histórica: lockes ganados entre lockes terminados. Un Duallocke cuenta para los dos.">
              <div className={`summary-cols ${many ? 'many' : ''}`}>
                {people.map((p) => {
                  const r = summary(s.lockes.filter((l) => lockeOf(l, p.name)));
                  const st = r.streak && STATUS[r.streak.status];
                  return (
                    <div key={p.name} className="summary-col">
                      <Who p={p} />
                      <div className="tiles">
                        <Tile label="Jugados" value={r.total} />
                        <Tile label="Ganados" value={r.ganado} accent={STATUS.ganado.color} />
                        <Tile label="Perdidos" value={r.perdido} accent={STATUS.perdido.color} />
                        <Tile label="En curso" value={r.en_curso} accent={STATUS.en_curso.color} />
                        <Tile label="Prob. de victoria" value={pct(r.rate)}
                          sub={`${r.ganado} de ${r.ganado + r.perdido} terminados`} />
                        <Tile label="Racha actual"
                          value={r.streak ? `${r.streak.n} ${r.streak.status === 'ganado' ? '🏆' : '💀'}` : '—'}
                          sub={st ? (r.streak.status === 'ganado' ? 'ganados seguidos' : 'perdidos seguidos') : 'sin lockes terminados'} />
                      </div>
                      <StackedBar height={18} segments={Object.entries(STATUS).map(([k, v]) => ({ label: v.label, color: v.color, value: r[k] }))} />
                    </div>
                  );
                })}
              </div>
              <Legend items={statusLegend} />
            </Section>

            <Section title="Por tipo de locke" hint="Ganados-perdidos-en curso y probabilidad de victoria de cada tipo.">
              <GroupRows people={people} lockes={s.lockes} keyFn={(l) => l.locke_type} />
              <Legend items={statusLegend} />
            </Section>

            <Section title="Por juego" hint="En qué juego les va mejor.">
              <div className="tiles two">
                <Tile label="Juego más jugado" value={s.games[0]?.key || '—'}
                  sub={s.games[0] ? `${s.games[0].total} locke(s)` : ''} />
                <Tile label="Donde mejor les va" value={s.bestGame?.key || '—'}
                  sub={s.bestGame ? `${pct(s.bestGame.rate)} de victoria` : 'sin lockes terminados'} />
              </div>
              <GroupRows people={people} lockes={s.lockes} keyFn={(l) => l.game} />
            </Section>

            {/* Muertes */}
            <Section title="El cementerio" hint="Muertes registradas en las bitácoras. Busca un apodo para ver cuántas veces ha muerto.">
              <div className="tiles">
                <Tile label="Muertes" value={s.deaths} accent={STATUS.perdido.color} />
                <Tile label="Supervivencia" value={s.pokemon.length ? pct(1 - s.deaths / s.pokemon.length) : '—'}
                  sub={`${s.pokemon.length - s.deaths} vivos de ${s.pokemon.length}`} />
                <Tile label="Muertes por locke ganado" value={s.deathsWon === null ? '—' : s.deathsWon.toFixed(1)} />
                <Tile label="Muertes por locke perdido" value={s.deathsLost === null ? '—' : s.deathsLost.toFixed(1)} />
              </div>
              <input className="stat-search" placeholder="Buscar apodo o especie…"
                value={query} onChange={(e) => setQuery(e.target.value)} />
              <BarList
                empty={query ? 'Nadie con ese nombre.' : 'Nadie ha muerto todavía. ¡Bien!'}
                max={Math.max(...graveyard.map((g) => g.runs), 1)}
                items={graveyard.map((g) => ({
                  key: g.key, label: g.nickname, image: g.image,
                  sub: `${cap(g.species)}${many ? ` · ${g.trainer}` : ''}`,
                  value: g.deaths, color: STATUS.perdido.color,
                  display: `${g.deaths} de ${g.runs}`,
                  title: `${g.nickname} murió ${g.deaths} de ${g.runs} veces que se registró`,
                }))}
              />
            </Section>

            <Section title="Especies que más mueren">
              <BarList
                empty="Sin muertes registradas."
                items={[...s.species].filter((x) => x.dead).sort((a, b) => b.dead - a.dead || b.total - a.total).slice(0, 10)
                  .map((x) => ({ key: x.key, label: x.species, image: x.image, value: x.dead, color: STATUS.perdido.color,
                    display: `${x.dead}`, sub: `de ${x.total}` }))}
              />
            </Section>

            <Section title="Supervivencia por tipo" hint="Porcentaje de Pokémon vivos de cada tipo (cuenta sus dos tipos).">
              <BarList
                max={1}
                items={s.elements.map((e) => ({
                  key: e.key, label: e.key, value: e.survival, color: e.color,
                  display: pct(e.survival), sub: `${e.total - e.dead}/${e.total}`,
                }))}
              />
            </Section>

            <Section title="Especies más resistentes" hint="Con 2 o más registros, las que más sobreviven.">
              <BarList
                max={1}
                empty="Hace falta registrar una especie al menos 2 veces."
                items={s.species.filter((x) => x.total >= 2)
                  .sort((a, b) => b.survival - a.survival || b.total - a.total).slice(0, 8)
                  .map((x) => ({ key: x.key, label: x.species, image: x.image, value: x.survival,
                    color: STATUS.ganado.color, display: pct(x.survival), sub: `${x.alive}/${x.total}` }))}
              />
            </Section>

            <Section title="Mejores actuaciones" hint="Score más alto en un solo locke (kills + asistencias × 0.5 + MVP × 3).">
              <BarList
                items={[...s.pokemon].sort((a, b) => b.score - a.score).slice(0, 8).map((p) => {
                  const l = data.lockes.find((x) => x.id === p.locke_id);
                  return {
                    key: p.id, label: p.nickname, image: p.image_url, value: p.score, color: '#f59e0b',
                    sub: `${cap(p.species)} · ${l?.name || ''}${many ? ` · ${p.trainer}` : ''}`,
                    title: `${p.kills} kills · ${p.assists} asistencias · ${p.mvps} MVP`,
                  };
                })}
              />
            </Section>

            <Section title="Apodos más repetidos" hint="Nombres que han usado más de una vez.">
              <BarList
                empty="Todavía no repiten apodos."
                items={s.nicks.map((n) => ({
                  key: n.name, label: n.name, value: n.n, color: '#a855f7',
                  sub: [...n.species].slice(0, 3).join(', ') + (n.species.size > 3 ? '…' : ''),
                }))}
              />
            </Section>

            {/* Hall de la Fama */}
            <Section title="Hall de la Fama: especies" hint="Especies que más veces llegaron al Hall de la Fama.">
              <BarList items={s.hallSpecies.map((h) => ({ ...h, color: '#eab308' }))} empty="Sin campeones todavía." />
            </Section>

            <Section title="Hall de la Fama: campeones" hint="El mismo Pokémon (apodo y línea) en varios Hall de la Fama.">
              <BarList
                empty="Sin campeones todavía."
                items={s.hallIds.map((h) => ({
                  key: h.key, label: h.label, image: h.image, value: h.value, color: '#eab308',
                  sub: `${h.species}${many ? ` · ${h.trainer}` : ''}${h.first ? ` · ${h.first}× nº 1` : ''}`,
                }))}
              />
            </Section>

            {/* Leyendas */}
            <Section title="Leyendas: apariciones" hint="En cuántos lockes distintos ha salido cada leyenda (bitácora o Hall).">
              <div className="tiles two">
                {people.map((p) => {
                  const mine = s.legends.filter((l) => low(l.trainer) === low(p.name));
                  return <Tile key={p.name} label={`Leyendas de ${p.name}`} value={mine.length}
                    sub={mine[0] ? `La mejor: ${mine[0].nickname} (${mine[0].total} pts)` : ''} />;
                })}
              </div>
              <BarList
                empty="Sin leyendas todavía."
                items={s.legends.map((l) => ({
                  l, n: new Set([...l.runs, ...l.halls].map((x) => x.locke_id)).size,
                })).sort((a, b) => b.n - a.n || b.l.total - a.l.total).slice(0, 10).map(({ l, n }) => ({
                  key: l.key, label: l.nickname, image: l.image_url, value: n, color: '#e53935',
                  display: `${n} locke${n === 1 ? '' : 's'}`,
                  sub: `${l.total} pts${many ? ` · ${l.trainer}` : ''}`,
                }))}
              />
            </Section>

            <Section title="Tipos favoritos" hint="Tipos de los Pokémon registrados en bitácoras.">
              <div className={`summary-cols ${many ? 'many' : ''}`}>
                {people.map((p) => (
                  <div key={p.name} className="summary-col">
                    {many && <Who p={p} />}
                    <TypeDonut rows={s.pokemon.filter((x) => low(x.trainer) === low(p.name))} />
                  </div>
                ))}
              </div>
            </Section>

            {/* Duallocke */}
            <Section title="Duallocke: combates al mejor de 3" wide
              hint="Marcador histórico de todos los combates. Orden: victorias, luego 2-0, luego Pokémon vivos.">
              {s.battles.length === 0 ? <p className="muted chart-empty">Aún no hay combates registrados.</p> : (
                <>
                  <div className="duel-score">
                    {s.duel.slice(0, 2).map((d, i) => (
                      <div key={d.name} className="duel-side">
                        <span className="duel-name">{d.name}</span>
                        <strong className="duel-wins" style={{ color: i === 0 ? STATUS.ganado.color : 'var(--text)' }}>{d.wins}</strong>
                      </div>
                    )).reduce((acc, el, i) => (i ? [...acc, <span key="vs" className="duel-vs">–</span>, el] : [el]), [])}
                  </div>
                  <div className="table-scroll">
                    <table className="stat-table">
                      <thead>
                        <tr><th>Entrenador</th><th>Victorias</th><th>2-0</th><th>Peleas ganadas</th><th>Pokémon vivos</th><th>% victoria</th></tr>
                      </thead>
                      <tbody>
                        {s.duel.map((d) => (
                          <tr key={d.name}>
                            <td>{d.name}</td><td>{d.wins}</td><td>{d.sweeps}</td><td>{d.rounds}</td><td>{d.survivors}</td>
                            <td>{pct(d.played ? d.wins / d.played : null)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="score-section">Por locke</p>
                  <div className="group-rows">
                    {s.duelLockes.map(({ l, w1, w2 }) => (
                      <div key={l.id} className="group-line duel-line">
                        <span className="group-name">{l.name}</span>
                        <span className="muted">{l.trainer} <strong className="duel-mini">{w1} – {w2}</strong> {l.trainer2}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </Section>
          </div>
        )}
      </main>
    </>
  );
}
