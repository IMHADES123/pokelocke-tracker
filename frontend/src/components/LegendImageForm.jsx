import { useState } from 'react';
import { imageSrc } from '../api';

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

  const pickFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMsg('');
    try { setData(await prepareFile(file)); } catch (err) { setMsg(err.message); setData(null); }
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

  return (
    <form className="form" onSubmit={submit}>
      <p className="form-msg">
        La imagen se guarda en el servidor y la ven los dos. Se queda así hasta que la cambies o
        la quites; si la quitas vuelve la de PokéAPI.
      </p>

      <div className="chips">
        <button type="button" className={`chip ${mode === 'url' ? 'on' : ''}`}
          onClick={() => setMode('url')}>Pegar URL</button>
        <button type="button" className={`chip ${mode === 'file' ? 'on' : ''}`}
          onClick={() => setMode('file')}>Subir imagen</button>
      </div>

      {mode === 'url' ? (
        <label>URL de la imagen
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..."
            inputMode="url" autoFocus />
        </label>
      ) : (
        <label>Imagen (PNG, JPG, WEBP o GIF)
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={pickFile} />
        </label>
      )}

      {preview && (
        <img className="form-preview" src={preview} alt="Vista previa"
          onError={() => mode === 'url' && setMsg('No se pudo cargar esa URL; revisa que sea una imagen')}
          onLoad={() => setMsg('')} />
      )}
      {msg && <p className="error" style={{ padding: 0 }}>⚠ {msg}</p>}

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
