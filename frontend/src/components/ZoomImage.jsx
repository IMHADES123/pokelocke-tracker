import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

// Imagen que se ve en grande al tocarla. Se cierra tocando cualquier lado, con ✕ o con Esc.
export default function ZoomImage({ src, alt, caption, ...props }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden'; // que no se mueva la página de atrás
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open]);

  return (
    <>
      <img
        src={src} alt={alt} {...props}
        className={`zoomable ${props.className || ''}`}
        onClick={() => setOpen(true)}
        title="Ver en grande"
      />
      {open && createPortal(
        <div className="zoom-backdrop" onClick={() => setOpen(false)} role="dialog" aria-label={alt}>
          <button className="zoom-close" aria-label="Cerrar">✕</button>
          <img className="zoom-img" src={src} alt={alt} />
          {(caption || alt) && <p className="zoom-caption">{caption || alt}</p>}
        </div>,
        document.body
      )}
    </>
  );
}
