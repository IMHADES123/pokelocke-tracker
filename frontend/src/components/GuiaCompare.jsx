// Comparar dos Pokémon: stats enfrentadas, quién le gana a quién y un resumen.
import { effectiveness, multLabel } from '../data/typeChart';
import { artwork, sprite } from '../guia';
import { SearchBox, Pill } from './GuiaParts';
import { TYPE_ICON, typeBg, STAT_INFO } from '../guiaUi';

// Mejor tipo propio (STAB) de `a` contra los tipos de `b`
function bestHit(a, b) {
  return a.t
    .map((t) => ({ t, m: effectiveness(t, ...b.t) }))
    .sort((x, y) => y.m - x.m);
}

function Side({ p, right, onOpen }) {
  return (
    <button className={`gx-cmp-card${right ? ' right' : ''}`} style={{ background: typeBg(p.t) }} onClick={() => onOpen('p', p)}>
      <img src={artwork(p.id)} alt="" />
      <span className="gx-cmp-info">
        <span className="gx-num">#{String(p.id).padStart(3, '0')}</span>
        <strong>{p.es}</strong>
        <span className="tt-pills">{p.t.map((t) => <Pill key={t} k={t} small icon solid />)}</span>
      </span>
    </button>
  );
}

function Hits({ a, b }) {
  const hits = bestHit(a, b);
  const best = hits[0];
  const tone = best.m > 1 ? 'good' : best.m < 1 ? 'bad' : '';
  return (
    <p className={`gx-cmp-hit ${tone}`}>
      <span aria-hidden="true">{TYPE_ICON[best.t]}</span>{' '}
      <strong>{a.es}</strong> le pega{' '}
      {hits.map((h, i) => (
        <span key={h.t}>
          {i > 0 && (i === hits.length - 1 ? ' y ' : ', ')}
          <strong className={h.m > 1 ? 'up' : h.m < 1 ? 'down' : ''}>×{multLabel(h.m)}</strong> con <Pill k={h.t} small />
        </span>
      ))}
    </p>
  );
}

export default function GuiaCompare({ g, a, b, onOpen, onPick }) {
  const pickSearch = (side) => (_, x) => onPick(side, x);

  if (!a) return null;
  const total = (p) => p.s.reduce((s, v) => s + v, 0);
  const rows = b
    ? [...STAT_INFO.map((s, i) => ({ n: s.label, a: a.s[i], b: b.s[i], max: 180 })),
      { n: 'Total', a: total(a), b: total(b), max: 720, total: true }]
    : [];

  const winsA = b ? a.s.filter((v, i) => v > b.s[i]).length : 0;
  const winsB = b ? b.s.filter((v, i) => v > a.s[i]).length : 0;
  const statsWon = (x, y) => {
    const txt = STAT_INFO.filter((s, i) => x.s[i] > y.s[i]).map((s) => s.label).join(', ');
    return txt.endsWith('.') ? txt : `${txt}.`;
  };

  return (
    <div className="gx-cmp">
      <div className="gx-cmp-head">
        <h2>⚖️ Comparar Pokémon</h2>
        <button className="gx-btn ghost" onClick={() => onOpen('p', a)}>‹ Volver a {a.es}</button>
      </div>

      <div className="gx-cmp-top">
        <div className="gx-cmp-col">
          <Side p={a} onOpen={onOpen} />
          <SearchBox g={g} kinds="p" placeholder="Cambiar este Pokémon…" onPick={pickSearch('p')} className="gx-small-search" />
        </div>
        <span className="gx-vs">VS</span>
        <div className="gx-cmp-col">
          {b ? (
            <Side p={b} right onOpen={onOpen} />
          ) : (
            <div className="gx-cmp-empty">
              <span aria-hidden="true">❓</span>
              <p>Elige con quién comparar a <strong>{a.es}</strong></p>
            </div>
          )}
          <SearchBox g={g} kinds="p" autoFocus={!b} placeholder={b ? 'Cambiar este Pokémon…' : 'Busca otro Pokémon…'}
            onPick={pickSearch('vs')} className="gx-small-search" />
        </div>
      </div>

      {b && (
        <div className="gx-cmp-body">
          <section className="gd-card gx-card" style={{ '--accent': '#22c55e' }}>
            <h3>Estadísticas</h3>
            <div className="gx-cmp-rows">
              {rows.map((r) => (
                <div key={r.n} className={`gx-cmp-row${r.total ? ' total' : ''}`}>
                  <strong className={r.a > r.b ? 'win a' : ''}>{r.a > r.b && '👑 '}{r.a}</strong>
                  <span className="gx-cmp-bar left"><span style={{ width: `${Math.min(100, (r.a / r.max) * 100)}%` }} /></span>
                  <span className="gx-cmp-stat">{r.n}</span>
                  <span className="gx-cmp-bar"><span style={{ width: `${Math.min(100, (r.b / r.max) * 100)}%` }} /></span>
                  <strong className={r.b > r.a ? 'win b' : ''}>{r.b}{r.b > r.a && ' 👑'}</strong>
                </div>
              ))}
            </div>
          </section>
          <div className="gx-cmp-side">
            <section className="gd-card gx-card" style={{ '--accent': '#ef4444' }}>
              <h3>¿Quién le gana a quién?</h3>
              <Hits a={b} b={a} />
              <Hits a={a} b={b} />
              <p className="muted gd-note">Con ataques de sus propios tipos (STAB).</p>
            </section>
            <section className="gd-card gx-card" style={{ '--accent': '#eab308' }}>
              <h3>Resumen</h3>
              <ul className="gx-cmp-summary">
                <li>
                  ⚡ {a.s[5] === b.s[5]
                    ? <>Tienen la misma velocidad ({a.s[5]}).</>
                    : <><strong>{a.s[5] > b.s[5] ? a.es : b.es}</strong> es más rápido ({Math.max(a.s[5], b.s[5])} vs {Math.min(a.s[5], b.s[5])}).</>}
                </li>
                {winsA > 0 && <li>💪 <strong>{a.es}</strong> gana en {statsWon(a, b)}</li>}
                {winsB > 0 && <li>💪 <strong>{b.es}</strong> gana en {statsWon(b, a)}</li>}
                <li>
                  🏆 Total: {total(a) === total(b)
                    ? <>empate a {total(a)}.</>
                    : <><strong>{total(a) > total(b) ? a.es : b.es} {Math.max(total(a), total(b))}</strong> vs {total(a) > total(b) ? b.es : a.es} {Math.min(total(a), total(b))}.</>}
                </li>
              </ul>
            </section>
          </div>
        </div>
      )}
      {!b && (
        <p className="muted gx-cmp-hint">
          <img src={sprite(a.id)} alt="" /> Escribe el nombre del otro Pokémon en el buscador de la derecha.
        </p>
      )}
    </div>
  );
}
