import { useEffect, useState } from 'react';
import Navbar from '../components/Navbar';
import { TYPES, TYPE_BY_KEY, effectiveness, multLabel, textOn } from '../data/typeChart';
import { loadGuia, findExact, sprite, ABILITY_DEFENSE } from '../guia';
import { SearchBox, Pill } from '../components/GuiaParts';
import { TYPE_ICON, typeBg } from '../guiaUi';
import useMyTeam from '../useMyTeam';

const DEF_GROUPS = [
  { mult: 4, title: 'Muy débil', cls: 'x4' },
  { mult: 2, title: 'Débil', cls: 'x2' },
  { mult: 0.5, title: 'Resiste', cls: 'x05' },
  { mult: 0.25, title: 'Resiste mucho', cls: 'x025' },
  { mult: 0, title: 'Inmune', cls: 'x0' },
];
// En ataque, el color va al revés: ×2 es bueno para ti
const ATK_GROUPS = [
  { mult: 2, title: 'Súper eficaz contra', cls: 'a2' },
  { mult: 1, title: 'Daño normal contra', cls: 'a1' },
  { mult: 0.5, title: 'Poco eficaz contra', cls: 'a05' },
  { mult: 0, title: 'No afecta a', cls: 'x0' },
];
const MAX_ATK = 4;
const LABEL_TO_KEY = Object.fromEntries(TYPES.map((t) => [t.label.toLowerCase(), t.key]));

// Tipos de un Pokémon de bitácora: los de la Guía por especie, o los guardados en la bitácora
function typesOf(g, p) {
  const x = g && findExact(g, 'p', p.species);
  if (x) return x.t;
  return [p.type1, p.type2].map((t) => t && (LABEL_TO_KEY[t.toLowerCase()] || TYPE_BY_KEY[t]?.key)).filter(Boolean);
}

function TypeChip({ t, active, dim, onClick }) {
  return (
    <button
      type="button"
      className={`tt-chip${active ? ' on' : ''}${dim ? ' dim' : ''}`}
      style={{ background: t.color, color: textOn(t.color) }}
      onClick={onClick}
      aria-pressed={active}
    >
      <span aria-hidden="true">{TYPE_ICON[t.key]}</span> {t.label}
    </button>
  );
}

function Groups({ groups, calc }) {
  return (
    <div className="gx-weak tt-cards">
      {groups.map((gr) => {
        const list = TYPES.filter((t) => calc(t.key) === gr.mult);
        if (list.length === 0) return null;
        return (
          <section key={gr.mult} className={`gx-weak-group ${gr.cls}`}>
            <div className="gx-weak-head">
              <span className="gx-weak-mult">×{multLabel(gr.mult)}</span>
              <strong>{gr.title}</strong>
              <span className="tt-count">{list.length}</span>
            </div>
            <div className="tt-pills">{list.map((t) => <Pill key={t.key} k={t.key} icon solid />)}</div>
          </section>
        );
      })}
    </div>
  );
}

// Botones con tu equipo en curso
function TeamPicker({ g, team, onPick, current }) {
  if (!team.logs.length) return null;
  return (
    <div className="tt-team">
      <div className="tt-team-head">
        <span className="muted">Tu equipo:</span>
        {team.logs.length > 1 && (
          <div className="gx-gens">
            {team.logs.map((l) => (
              <button key={l.id} className={team.sel === l.id ? 'on' : ''} onClick={() => team.setSel(l.id)}>{l.locke_name}</button>
            ))}
          </div>
        )}
      </div>
      {!team.alive && <p className="muted">Cargando…</p>}
      {team.alive && team.alive.length === 0 && <p className="muted">No hay Pokémon vivos en tu bitácora.</p>}
      <div className="tt-team-list">
        {(team.alive || []).map((p) => (
          <button key={p.id} className={`gx-chip tt-mon${current === p.id ? ' on' : ''}`} onClick={() => onPick(p, typesOf(g, p))}>
            <img src={p.image_url || ''} alt="" loading="lazy" />
            {p.nickname || p.species}
          </button>
        ))}
      </div>
    </div>
  );
}

