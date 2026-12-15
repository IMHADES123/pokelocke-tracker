import { useState } from 'react';
import usePokeInfo from '../usePokeInfo';
import FormSelect from './FormSelect';
import BitacoraPicker from './BitacoraPicker';

export default function ChampionForm({
  initial, pokemonTypes, natures, trainers = [], defaultTrainer, onSave, onCancel,
  logPokemon, taken = [],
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
    position: initial?.position || '',
  });
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [picked, setPicked] = useState(null);
  const { forms, form, setForm, load, loadSaved } = usePokeInfo(initial);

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
        ability: info.ability,
        ability_description: info.description,
      }));
      setMsg('✔ Datos cargados. Revisa y ajusta lo que necesites.');
    } catch (e) {
      setMsg(`⚠ ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Elegir un Pokémon de la bitácora: copia apodo, especie, género, imagen, tipos y shiny,
  // y busca su habilidad en PokéAPI (si no hay internet se deja para escribirla a mano)
  const pick = async (p) => {
    setPicked(p.id);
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
      <div className="form-row">
        {trainers.length > 1 && (
          <label>Hall de la Fama de
            <select value={f.trainer} onChange={set('trainer')}>
              {trainers.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
        )}
        <label>Posición (1 = el mejor en la liga)
          <select value={f.position} onChange={set('position')}>
            <option value="">{initial ? '— Sin cambiar —' : '— Siguiente libre —'}</option>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>#{n} · {7 - n} pts de leyenda si se gana</option>
            ))}
          </select>
        </label>
      </div>
      <p className="form-msg">Si la posición ya la tiene otro campeón, intercambian lugares.</p>
      {!initial && logPokemon !== undefined && (
        <BitacoraPicker pokemon={logPokemon} taken={taken} selected={picked} onPick={pick} />
      )}
      <div className="form-row">
        <label>Nombre (apodo)
          <input value={f.nickname} onChange={set('nickname')} required placeholder="Fern" />
        </label>
        <label>Pokémon (en inglés)
          <input value={f.species} onChange={set('species')} required placeholder="Venusaur" />
        </label>
      </div>

      <button type="button" className="btn-ghost" onClick={autofill} disabled={loading}>
        {loading ? 'Buscando...' : '✨ Autocompletar imagen, tipos y habilidad'}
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

      <div className="form-row">
        <label>Tipo 1
          <select value={f.type1_id} onChange={set('type1_id')} required>
            <option value="">— Elegir —</option>
            {pokemonTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label>Tipo 2 (opcional)
          <select value={f.type2_id} onChange={set('type2_id')}>
            <option value="">— Ninguno —</option>
            {pokemonTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
      </div>

      <label className="check">
        <input type="checkbox" checked={f.shiny} onChange={(e) => refresh({ ...f, shiny: e.target.checked })} />
        ✨ Es shiny
      </label>

      <label>URL de la imagen
        <input value={f.image_url} onChange={set('image_url')} placeholder="https://..." />
      </label>
      {f.image_url && <img className="form-preview" src={f.image_url} alt="Vista previa" />}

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

      <div className="form-actions">
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn-primary">Guardar</button>
      </div>
    </form>
  );
}