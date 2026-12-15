import { useEffect, useRef, useState } from 'react';
import usePokeInfo from '../usePokeInfo';
import FormSelect from './FormSelect';
import BitacoraPicker from './BitacoraPicker';
import { FormSection, PokePreview, GenderPicker, ShinySwitch, TypePicker } from './FormParts';

const MEDAL = { 1: '🥇', 2: '🥈', 3: '🥉' };

export default function ChampionForm({
  initial, pokemonTypes, natures, trainers = [], defaultTrainer, onSave, onCancel,
  logPokemon, taken = [], defaultPosition,
}) {
  const [f, setF] = useState({
    nickname: initial?.nickname || '',
    species: initial?.species || '',
    gender: initial?.gender || 'M',
    image_url: initial?.image_url || '',
    type1_id: initial?.type1_id || '',
    type2_id: initial?.type2_id || '',
    ability: initial?.ability || '',
    ability_description: initial?.ability_description || '',
    nature_id: initial?.nature_id || '',
    summary: initial?.summary || '',
    shiny: initial?.shiny || false,
    trainer: initial?.trainer || defaultTrainer || trainers[0] || '',
    position: initial?.position || defaultPosition || '',
  });
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [picked, setPicked] = useState(null);
  const { forms, form, setForm, load, loadSaved } = usePokeInfo(initial);
  const lastSpecies = useRef((initial?.species || '').trim().toLowerCase());

  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const typeId = (name) =>
    pokemonTypes.find((t) => t.name.toLowerCase() === name)?.id || '';

  // quiet = la carga automática mientras escribes: si no encuentra la especie no dice nada
  const autofill = async (quiet = false) => {
    if (!f.species.trim()) return quiet ? null : setMsg('Escribe primero el nombre del Pokémon.');
    lastSpecies.current = f.species.trim().toLowerCase();
    setLoading(true);
    setMsg('');
    try {
      const info = await load(f);
      setF((p) => ({
        ...p,
        species: info.species || p.species,
        image_url: (p.shiny ? info.shinyImage : info.image) || p.image_url,
        type1_id: typeId(info.types[0]),
        type2_id: info.types[1] ? typeId(info.types[1]) : '',
        ability: info.ability,
        ability_description: info.description,
      }));
      setMsg('✔ Datos cargados. Revisa y ajusta lo que necesites.');
    } catch (e) {
      setMsg(quiet ? '' : `⚠ ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Elegir un Pokémon de la bitácora: copia apodo, especie, género, imagen, tipos y shiny,
  // y busca su habilidad en PokéAPI (si no hay internet se deja para escribirla a mano)
  const pick = async (p) => {
    setPicked(p.id);
    lastSpecies.current = (p.species || '').trim().toLowerCase(); // no recargar: conserva su imagen
    const next = {
      ...f,
      nickname: p.nickname,
      species: p.species,
      gender: p.gender || 'M',
      image_url: p.image_url || '',
      type1_id: p.type1_id || '',
      type2_id: p.type2_id || '',
      shiny: !!p.shiny,
    };
    setF(next);
    setMsg(`✔ ${p.nickname} elegido. Buscando su habilidad...`);
    try {
      const info = await loadSaved(next);
      setF((cur) => ({
        ...cur,
        image_url: cur.image_url || (next.shiny ? info.shinyImage : info.image) || '',
        type1_id: cur.type1_id || typeId(info.types[0]),
        type2_id: cur.type1_id ? cur.type2_id : (info.types[1] ? typeId(info.types[1]) : ''),
        ability: info.ability,
        ability_description: info.description,
      }));
      setMsg(`✔ ${p.nickname} elegido. Revisa la habilidad y elige su naturaleza.`);
    } catch {
      setMsg(`✔ ${p.nickname} elegido. No pude cargar su habilidad; escríbela a mano.`);
    }
  };

  // Cambiar shiny, género o forma vuelve a pedir la imagen; la forma también cambia tipos y habilidad
  const refresh = async (next, nextForm) => {
    setF(next);
    if (nextForm !== undefined) setForm(nextForm);
    if (!next.species.trim()) return;
    try {
      const info = await load(next, nextForm);
      setF((p) => ({
        ...p,
        image_url: (next.shiny ? info.shinyImage : info.image) || p.image_url,
        ...(nextForm !== undefined && {
          type1_id: typeId(info.types[0]),
          type2_id: info.types[1] ? typeId(info.types[1]) : '',
          ability: info.ability,
          ability_description: info.description,
        }),
      }));
    } catch {
      /* se queda con la imagen actual */
    }
  };

  // Vista previa en vivo: al dejar de escribir la especie carga imagen, tipos y habilidad solos
  useEffect(() => {
    const sp = f.species.trim().toLowerCase();
    if (sp.length < 3 || sp === lastSpecies.current || !navigator.onLine) return;
    const t = setTimeout(() => autofill(true), 700);
    return () => clearTimeout(t);
  }, [f.species]); // eslint-disable-line react-hooks/exhaustive-deps

  const typeOf = (id) => pokemonTypes.find((t) => String(t.id) === String(id));
  const shownTypes = [typeOf(f.type1_id), typeOf(f.type2_id)].filter(Boolean);
  const nature = natures.find((n) => String(n.id) === String(f.nature_id));

  const submit = (e) => {
    e.preventDefault();
    onSave({
      ...f,
      type1_id: Number(f.type1_id),
      type2_id: f.type2_id ? Number(f.type2_id) : null,
      nature_id: f.nature_id ? Number(f.nature_id) : null,
      position: f.position ? Number(f.position) : null,
    });
  };

  return (
    <form className="form" onSubmit={submit}>
      <PokePreview
        image={f.image_url} nickname={f.nickname} species={f.species}
        types={shownTypes} shiny={f.shiny} loading={loading}
        extra={(f.position || f.ability || nature) && (
          <span className="fp-extra">
            {f.position && <span>{MEDAL[f.position] || '🏅'} #{f.position}</span>}
            {f.ability && <span>💡 {f.ability}</span>}
            {nature && <span>🌿 {nature.name}</span>}
          </span>
        )}
      />

      <FormSection icon="👑" title="Lugar en el Hall" tone="gold">
        {trainers.length > 1 && (
          <label>Hall de la Fama de
            <select value={f.trainer} onChange={set('trainer')}>
              {trainers.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
        )}
        <div className="fp-field">
          <span className="fp-label">Posición <small>(1 = el mejor en la liga · puntos de leyenda si se gana)</small></span>
          <div className="fp-positions" role="radiogroup" aria-label="Posición">
            <button type="button" role="radio" aria-checked={!f.position} className={!f.position ? 'on' : ''}
              onClick={() => setF((p) => ({ ...p, position: '' }))}>
              {initial ? 'Sin cambiar' : 'Siguiente libre'}
            </button>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={String(f.position) === String(n)}
                className={`pos-${n} ${String(f.position) === String(n) ? 'on' : ''}`}
                onClick={() => setF((p) => ({ ...p, position: n }))}>
                <b>{MEDAL[n] || `#${n}`}</b><small>{7 - n} pts</small>
              </button>
            ))}
          </div>
          <p className="form-msg">Si la posición ya la tiene otro campeón, intercambian lugares.</p>
        </div>
      </FormSection>

      {!initial && logPokemon !== undefined && (
        <BitacoraPicker pokemon={logPokemon} taken={taken} selected={picked} onPick={pick} />
      )}

      <FormSection icon="🐾" title="Pokémon" tone="green">
        <div className="form-row">
          <label>Nombre (apodo)
            <input value={f.nickname} onChange={set('nickname')} required placeholder="Fern" />
          </label>
          <label>Pokémon (en inglés)
            <input value={f.species} onChange={set('species')} required placeholder="Venusaur" />
          </label>
        </div>
        <button type="button" className="btn-ghost fp-autofill" onClick={() => autofill()} disabled={loading}>
          {loading ? 'Buscando...' : '✨ Autocompletar imagen, tipos y habilidad'}
        </button>
        {msg && <p className="form-msg">{msg}</p>}
        <div className="form-row">
          <FormSelect forms={forms} form={form} onChange={(v) => refresh(f, v)} />
          <label>Naturaleza
            <select value={f.nature_id} onChange={set('nature_id')}>
              <option value="">— Elegir —</option>
              {natures.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}{n.increased_stat ? ` (▲${n.increased_stat} ▼${n.decreased_stat})` : ' (neutra)'}
                </option>
              ))}
            </select>
          </label>
        </div>
      </FormSection>

      <FormSection icon="🎨" title="Apariencia" tone="blue">
        <GenderPicker value={f.gender} onChange={(g) => refresh({ ...f, gender: g })} />
        <ShinySwitch checked={f.shiny} onChange={(v) => refresh({ ...f, shiny: v })} />
        <TypePicker
          types={pokemonTypes} type1={f.type1_id} type2={f.type2_id} required
          onChange={(a, b) => setF((p) => ({ ...p, type1_id: a, type2_id: b }))}
        />
        <details className="fp-more">
          <summary>🔗 URL de la imagen</summary>
          <input value={f.image_url} onChange={set('image_url')} placeholder="https://..." aria-label="URL de la imagen" />
        </details>
      </FormSection>

      <FormSection icon="📝" title="Su historia" tone="purple">
        <label>Habilidad
          <input value={f.ability} onChange={set('ability')} placeholder="Overgrow" />
        </label>
        <label>Descripción de la habilidad
          <textarea rows={2} value={f.ability_description} onChange={set('ability_description')} />
        </label>
        <label>Resumen del campeón
          <textarea rows={3} value={f.summary} onChange={set('summary')}
            placeholder="El pilar del equipo desde el inicio..." />
        </label>
      </FormSection>

      <div className="form-actions">
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn-primary">Guardar</button>
      </div>
    </form>
  );
}