function Defense({ g, team }) {
  const [defs, setDefs] = useState([]);
  const [who, setWho] = useState(null); // { name, img, id? } del Pokémon elegido
  const [ability, setAbility] = useState(null);

  const toggleDef = (k) => {
    setWho(null);
    setDefs((p) => {
      if (p.includes(k)) return p.filter((x) => x !== k);
      return p.length < 2 ? [...p, k] : [p[1], k];
    });
  };
  const pickMon = (x) => { setDefs(x.t); setWho({ name: x.es, img: sprite(x.id) }); };
  const pickTeam = (p, types) => {
    if (!types.length) return;
    setDefs(types.slice(0, 2));
    setWho({ id: p.id, name: p.nickname || p.species, sub: p.nickname ? p.species : '', img: p.image_url });
  };
  const clear = () => { setDefs([]); setWho(null); setAbility(null); };

  const mods = (ability && ABILITY_DEFENSE[ability.k]) || {};
  const calc = (a) => effectiveness(a, ...defs) * (mods[a] ?? 1);

  return (
    <>
      <p className="muted tt-help">Elige uno o dos tipos, busca un Pokémon o toca uno de tu equipo.</p>
      {g && (
        <div className="tt-pickers">
          <SearchBox g={g} kinds="p" placeholder="Buscar un Pokémon (p. ej. Gyarados)…" onPick={(_, x) => pickMon(x)} />
        </div>
      )}
      <TeamPicker g={g} team={team} onPick={pickTeam} current={who?.id} />
      <div className="tt-chips">
        {TYPES.map((t) => (
          <TypeChip key={t.key} t={t} active={defs.includes(t.key)}
            dim={defs.length === 2 && !defs.includes(t.key)}
            onClick={() => toggleDef(t.key)} />
        ))}
      </div>

      {defs.length > 0 ? (
        <>
          <section className="tt-hero" style={{ background: typeBg(defs) }}>
            {who?.img ? <img src={who.img} alt="" /> : (
              <span className="tt-hero-icons" aria-hidden="true">{defs.map((k) => TYPE_ICON[k]).join('')}</span>
            )}
            <div className="tt-hero-info">
              {who && <strong className="tt-hero-name">{who.name}{who.sub && <small> · {who.sub}</small>}</strong>}
              <span className="tt-hero-types">{defs.map((k) => TYPE_BY_KEY[k].label).join(' / ')}</span>
              {ability && <span className="tt-hero-ab">Habilidad: {ability.es}</span>}
            </div>
            <button className="gx-btn glass" onClick={clear}>Limpiar</button>
          </section>
          {g && (
            <div className="tt-ability">
              <span className="muted">¿Tiene una habilidad que cambie sus debilidades (Levitación, Absorbe Agua, Sebo…)?</span>
              <div className="tt-ability-row">
                <SearchBox g={g} kinds="h" placeholder="Escribe la habilidad…" onPick={(_, a) => setAbility(a)} />
                {ability && (
                  <span className={`tt-ab-tag${Object.keys(mods).length ? '' : ' none'}`}>
                    {ability.es}
                    {!Object.keys(mods).length && ' · no cambia sus debilidades'}
                    <button className="icon-btn" title="Quitar" onClick={() => setAbility(null)}>✕</button>
                  </span>
                )}
              </div>
            </div>
          )}
          <Groups groups={DEF_GROUPS} calc={calc} />
        </>
      ) : (
        <p className="muted">Aún no eliges ningún tipo.</p>
      )}
    </>
  );
}

