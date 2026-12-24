import { useEffect, useState } from 'react';
import { fetchPokemonInfo, formFromImage } from './pokeapi';

// Formas del Pokémon (Gastrodon Mar Este/Oeste, regionales…) para los formularios de bitácora y
// Hall de la Fama. load() consulta PokéAPI con el género y la forma elegidos (sin internet: datos de la app, sin formas).
export default function usePokeInfo(initial) {
  const [forms, setForms] = useState([]);
  const [form, setForm] = useState('');

  // Al editar: busca sus formas y preselecciona la que corresponde a su imagen
  useEffect(() => {
    if (!initial?.species) return;
    let alive = true;
    fetchPokemonInfo(initial.species, { gender: initial.gender })
      .then((info) => {
        if (!alive) return;
        setForms(info.forms);
        setForm(formFromImage(info, initial.image_url) || info.form);
      })
      .catch(() => { /* sin formas que elegir */ });
    return () => { alive = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const load = async (f, nextForm = form) => {
    const info = await fetchPokemonInfo(f.species, { gender: f.gender, form: nextForm });
    setForms(info.forms);
    setForm(info.form);
    return info;
  };

  // Al elegir un Pokémon de la bitácora: su forma sale de su imagen (no se cambia la imagen guardada)
  const loadSaved = async (f) => {
    let info = await fetchPokemonInfo(f.species, { gender: f.gender });
    const saved = formFromImage(info, f.image_url) || info.form;
    if (saved !== info.form) info = await fetchPokemonInfo(f.species, { gender: f.gender, form: saved });
    setForms(info.forms);
    setForm(saved);
    return info;
  };

  return { forms, form, setForm, load, loadSaved };
}
