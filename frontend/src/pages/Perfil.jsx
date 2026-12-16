import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import * as api from '../api';
import Navbar from '../components/Navbar';
import TrainerAvatar from '../components/TrainerAvatar';
import { useTrainers, refreshTrainers, shownName } from '../components/OwnerFilter';
import { getSession, saveSession, myName } from '../session';
import { trainerProfile, ACHIEVEMENTS } from '../stats';
import { SPRITE_GROUPS, spriteUrl, spriteName, characterUrl, CUSTOM } from '../trainerSprites';
import useOnSync from '../useOnSync';
import './Perfil.css';

const low = (s) => (s || '').trim().toLowerCase();

// Colores probados en modo oscuro (además del selector libre)
const PALETTE = [
  '#38bdf8', '#3b82f6', '#6366f1', '#a855f7', '#f472b6', '#f43f5e',
  '#ef4444', '#f97316', '#facc15', '#22c55e', '#14b8a6', '#94a3b8',
];
const TITLE_IDEAS = ['Maestro Pokémon', 'Cazador de shinys', 'Sobreviviente', 'Rey del Nuzlocke', 'Odio a Whitney', 'Campeona de Kanto'];

// Marco del avatar según los lockes ganados (E5)
const FRAMES = [
  { min: 10, key: 'diamond', label: 'Diamante', icon: '💎' },
  { min: 6, key: 'gold', label: 'Oro', icon: '🥇' },
  { min: 3, key: 'silver', label: 'Plata', icon: '🥈' },
  { min: 1, key: 'bronze', label: 'Bronce', icon: '🥉' },
];
const frameOf = (wins) => FRAMES.find((f) => wins >= f.min) || null;
const nextFrame = (wins) => [...FRAMES].reverse().find((f) => wins < f.min) || null;

const TIER_NAME = { 1: 'bronze', 2: 'silver', 3: 'gold', 4: 'diamond' };

// Recorta al centro en cuadrado y achica a 256 px (WEBP); los GIF van tal cual
const PHOTO_SIDE = 256;
const readAsDataURL = (file) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(new Error('No se pudo leer la imagen'));
  r.readAsDataURL(file);
});
async function preparePhoto(file) {
  if (!file.type.startsWith('image/')) throw new Error('El archivo no es una imagen');
  if (file.type === 'image/gif') {
    if (file.size > 1.5 * 1024 * 1024) throw new Error('El GIF pesa demasiado (máximo 1.5 MB)');
    return readAsDataURL(file);
  }
  const src = await readAsDataURL(file);
  const img = await new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error('No se pudo abrir la imagen'));
    i.src = src;
  });
  const side = Math.min(img.width, img.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.min(PHOTO_SIDE, side);
  canvas.getContext('2d').drawImage(
    img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height,
  );
  const webp = canvas.toDataURL('image/webp', 0.85);
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png');
}

// Personaje propio: conserva la transparencia y lo deja de máximo 320 px; los GIF van tal cual
async function prepareSprite(file) {
  if (!file.type.startsWith('image/')) throw new Error('El archivo no es una imagen');
  if (file.type === 'image/gif') {
    if (file.size > 1.5 * 1024 * 1024) throw new Error('El GIF pesa demasiado (máximo 1.5 MB)');
    return readAsDataURL(file);
  }
  const src = await readAsDataURL(file);
  const img = await new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error('No se pudo abrir la imagen'));
    i.src = src;
  });
  const scale = Math.min(1, 320 / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  const webp = canvas.toDataURL('image/webp', 0.9);
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png');
}

const formOf = (t) => ({
  color: t?.color || '#38bdf8',
  display_name: t?.display_name || '',
  title: t?.title || '',
  avatar_sprite: t?.avatar_sprite || '',
  buddy_name: t?.buddy_name || '',
  buddy_image: t?.buddy_image || '',
});

