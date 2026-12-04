import { useState } from 'react';
import Navbar from '../components/Navbar';
import { TYPES, TYPE_BY_KEY, effectiveness, multLabel, textOn } from '../data/typeChart';

const DEF_GROUPS = [
  { mult: 4, title: 'Muy débil (x4)', cls: 'x4' },
  { mult: 2, title: 'Débil (x2)', cls: 'x2' },
  { mult: 0.5, title: 'Resiste (x½)', cls: 'x05' },
  { mult: 0.25, title: 'Resiste mucho (x¼)', cls: 'x025' },
  { mult: 0, title: 'Inmune (x0)', cls: 'x0' },
];

const ATK_GROUPS = [
  { mult: 2, title: 'Súper eficaz contra (x2)', cls: 'x2' },
  { mult: 0.5, title: 'Poco eficaz contra (x½)', cls: 'x05' },
  { mult: 0, title: 'No afecta a (x0)', cls: 'x0' },
];

function TypeChip({ t, active, dim, onClick }) {
  const style = active
    ? { background: t.color, borderColor: t.color, color: textOn(t.color) }
    : { borderColor: t.color, color: 'var(--text)', background: `${t.color}33` };
  return (
    <button type="button" className={`tt-chip${dim ? ' dim' : ''}`} style={style} onClick={onClick}>
      {t.label}
    </button>
  );
}

function Pill({ k }) {
  const t = TYPE_BY_KEY[k];
  return <span className="tt-pill" style={{ background: t.color, color: textOn(t.color) }}>{t.label}</span>;
}

function Groups({ groups, calc }) {
  return (
    <div className="tt-groups">
      {groups.map((g) => {
        const list = TYPES.filter((t) => calc(t.key) === g.mult);
        if (list.length === 0) return null;
        return (
          <section key={g.mult} className={`tt-group ${g.cls}`}>
            <h3>{g.title}</h3>
            <div className="tt-pills">{list.map((t) => <Pill key={t.key} k={t.key} />)}</div>
          </section>
        );
      })}
    </div>
  );
}

function FullChart() {
  return (
    <div className="tt-table-wrap">
      <table className="tt-table">
        <thead>
          <tr>
            <th className="tt-corner">Ataque ↓ / Defensa →</th>
            {TYPES.map((d) => (
              <th key={d.key} title={d.label}>
                <span className="tt-head" style={{ background: d.color, color: textOn(d.color) }}>{d.short}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {TYPES.map((a) => (
            <tr key={a.key}>
              <th className="tt-rowhead">
                <span className="tt-pill" style={{ background: a.color, color: textOn(a.color) }}>{a.label}</span>
              </th>
              {TYPES.map((d) => {
                const m = effectiveness(a.key, d.key);
                const cls = m === 2 ? 'x2' : m === 0.5 ? 'x05' : m === 0 ? 'x0' : '';
                return (
                  <td key={d.key} className={cls} title={`${a.label} → ${d.label}: x${multLabel(m)}`}>
                    {m === 1 ? '' : multLabel(m)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function TablaTipos() {
  const [mode, setMode] = useState('defensa');
  const [defs, setDefs] = useState([]);
  const [atk, setAtk] = useState('');
  const [showChart, setShowChart] = useState(false);

  const toggleDef = (k) =>
    setDefs((p) => {
      if (p.includes(k)) return p.filter((x) => x !== k);
      return p.length < 2 ? [...p, k] : [p[1], k];
    });

  return (
    <>
      <Navbar />
      <main className="content tt-page">
        <div className="admin-title">
          <h2>Tabla de tipos</h2>
        </div>

        <div className="tt-tabs">
          <button className={mode === 'defensa' ? 'active' : ''} onClick={() => setMode('defensa')}>
            🛡️ Mi Pokémon (defensa)
          </button>
          <button className={mode === 'ataque' ? 'active' : ''} onClick={() => setMode('ataque')}>
            ⚔️ Mi ataque
          </button>
        </div>

        {mode === 'defensa' ? (
          <>
            <p className="muted tt-help">
              Elige uno o dos tipos del Pokémon para ver contra qué es débil y qué resiste.
            </p>
            <div className="tt-chips">
              {TYPES.map((t) => (
                <TypeChip key={t.key} t={t} active={defs.includes(t.key)}
                  dim={defs.length === 2 && !defs.includes(t.key)}
                  onClick={() => toggleDef(t.key)} />
              ))}
            </div>
            {defs.length > 0 ? (
              <>
                <div className="tt-selected">
                  {defs.map((k) => <Pill key={k} k={k} />)}
                  <button className="btn-ghost" onClick={() => setDefs([])}>Limpiar</button>
                </div>
                <Groups groups={DEF_GROUPS} calc={(a) => effectiveness(a, ...defs)} />
              </>
            ) : (
              <p className="muted">Aún no eliges ningún tipo.</p>
            )}
          </>
        ) : (
          <>
            <p className="muted tt-help">
              Elige el tipo del movimiento para ver contra qué tipos pega fuerte.
            </p>
            <div className="tt-chips">
              {TYPES.map((t) => (
                <TypeChip key={t.key} t={t} active={atk === t.key}
                  onClick={() => setAtk(atk === t.key ? '' : t.key)} />
              ))}
            </div>
            {atk ? (
              <Groups groups={ATK_GROUPS} calc={(d) => effectiveness(atk, d)} />
            ) : (
              <p className="muted">Aún no eliges ningún tipo.</p>
            )}
          </>
        )}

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
