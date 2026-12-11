import { useEffect, useState } from 'react';
import { fetchPokemonInfo, formFromImage } from './pokeapi';

// Formas del Pokémon (Gastrodon Mar Este/Oeste, regionales…) para los formularios de bitácora y
// Hall de la Fama. load() consulta PokéAPI con el género y la forma elegidos.
export default function usePokeInfo(initial) {
  const [forms, setForms] = useState([]);
  const [form, setForm] = useState('');

  // Al editar: busca sus formas y preselecciona la que corresponde a su imagen
  useEffect(() => {
    if (!initial?.species || !navigator.onLine) return;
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

  return { forms, form, setForm, load };
}