// Tarjeta de entrenador: foto con marco, personaje, nombre, frase, compañero, mini ficha e insignias
function TrainerCard({ t, f, prof, legends }) {
  const wins = prof?.summary.ganado || 0;
  const frame = frameOf(wins);
  const next = nextFrame(wins);
  const sprite = api.imageSrc(characterUrl(t, f.avatar_sprite));
  const best = legends[0];
  const badges = prof
    ? ACHIEVEMENTS.map((a) => ({ ...a, v: a.get(prof) })).filter((a) => a.v >= a.goal).sort((a, b) => b.tier - a.tier)
    : [];
  const rate = prof?.summary.rate;
  return (
    <section className="pf-card" style={{ '--pc': f.color }}>
      <div className="pf-banner">
        <div className={`pf-photo ${frame ? `frame-${frame.key}` : ''}`}>
          <TrainerAvatar name={t.name} className="pf-avatar" color={f.color} />
          {frame && <span className="pf-frame-tag" title={`Marco de ${frame.label}`}>{frame.icon}</span>}
        </div>
        <div className="pf-id">
          <h1>{f.display_name.trim() || t.name}</h1>
          {f.display_name.trim() && low(f.display_name) !== low(t.name) && <span className="pf-login">@{t.name}</span>}
          {f.title.trim() && <p className="pf-title">“{f.title.trim()}”</p>}
          {f.buddy_name && (
            <span className="pf-buddy">
              {f.buddy_image && <img src={api.imageSrc(f.buddy_image)} alt="" />}
              Compañero: <b>{f.buddy_name}</b>
            </span>
          )}
        </div>
        {sprite && (
          <img className="pf-sprite" src={sprite} alt={spriteName(f.avatar_sprite)}
            onError={(e) => { e.currentTarget.style.display = 'none'; }} />
        )}
      </div>

      <div className="pf-stats">
        <div><strong>{wins}</strong><small>Lockes ganados</small></div>
        <div><strong>{rate == null ? '—' : `${Math.round(rate * 100)}%`}</strong><small>De victoria</small></div>
        <div><strong>{prof?.kills ?? 0}</strong><small>Kills</small></div>
        <div className="pf-best">
          {best ? (
            <>
              {best.image_url && <img src={api.imageSrc(best.image_url)} alt="" />}
              <span><strong>{best.nickname}</strong><small>Mejor leyenda · {best.total} pts</small></span>
            </>
          ) : <span><strong>—</strong><small>Mejor leyenda</small></span>}
        </div>
      </div>

      <div className="pf-frame-progress">
        {frame ? <span>Marco {frame.icon} {frame.label}</span> : <span>Sin marco todavía</span>}
        {next && <small>Gana {next.min - wins} locke{next.min - wins === 1 ? '' : 's'} más para {next.icon} {next.label}</small>}
      </div>

      <div className="pf-badges">
        <h3>Insignias <small>{badges.length} de {ACHIEVEMENTS.length}</small></h3>
        {badges.length === 0
          ? <p className="muted">Aún no gana ninguna. ¡A jugar!</p>
          : (
            <div className="pf-badge-row">
              {badges.slice(0, 12).map((a) => (
                <span key={a.key} className={`pf-badge ${TIER_NAME[a.tier]}`} title={`${a.name}: ${a.desc}`}>
                  <span aria-hidden="true">{a.icon}</span>{a.name}
                </span>
              ))}
              {badges.length > 12 && <span className="pf-badge more">+{badges.length - 12}</span>}
            </div>
          )}
      </div>
    </section>
  );
}

