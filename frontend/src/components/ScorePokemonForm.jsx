import { useState } from 'react';
import usePokeInfo from '../usePokeInfo';
import FormSelect from './FormSelect';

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
  });
  // Especie + género + shiny para los que ya se cargaron imagen y tipos; si al guardar no coincide
  // (p. ej. sin internet), se completan solos con PokéAPI al sincronizar
  const infoKey = (x) => `${x.species.trim().toLowerCase()}|${x.gender}|${!!x.shiny}`;
  const [filled, setFilled] = useState(initial ? infoKey(f) : '');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const { forms, form, setForm, load } = usePokeInfo(initial);

  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const typeId = (name) =>
    pokemonTypes.find((t) => t.name.toLowerCase() === name)?.id || '';

  const autofill = async () => {
    if (!f.species.trim()) return setMsg('Escribe primero el nombre del Pokémon.');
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
      setMsg('✔ Imagen y tipos cargados.');
    } catch (e) {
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
      <div className="form-row">
        <label>Nombre (apodo)
          <input value={f.nickname} onChange={set('nickname')} required placeholder="Fern" />
        </label>
        <label>Pokémon (en inglés)
          <input value={f.species} onChange={set('species')} required placeholder="Venusaur" />
        </label>
      </div>

      <button type="button" className="btn-ghost" onClick={autofill} disabled={loading}>
        {loading ? 'Buscando...' : '✨ Autocompletar imagen y tipos'}
      </button>
      {msg && <p className="form-msg">{msg}</p>}

      <div className="form-row">
        <FormSelect forms={forms} form={form} onChange={(v) => refresh(f, v)} />
        <label>Género
          <select value={f.gender} onChange={(e) => refresh({ ...f, gender: e.target.value })}>
            <option value="M">♂ Macho</option>
            <option value="F">♀ Hembra</option>
            <option value="N">Sin género</option>
          </select>
        </label>
        <label>Tipo 1
          <select value={f.type1_id} onChange={set('type1_id')}>
            <option value="">— Ninguno —</option>
            {pokemonTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label>Tipo 2
          <select value={f.type2_id} onChange={set('type2_id')}>
            <option value="">— Ninguno —</option>
            {pokemonTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
      </div>

      <label className="check">
        <input type="checkbox" checked={f.shiny} disabled={frozen} onChange={(e) => refresh({ ...f, shiny: e.target.checked })} />
        ✨ Es shiny
      </label>

      <label>URL de la imagen
        <input value={f.image_url} onChange={set('image_url')} placeholder="https://..." />
      </label>
      {f.image_url && <img className="form-preview" src={f.image_url} alt="Vista previa" />}

      <div className="form-row">
        <label>Kills
          <input type="number" min="0" value={f.kills} onChange={set('kills')} disabled={frozen} />
        </label>
        <label>Asistencias
          <input type="number" min="0" value={f.assists} onChange={set('assists')} disabled={frozen} />
        </label>
        <label>MVP
          <input type="number" min="0" value={f.mvps} onChange={set('mvps')} disabled={frozen} />
        </label>
      </div>

      {frozen && (
        <p className="form-msg">
          {initial?.is_dead ? 'Está muerto' : 'Es del Historial'}: puedes cambiar nombre, especie,
          género, imagen y tipos, pero no gana puntos (kills, asistencias, MVP y shiny se quedan igual).
        </p>
      )}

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