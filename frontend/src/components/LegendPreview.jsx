import { tierOf } from '../rarity';

// Carta de la leyenda con el marco de su rango, para las ventanas de Editar y Personalizar
export default function LegendPreview({ image, nickname, species, trainer, total, note, before }) {
  const t = tierOf(total);
  return (
    <div className="lgp">
      {before !== undefined && (
        <>
          <div className="lgp-before">
            {before ? <img src={before} alt="Imagen actual" /> : <span className="lgp-empty" />}
            <small>Ahora</small>
          </div>
          <span className="lgp-arrow" aria-hidden="true">➜</span>
        </>
      )}
      <div className={`lg-frame tier-${t.index} lgp-frame`}>
        <div className="lgp-card">
          <span className="lgp-tier">{t.icon} {t.name}</span>
          {image ? <img key={image} src={image} alt="" className="lgp-art" /> : <span className="lgp-empty big" />}
          <strong>{nickname || 'Sin nombre'}</strong>
          <span className="muted">{species || '—'}{trainer ? ` · ${trainer}` : ''}</span>
          <span className="lgp-points">{Number(total) || 0}<small> pts</small></span>
          {t.next && (
            <span className="lgp-bar" title={`Faltan ${t.toNext} para ${t.next.name}`}>
              <span style={{ width: `${t.pct}%` }} />
            </span>
          )}
          {note && <small className="lgp-note">{note}</small>}
        </div>
      </div>
    </div>
  );
}