export default function Perfil() {
  const trainers = useTrainers();
  const [params, setParams] = useSearchParams();
  const me = myName();
  const who = params.get('t') || me;
  const t = trainers.find((x) => low(x.name) === low(who)) || trainers.find((x) => low(x.name) === low(me));
  const mine = t && low(t.name) === low(me);

  const [f, setF] = useState(formOf(t));
  const [loadedFor, setLoadedFor] = useState(null);
  const [data, setData] = useState(null);
  const [legends, setLegends] = useState([]);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState({ current: '', password: '', again: '' });
  const [pwMsg, setPwMsg] = useState('');
  const [spriteLink, setSpriteLink] = useState('');

  // Al cambiar de entrenador (o llegar sus datos) se carga su perfil en el formulario
  if (t && loadedFor !== t.id) {
    setLoadedFor(t.id);
    setF(formOf(t));
  }

  const load = () => {
    api.getStats().then(setData).catch(() => {});
    api.getLegends().then(setLegends).catch(() => {});
  };
  useEffect(() => { load(); }, []);
  useOnSync(load);

  const prof = data && t ? trainerProfile(t.name, data, legends) : null;
  const myLegends = t ? legends.filter((l) => low(l.trainer) === low(t.name)).sort((a, b) => b.total - a.total) : [];

  if (!t) {
    return (<><Navbar /><main className="content pf-page"><p className="muted">Cargando perfil…</p></main></>);
  }

  const set = (k, v) => { setF((p) => ({ ...p, [k]: v })); setMsg(''); };
  const dirty = JSON.stringify(f) !== JSON.stringify(formOf(t));

  const afterSave = async (updated) => {
    // La sesión guarda el color: se actualiza para que todo lo pinte igual
    const s = getSession();
    if (s?.trainer && updated) saveSession({ ...s, trainer: { ...s.trainer, color: updated.color } });
    await refreshTrainers().catch(() => {});
  };

  const save = async () => {
    setBusy(true); setError(''); setMsg('');
    try {
      const updated = await api.updateProfile(f);
      await afterSave(updated);
      setLoadedFor(null);
      setMsg('¡Perfil guardado!');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const uploadPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true); setError(''); setMsg('');
    try {
      const updated = await api.setProfilePhoto(await preparePhoto(file));
      await afterSave(updated);
      setMsg('Foto actualizada');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const removePhoto = async () => {
    setBusy(true); setError('');
    try { await afterSave(await api.setProfilePhoto(null)); setMsg('Foto quitada'); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  // Personaje propio: se guarda al momento y queda elegido
  const applySprite = async (body) => {
    setBusy(true); setError(''); setMsg('');
    try {
      const updated = await api.setCustomSprite(body);
      await afterSave(updated);
      setF((p) => ({ ...p, avatar_sprite: updated.avatar_sprite || '' }));
      setSpriteLink('');
      setMsg(updated.avatar_custom ? 'Personaje guardado' : 'Personaje quitado');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const uploadSprite = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try { await applySprite({ data: await prepareSprite(file) }); } catch (err) { setError(err.message); }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    setPwMsg('');
    if (pw.password !== pw.again) { setPwMsg('⚠ Las contraseñas nuevas no coinciden'); return; }
    try {
      await api.changePassword({ current: pw.current, password: pw.password });
      setPw({ current: '', password: '', again: '' });
      setPwMsg('✅ Contraseña cambiada');
    } catch (err) { setPwMsg(`⚠ ${err.message}`); }
  };

  return (
    <>
      <Navbar />
      <main className="content pf-page" style={{ '--pc': f.color }}>
        <div className="pf-head">
          <h2>{mine ? 'Mi perfil' : `Perfil de ${shownName(t)}`}</h2>
          <div className="pf-switch" role="group" aria-label="Ver perfil de">
            {trainers.map((x) => (
              <button key={x.id} type="button" className={x.id === t.id ? 'on' : ''} style={{ '--c': x.color }}
                onClick={() => setParams(low(x.name) === low(me) ? {} : { t: x.name })}>
                <TrainerAvatar name={x.name} />
                {low(x.name) === low(me) ? 'Yo' : shownName(x)}
              </button>
            ))}
          </div>
        </div>

        <TrainerCard t={t} f={f} prof={prof} legends={myLegends} />

        {mine && (
          <div className="pf-editor">
            {error && <p className="error">⚠ {error}</p>}

            <section className="pf-sec tone-blue">
              <h3>📷 Foto de perfil</h3>
              <p className="muted">Sale en tu burbuja: barra de arriba, filtros, combates, bitácoras y estadísticas.</p>
              <div className="pf-photo-row">
                <TrainerAvatar name={t.name} className="pf-avatar small" color={f.color} />
                <label className="btn-primary pf-upload">
                  {t.photo_url ? 'Cambiar foto' : 'Subir foto'}
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={uploadPhoto} disabled={busy} hidden />
                </label>
                {t.photo_url && <button type="button" className="btn-ghost" onClick={removePhoto} disabled={busy}>Quitar foto</button>}
              </div>
              <small className="muted">Se recorta en cuadrado al centro. Sin foto se ve tu inicial sobre tu color.</small>
            </section>

            <section className="pf-sec tone-purple">
              <h3>🧍 Personaje</h3>
              <p className="muted">De cuerpo entero en tu tarjeta y junto a tus victorias en los duelos.</p>
              <button type="button" className={`pf-none ${!f.avatar_sprite ? 'on' : ''}`} onClick={() => set('avatar_sprite', '')}>Ninguno</button>
              <div className="pf-sprite-group">
                <h4>Tu personaje</h4>
                <div className="pf-custom-sprite">
                  {t.avatar_custom && (
                    <button type="button" className={`pf-sprite-btn ${f.avatar_sprite === CUSTOM ? 'on' : ''}`}
                      aria-pressed={f.avatar_sprite === CUSTOM} onClick={() => set('avatar_sprite', CUSTOM)}>
                      <img src={api.imageSrc(t.avatar_custom)} alt="" />
                      <span>Personalizado</span>
                    </button>
                  )}
                  <div className="pf-custom-tools">
                    <div className="pf-photo-row">
                      <label className="btn-primary pf-upload">
                        {t.avatar_custom ? 'Subir otro' : 'Subir imagen'}
                        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={uploadSprite} disabled={busy} hidden />
                      </label>
                      {t.avatar_custom && (
                        <button type="button" className="btn-ghost" disabled={busy} onClick={() => applySprite({})}>Quitar</button>
                      )}
                    </div>
                    <form className="pf-link" onSubmit={(e) => { e.preventDefault(); if (spriteLink.trim()) applySprite({ url: spriteLink.trim() }); }}>
                      <input value={spriteLink} placeholder="…o pega el enlace de una imagen (https://…)"
                        onChange={(e) => setSpriteLink(e.target.value)} />
                      <button type="submit" className="btn-ghost" disabled={busy || !/^https?:\/\//i.test(spriteLink.trim())}>Usar enlace</button>
                    </form>
                    <small className="muted">Mejor un PNG o GIF con fondo transparente, de cuerpo entero. Se guarda al momento.</small>
                  </div>
                </div>
              </div>
              {SPRITE_GROUPS.map((g) => (
                <div key={g.title} className="pf-sprite-group">
                  <h4>{g.title}</h4>
                  <div className="pf-sprites">
                    {g.items.map(([id, name]) => (
                      <button key={id} type="button" className={`pf-sprite-btn ${f.avatar_sprite === id ? 'on' : ''}`}
                        aria-pressed={f.avatar_sprite === id} title={name} onClick={() => set('avatar_sprite', id)}>
                        <img src={spriteUrl(id)} alt="" loading="lazy"
                          onError={(e) => { e.currentTarget.parentElement.style.display = 'none'; }} />
                        <span>{name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </section>

            <section className="pf-sec tone-pink">
              <h3>🎨 Color</h3>
              <p className="muted">Pinta todo lo tuyo: estadísticas, barras, duelos, filtros y bordes.</p>
              <div className="pf-palette">
                {PALETTE.map((c) => (
                  <button key={c} type="button" className={`pf-swatch ${low(f.color) === c ? 'on' : ''}`} style={{ background: c }}
                    aria-label={`Color ${c}`} aria-pressed={low(f.color) === c} onClick={() => set('color', c)} />
                ))}
                <label className="pf-custom" title="Cualquier color">
                  <input type="color" value={f.color} onChange={(e) => set('color', e.target.value)} />
                  <span>Otro…</span>
                </label>
              </div>
            </section>

            <section className="pf-sec tone-green">
              <h3>✏️ Nombre y frase</h3>
              <label className="pf-field">
                Nombre para mostrar
                <input value={f.display_name} maxLength={40} placeholder={t.name}
                  onChange={(e) => set('display_name', e.target.value)} />
                <small className="muted">Sigues entrando como <b>{t.name}</b>; tus bitácoras y leyendas no cambian.</small>
              </label>
              <label className="pf-field">
                Título o frase
                <input value={f.title} maxLength={60} placeholder="Ej. Maestro Pokémon"
                  onChange={(e) => set('title', e.target.value)} />
              </label>
              <div className="pf-chips">
                {TITLE_IDEAS.map((x) => (
                  <button key={x} type="button" onClick={() => set('title', x)}>{x}</button>
                ))}
              </div>
            </section>

            <section className="pf-sec tone-gold">
              <h3>🐾 Pokémon compañero</h3>
              <p className="muted">Elige uno de tus leyendas; sale junto a tu nombre.</p>
              {myLegends.length === 0 ? <p className="muted">Todavía no tienes leyendas.</p> : (
                <div className="pf-buddies">
                  <button type="button" className={`pf-buddy-btn ${!f.buddy_name ? 'on' : ''}`}
                    onClick={() => setF((p) => ({ ...p, buddy_name: '', buddy_image: '' }))}>
                    <span className="pf-buddy-none">✕</span><span>Ninguno</span>
                  </button>
                  {myLegends.slice(0, 24).map((l) => {
                    const on = low(f.buddy_name) === low(l.nickname) && f.buddy_image === (l.image_url || '');
                    return (
                      <button key={l.key} type="button" className={`pf-buddy-btn ${on ? 'on' : ''}`} aria-pressed={on}
                        style={{ '--tc': l.type1_color || '#64748b' }}
                        onClick={() => setF((p) => ({ ...p, buddy_name: l.nickname, buddy_image: l.image_url || '' }))}>
                        {l.image_url ? <img src={api.imageSrc(l.image_url)} alt="" loading="lazy" /> : <span className="pf-buddy-none">?</span>}
                        <span>{l.nickname}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            <div className="pf-savebar">
              {msg && <span className="pf-ok">✅ {msg}</span>}
              <button type="button" className="btn-ghost" disabled={!dirty || busy} onClick={() => setF(formOf(t))}>Deshacer</button>
              <button type="button" className="btn-primary" disabled={!dirty || busy} onClick={save}>
                {busy ? 'Guardando…' : 'Guardar perfil'}
              </button>
            </div>

            <form className="pf-sec tone-red" onSubmit={savePassword}>
              <h3>🔒 Contraseña</h3>
              <div className="pf-pw">
                <label className="pf-field">Actual
                  <input type="password" autoComplete="current-password" value={pw.current}
                    onChange={(e) => setPw({ ...pw, current: e.target.value })} />
                </label>
                <label className="pf-field">Nueva
                  <input type="password" autoComplete="new-password" minLength={4} value={pw.password}
                    onChange={(e) => setPw({ ...pw, password: e.target.value })} />
                </label>
                <label className="pf-field">Repite la nueva
                  <input type="password" autoComplete="new-password" minLength={4} value={pw.again}
                    onChange={(e) => setPw({ ...pw, again: e.target.value })} />
                </label>
              </div>
              <div className="pf-pw-foot">
                {pwMsg && <span>{pwMsg}</span>}
                <button type="submit" className="btn-primary" disabled={!pw.current || pw.password.length < 4}>Cambiar contraseña</button>
              </div>
            </form>
          </div>
        )}
      </main>
    </>
  );
}