// Cuántos de tu equipo sufren o resisten cada tipo de ataque
function Coverage({ g, team }) {
  const [off, setOff] = useState([]); // ids que no cuentan
  if (!team.logs.length) {
    return <p className="muted">No tienes bitácoras en curso. Cuando tengas una, aquí verás las debilidades de tu equipo.</p>;
  }
  const all = (team.alive || []).map((p) => ({ ...p, types: typesOf(g, p) })).filter((p) => p.types.length);
  const defaultIds = all.slice(0, 6).map((p) => p.id);
  const members = all.filter((p) => defaultIds.includes(p.id) !== off.includes(p.id));
  const toggle = (id) => setOff((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));

  const rows = TYPES.map((t) => {
    const ms = members.map((p) => ({ p, m: effectiveness(t.key, ...p.types) }));
    return {
      t,
      weak: ms.filter((x) => x.m > 1),
      resist: ms.filter((x) => x.m < 1),
    };
  }).sort((a, b) => b.weak.length - a.weak.length || a.resist.length - b.resist.length);
  const half = Math.max(2, Math.ceil(members.length / 2));
  const danger = rows.filter((r) => r.weak.length >= half);
  const noAnswer = rows.filter((r) => r.resist.length === 0);

  return (
    <>
      <p className="muted tt-help">
        Tus vivos de la bitácora (los 6 con más puntaje). Toca uno para quitarlo o agregarlo.
      </p>
      {team.logs.length > 1 && (
        <div className="gx-gens tt-logs">
          {team.logs.map((l) => (
            <button key={l.id} className={team.sel === l.id ? 'on' : ''} onClick={() => { team.setSel(l.id); setOff([]); }}>{l.locke_name}</button>
          ))}
        </div>
      )}
      {!team.alive && <p className="muted">Cargando…</p>}
      <div className="tt-team-list">
        {all.map((p) => {
          const on = members.includes(p);
          return (
            <button key={p.id} className={`gx-chip tt-mon${on ? ' on' : ' off'}`} onClick={() => toggle(p.id)} aria-pressed={on}>
              <img src={p.image_url || ''} alt="" loading="lazy" />
              {p.nickname || p.species}
              <span className="tt-mini-types">{p.types.map((k) => TYPE_ICON[k]).join('')}</span>
            </button>
          );
        })}
      </div>

      {members.length > 0 && (
        <>
          <div className="tt-alerts">
            <section className="tt-alert bad">
              <strong>⚠️ Cuidado con</strong>
              {danger.length ? (
                <div className="tt-pills">{danger.map((r) => (
                  <span key={r.t.key} className="tt-alert-item"><Pill k={r.t.key} icon solid /> débiles {r.weak.length} de {members.length}</span>
                ))}</div>
              ) : <span className="muted">Ningún tipo le pega fuerte a la mitad de tu equipo. 👍</span>}
            </section>
            <section className="tt-alert warn">
              <strong>🛡️ Nadie lo resiste</strong>
              {noAnswer.length ? (
                <div className="tt-pills">{noAnswer.map((r) => <Pill key={r.t.key} k={r.t.key} icon />)}</div>
              ) : <span className="muted">Tienes a alguien que resiste cada tipo. 👍</span>}
              {noAnswer.length > 0 && <small className="muted">Un Pokémon que resista estos tipos le vendría bien a tu equipo.</small>}
            </section>
          </div>

          <div className="tt-cov">
            {rows.map((r) => (
              <div key={r.t.key} className={`tt-cov-row${r.weak.length >= half ? ' danger' : ''}`}>
                <Pill k={r.t.key} icon solid />
                <div className="tt-cov-bar" title={`${r.weak.length} débiles, ${r.resist.length} resisten`}>
                  <span className="weak" style={{ width: `${(r.weak.length / members.length) * 100}%` }} />
                  <span className="resist" style={{ width: `${(r.resist.length / members.length) * 100}%` }} />
                </div>
                <span className="tt-cov-who">
                  {r.weak.map(({ p }) => <img key={p.id} src={p.image_url || ''} alt={p.nickname} title={`${p.nickname} es débil`} />)}
                </span>
                <span className="tt-cov-num"><b className="w">{r.weak.length}</b> / <b className="r">{r.resist.length}</b></span>
              </div>
            ))}
            <p className="muted tt-cov-legend"><span className="dot w" /> débiles · <span className="dot r" /> resisten o inmunes</p>
          </div>
        </>
      )}
    </>
  );
}

function Attack() {
  const [atks, setAtks] = useState([]);
  const toggle = (k) => setAtks((p) => (p.includes(k) ? p.filter((x) => x !== k) : p.length < MAX_ATK ? [...p, k] : [...p.slice(1), k]));
  const best = (d) => Math.max(...atks.map((a) => effectiveness(a, d)));
  const covered = atks.length ? TYPES.filter((t) => best(t.key) === 2).length : 0;

  return (
    <>
      <p className="muted tt-help">Elige hasta {MAX_ATK} tipos de movimientos (los de tu Pokémon) para ver a quién le pegas fuerte con al menos uno.</p>
      <div className="tt-chips">
        {TYPES.map((t) => (
          <TypeChip key={t.key} t={t} active={atks.includes(t.key)}
            dim={atks.length === MAX_ATK && !atks.includes(t.key)}
            onClick={() => toggle(t.key)} />
        ))}
      </div>
      {atks.length ? (
        <>
          <section className="tt-hero" style={{ background: typeBg(atks.slice(0, 2)) }}>
            <span className="tt-hero-icons" aria-hidden="true">{atks.map((k) => TYPE_ICON[k]).join('')}</span>
            <div className="tt-hero-info">
              <span className="tt-hero-types">{atks.map((k) => TYPE_BY_KEY[k].label).join(' + ')}</span>
              <span className="tt-cover-txt">Pegas ×2 a <strong>{covered}</strong> de 18 tipos</span>
              <span className="tt-cover-bar"><span style={{ width: `${(covered / 18) * 100}%` }} /></span>
            </div>
            <button className="gx-btn glass" onClick={() => setAtks([])}>Limpiar</button>
          </section>
          <Groups groups={ATK_GROUPS} calc={best} />
          {atks.length > 1 && <p className="muted gd-note">Cada tipo cuenta con tu mejor movimiento contra él.</p>}
        </>
      ) : (
        <p className="muted">Aún no eliges ningún tipo.</p>
      )}
    </>
  );
}

