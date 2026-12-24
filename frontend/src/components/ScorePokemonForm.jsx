import { useEffect, useRef, useState } from 'react';
import usePokeInfo from '../usePokeInfo';
import FormSelect from './FormSelect';
import { FormSection, PokePreview, Stepper, GenderPicker, ShinySwitch, TypePicker } from './FormParts';

// frozen: Pokémon muerto o del Historial: se edita la ficha, pero no lo que da puntos
export default function ScorePokemonForm({ initial, pokemonTypes, onSave, onCancel, onDelete, frozen }) {
  const [f, setF] = useState({
    nickname: initial?.nickname || '',
    species: initial?.species || '',
    gender: initial?.gender || 'M',
    image_url: initial?.image_url || '',
    type1_id: initial?.type1_id || '',
    type2_id: initial?.type2_id || '',
    kills: initial?.kills ?? 0,
    assists: initial?.assists ?? 0,
    mvps: initial?.mvps ?? 0,
    shiny: initial?.shiny || false,
    death_cause: initial?.death_cause || '',
  });
  // Especie + género + shiny para los que ya se cargaron imagen y tipos; si al guardar no coincide
  // (p. ej. sin internet), se completan solos con PokéAPI al sincronizar
  const infoKey = (x) => `${x.species.trim().toLowerCase()}|${x.gender}|${!!x.shiny}`;
  const [filled, setFilled] = useState(initial ? infoKey(f) : '');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const { forms, form, setForm, load } = usePokeInfo(initial);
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
      }));
      setFilled(infoKey({ ...f, species: info.species || f.species }));
      setMsg(info.offline ? '✔ Imagen y tipos cargados (sin internet: forma normal).' : '✔ Imagen y tipos cargados.');
    } catch (e) {
      if (quiet) return setMsg('');
      setMsg(e instanceof TypeError
        ? '📴 Sin internet: guarda así y la imagen y los tipos se completan solos al volver la conexión.'
        : `⚠ ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Cambiar shiny, género o forma vuelve a pedir la imagen (la forma también cambia los tipos)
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
        }),
      }));
      setFilled(infoKey(next));
    } catch {
      /* se queda con la imagen actual */
    }
  };

  // Vista previa en vivo: al dejar de escribir la especie carga imagen y tipos solo
  useEffect(() => {
    const sp = f.species.trim().toLowerCase();
    if (sp.length < 3 || sp === lastSpecies.current) return;
    const t = setTimeout(() => autofill(true), 700);
    return () => clearTimeout(t);
  }, [f.species]); // eslint-disable-line react-hooks/exhaustive-deps

  const typeOf = (id) => pokemonTypes.find((t) => String(t.id) === String(id));
  const shownTypes = [typeOf(f.type1_id), typeOf(f.type2_id)].filter(Boolean);
  const setNum = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const submit = (e) => {
    e.preventDefault();
    onSave({
      ...f,
      type1_id: f.type1_id ? Number(f.type1_id) : null,
      type2_id: f.type2_id ? Number(f.type2_id) : null,
      kills: Number(f.kills) || 0,
      assists: Number(f.assists) || 0,
      mvps: Number(f.mvps) || 0,
      _fill: !!initial && infoKey(f) !== filled, // cambió especie o shiny sin recargar imagen
    });
  };

  return (
    <form className="form" onSubmit={submit}>
      <PokePreview
        image={f.image_url} nickname={f.nickname} species={f.species}
        types={shownTypes} shiny={f.shiny} loading={loading}
      />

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
          {loading ? 'Buscando...' : '✨ Autocompletar imagen y tipos'}
        </button>
        {msg && <p className="form-msg">{msg}</p>}
        <FormSelect forms={forms} form={form} onChange={(v) => refresh(f, v)} />
      </FormSection>

      <FormSection icon="🎨" title="Apariencia" tone="blue">
        <GenderPicker value={f.gender} onChange={(g) => refresh({ ...f, gender: g })} />
        <ShinySwitch checked={f.shiny} disabled={frozen} onChange={(v) => refresh({ ...f, shiny: v })} />
        <TypePicker
          types={pokemonTypes} type1={f.type1_id} type2={f.type2_id}
          onChange={(a, b) => setF((p) => ({ ...p, type1_id: a, type2_id: b }))}
        />
        <details className="fp-more">
          <summary>🔗 URL de la imagen</summary>
          <input value={f.image_url} onChange={set('image_url')} placeholder="https://..." aria-label="URL de la imagen" />
        </details>
      </FormSection>

      <FormSection icon="📊" title="Puntos" tone="gold">
        <div className="fp-steppers">
          <Stepper icon="⚔️" label="Kills" value={f.kills} onChange={setNum('kills')} disabled={frozen} />
          <Stepper icon="🤝" label="Asistencias" value={f.assists} onChange={setNum('assists')} disabled={frozen} />
          <Stepper icon="⭐" label="MVP" value={f.mvps} onChange={setNum('mvps')} disabled={frozen} />
        </div>
        {initial?.is_dead && (
          <label className="fp-field">
            <span className="fp-label">💀 ¿Quién o qué lo derrotó?</span>
            <input type="text" maxLength={120} placeholder="Ej. Gyarados de Misty" value={f.death_cause}
              onChange={(e) => setF((x) => ({ ...x, death_cause: e.target.value }))} />
          </label>
        )}
        {frozen && (
          <p className="form-msg">
            {initial?.is_dead ? 'Está muerto' : 'Es del Historial'}: puedes cambiar nombre, especie,
            género, imagen y tipos, pero no gana puntos (kills, asistencias, MVP y shiny se quedan igual).
          </p>
        )}
      </FormSection>

      <div className="form-actions">
        {onDelete && (
          <button type="button" className="btn-danger" onClick={onDelete}
            style={{ marginRight: 'auto' }}>
            Eliminar
          </button>
        )}
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn-primary">Guardar</button>
      </div>
    </form>
  );
}
