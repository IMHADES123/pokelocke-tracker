import { useState } from 'react';
import { imageSrc } from '../api';
import LegendPreview from './LegendPreview';

const MAX_SIDE = 512; // px: suficiente para la tarjeta y pesa poco (~50 KB)
const MAX_GIF = 1.5 * 1024 * 1024;

const readAsDataURL = (file) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(new Error('No se pudo leer la imagen'));
  r.readAsDataURL(file);
});

// Achica la imagen en el navegador y la pasa a WEBP (conserva la transparencia).
// Los GIF se mandan tal cual para no perder la animación.
async function prepareFile(file) {
  if (!file.type.startsWith('image/')) throw new Error('El archivo no es una imagen');
  if (file.type === 'image/gif') {
    if (file.size > MAX_GIF) throw new Error('El GIF pesa demasiado (máximo 1.5 MB)');
    return readAsDataURL(file);
  }
  const src = await readAsDataURL(file);
  const img = await new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error('No se pudo abrir la imagen'));
    i.src = src;
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  const webp = canvas.toDataURL('image/webp', 0.85);
  // Safari viejo no sabe hacer WEBP y devuelve PNG
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png');
}

export default function LegendImageForm({ legend, onSave, onCancel }) {
  const current = legend.custom_image;
  const isUpload = current?.startsWith('/');
  const [mode, setMode] = useState(isUpload ? 'file' : 'url');
  const [url, setUrl] = useState(current && !isUpload ? current : '');
  const [data, setData] = useState(null); // data URL de la imagen subida
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [fileName, setFileName] = useState('');

  const loadFile = async (file) => {
    if (!file) return;
    setFileName(file.name);
    setMsg('');
    try { setData(await prepareFile(file)); } catch (err) { setMsg(err.message); setData(null); }
  };
  const pickFile = (e) => loadFile(e.target.files?.[0]);
  const onDrop = (e) => {
    e.preventDefault();
    setDrag(false);
    loadFile(e.dataTransfer.files?.[0]);
  };

  // Vista previa: lo nuevo, o lo que ya tiene
  const preview = mode === 'url'
    ? url.trim()
    : data || (isUpload ? imageSrc(current) : '');

  const save = async (body) => {
    setBusy(true);
    setMsg('');
    try { await onSave(body); } catch (err) { setMsg(err.message); } finally { setBusy(false); }
  };

  const submit = (e) => {
    e.preventDefault();
    if (mode === 'url') {
      if (!url.trim()) return setMsg('Pega la URL de la imagen');
      return save({ url: url.trim() });
    }
    if (!data) return setMsg(isUpload ? 'Elige otra imagen para cambiarla' : 'Elige una imagen');
    save({ data });
  };

  const shown = legend.image_url ? imageSrc(legend.image_url) : '';

  return (
    <form className="form" onSubmit={submit}>
      <LegendPreview
        before={shown}
        image={preview || shown}
        nickname={legend.nickname}
        species={legend.species?.[0]}
        trainer={legend.trainer}
        total={legend.total}
      />

      <div className="lgi-tabs" role="tablist" aria-label="Cómo poner la imagen">
        <button type="button" role="tab" aria-selected={mode === 'url'} className={mode === 'url' ? 'on' : ''}
          onClick={() => setMode('url')}>🔗 Pegar URL</button>
        <button type="button" role="tab" aria-selected={mode === 'file'} className={mode === 'file' ? 'on' : ''}
          onClick={() => setMode('file')}>📤 Subir imagen</button>
        <span className="lgi-tab-glow" style={{ '--i': mode === 'url' ? 0 : 1 }} aria-hidden="true" />
      </div>

      {mode === 'url' ? (
        <label>URL de la imagen (PNG, JPG, WEBP o GIF)
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..."
            inputMode="url" />
        </label>
      ) : (
        <label
          className={`lgi-drop ${drag ? 'drag' : ''} ${data ? 'has' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={onDrop}
        >
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={pickFile} />
          <span className="lgi-drop-icon" aria-hidden="true">{data ? '✅' : '🖼️'}</span>
          <strong>{data ? fileName || 'Imagen lista' : 'Toca para elegir una imagen'}</strong>
          <small>{data ? 'Toca para cambiarla' : 'o arrástrala aquí · PNG, JPG, WEBP o GIF (máx. 1.5 MB)'}</small>
        </label>
      )}

      {preview && mode === 'url' && (
        <img className="lgi-probe" src={preview} alt=""
          onError={() => setMsg('No se pudo cargar esa URL; revisa que sea una imagen')}
          onLoad={() => setMsg('')} />
      )}
      {msg && <p className="error" style={{ padding: 0 }}>⚠ {msg}</p>}
      <p className="form-msg">
        💾 La ven los dos y se queda hasta que la cambies o la quites; si la quitas vuelve la de PokéAPI.
      </p>

      <div className="form-actions">
        {current && (
          <button type="button" className="btn-danger" disabled={busy}
            style={{ marginRight: 'auto' }}
            onClick={() => window.confirm('¿Quitar la imagen personalizada? Volverá la de PokéAPI.')
              && save({ url: '' })}>
            Quitar
          </button>
        )}
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}