function FullChart() {
  const [hover, setHover] = useState({ a: null, d: null });
  return (
    <>
      <div className="tt-legend">
        <span><i className="x2" /> ×2 súper eficaz</span>
        <span><i className="x05" /> ×½ poco eficaz</span>
        <span><i className="x0" /> ×0 no afecta</span>
        <span className="muted">Filas: tipo del ataque · Columnas: tipo del que recibe</span>
      </div>
      <div className="tt-table-wrap" onMouseLeave={() => setHover({ a: null, d: null })}>
        <table className="tt-table">
          <thead>
            <tr>
              <th className="tt-corner">Ataque ↓ / Defensa →</th>
              {TYPES.map((d) => (
                <th key={d.key} title={d.label} className={hover.d === d.key ? 'hl' : ''}>
                  <span className="tt-head" style={{ background: d.color, color: textOn(d.color) }}>{d.short}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {TYPES.map((a) => (
              <tr key={a.key} className={hover.a === a.key ? 'hl' : ''}>
                <th className="tt-rowhead">
                  <span className="tt-pill" style={{ background: a.color, color: textOn(a.color) }}>{a.label}</span>
                </th>
                {TYPES.map((d) => {
                  const m = effectiveness(a.key, d.key);
                  const cls = [m === 2 ? 'x2' : m === 0.5 ? 'x05' : m === 0 ? 'x0' : '',
                    hover.d === d.key ? 'hl-col' : '', hover.a === a.key && hover.d === d.key ? 'hl-cell' : ''].join(' ').trim();
                  return (
                    <td key={d.key} className={cls} title={`${a.label} → ${d.label}: ×${multLabel(m)}`}
                      onMouseEnter={() => setHover({ a: a.key, d: d.key })}
                      onClick={() => setHover({ a: a.key, d: d.key })}>
                      {m === 1 ? '' : multLabel(m)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hover.a && (
        <p className="tt-hover-txt">
          <Pill k={hover.a} icon /> contra <Pill k={hover.d} icon /> → <strong>×{multLabel(effectiveness(hover.a, hover.d))}</strong>
        </p>
      )}
    </>
  );
}

const MODES = [
  { key: 'defensa', label: '🛡️ Mi Pokémon' },
  { key: 'equipo', label: '👥 Mi equipo' },
  { key: 'ataque', label: '⚔️ Mi ataque' },
];

export default function TablaTipos() {
  const [mode, setMode] = useState('defensa');
  const [showChart, setShowChart] = useState(false);
  const [g, setG] = useState(null);
  const team = useMyTeam();

  useEffect(() => { loadGuia().then(setG).catch(() => {}); }, []);

  return (
    <>
      <Navbar />
      <main className="content tt-page">
        <div className="admin-title">
          <h2>Tabla de tipos</h2>
        </div>

        <nav className="gx-tabs tt-modes" role="tablist" style={{ '--accent': '#e53935' }}>
          {MODES.map((m) => (
            <button key={m.key} role="tab" aria-selected={mode === m.key} className={mode === m.key ? 'on' : ''} onClick={() => setMode(m.key)}>
              {m.label}
            </button>
          ))}
        </nav>

        {mode === 'defensa' && <Defense g={g} team={team} />}
        {mode === 'equipo' && <Coverage g={g} team={team} />}
        {mode === 'ataque' && <Attack />}

        <div className="tt-full">
          <button className="btn-add" onClick={() => setShowChart((v) => !v)}>
            {showChart ? 'Ocultar tabla completa' : 'Ver tabla completa'}
          </button>
          {showChart && <FullChart />}
        </div>
      </main>
    </>
  );
}
