import { useState } from 'react';
import { myName, isMine } from '../session';
import { imageSrc } from '../api';
import { FormSection, GenderPicker, Stepper } from './FormParts';
import LegendPreview from './LegendPreview';

const QUICK = [-5, -1, 1, 5, 10];
const fmt = (n) => (n > 0 ? `+${n}` : `${n}`);

export default function LegendForm({ initial, sources, onSave, onCancel }) {
  const locked = Boolean(initial); // la clave no se edita en una leyenda existente
  const [f, setF] = useState({
    nickname: initial?.nickname || '',
    trainer: initial?.trainer || myName(),
    species: Array.isArray(initial?.species) ? initial.species[0] || '' : initial?.species || '',
    evo_line: initial?.evo_line || '',
    gender: initial?.gender || '',
    extra_points: initial?.extra_points ?? 0,
    extra_notes: initial?.extra_notes || '',
  });
  const [pickedImg, setPickedImg] = useState('');
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const mineEntries = sources.entries.map((s, i) => ({ ...s, i })).filter((s) => isMine(s.trainer));

  // Elegir un registro existente rellena nombre, entrenador y especie
  const pick = (e) => {
    const entry = sources.entries[Number(e.target.value)];
    if (!entry) return;
    setPickedImg(entry.image_url || '');
    setF((p) => ({
      ...p,
      nickname: entry.nickname,
      trainer: entry.trainer,
      species: entry.species,
      evo_line: entry.evo_line,
    }));
  };

  // Puntos en vivo: los de sus registros (sin el extra anterior) + el extra nuevo
  const extra = Number(f.extra_points) || 0;
  const base = (Number(initial?.total) || 0) - (Number(initial?.extra_points) || 0);
  const total = Math.round((base + extra) * 10) / 10;
  const image = initial?.image_url ? imageSrc(initial.image_url) : pickedImg;

  const submit = (e) => {
    e.preventDefault();
    onSave({ ...f, extra_points: extra });
  };

  return (
    <form className="form" onSubmit={submit}>
      <LegendPreview
        image={image} nickname={f.nickname} species={f.species} trainer={f.trainer} total={total}
        note={extra ? `${base} de sus hazañas ${fmt(extra)} extra` : null}
      />

      <FormSection icon="🐾" title="Pokémon" tone="green">
        {!locked && mineEntries.length > 0 && (
          <label>Elegir uno ya registrado
            <select defaultValue="" onChange={pick}>
              <option value="">— Escribirlo a mano —</option>
              {mineEntries.map((s) => (
                <option key={s.i} value={s.i}>{s.nickname} ({s.species})</option>
              ))}
            </select>
          </label>
        )}
        <div className="form-row">
          <label>Nombre
            <input value={f.nickname} onChange={set('nickname')} required disabled={locked} />
          </label>
          <label>Pokémon (en inglés)
            <input value={f.species} onChange={set('species')} required disabled={locked} placeholder="Venusaur" />
          </label>
        </div>
        <p className="form-msg">
          {locked
            ? '🔒 El nombre y la línea evolutiva no cambian: así se une con sus registros.'
            : 'Basta cualquier etapa de la línea. La leyenda es única por entrenador, línea evolutiva y nombre.'}
        </p>
        <GenderPicker auto value={f.gender} onChange={(g) => setF((p) => ({ ...p, gender: g }))} />
      </FormSection>

      <FormSection icon="⭐" title="Puntos extra" tone="gold">
        <Stepper icon="🎁" label="Puntos extra (pueden ser negativos)" value={f.extra_points} step={0.5} min={null}
          onChange={(v) => setF((p) => ({ ...p, extra_points: v }))} />
        <div className="lgf-quick" aria-label="Sumar rápido">
          {QUICK.map((n) => (
            <button key={n} type="button" className={n < 0 ? 'neg' : ''}
              onClick={() => setF((p) => ({ ...p, extra_points: Math.round(((Number(p.extra_points) || 0) + n) * 10) / 10 }))}>
              {fmt(n)}
            </button>
          ))}
          {extra !== 0 && (
            <button type="button" className="reset" onClick={() => setF((p) => ({ ...p, extra_points: 0 }))}>↺ 0</button>
          )}
        </div>
        <label>Motivo de los puntos extra
          <textarea rows={2} value={f.extra_notes} onChange={set('extra_notes')}
            placeholder="Aguantó solo contra el campeón de la liga…" />
        </label>
      </FormSection>

      <div className="form-actions">
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn-primary">Guardar</button>
      </div>
    </form>
  );
}
