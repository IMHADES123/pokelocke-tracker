import { femaleArtwork } from './data/genderDiff';
import { loadGuia, findExact, artwork } from './guia';

const API = 'https://pokeapi.co/api/v2';
const norm = (s) => s.trim().toLowerCase().replace(/[.'’:]/g, '').replace(/\s+/g, '-');

// Las consultas se recuerdan mientras la página está abierta (cambiar género, shiny o forma
// no vuelve a pedir lo mismo). Sin internet fetch lanza TypeError, que los formularios detectan.
// Con internet muy lento o caído a medias PokéAPI puede no contestar nunca: a los 8 s se da por
// "sin conexión" (TypeError) y se usan los datos de la app.
const TIMEOUT = 8000;
const memo = new Map();
function getJson(url) {
  if (!memo.has(url)) {
    const req = fetch(url, { signal: AbortSignal.timeout(TIMEOUT) })
      .catch(() => { throw new TypeError('Sin conexión con PokéAPI'); });
    memo.set(url, req.then((r) => {
      if (!r.ok) throw Object.assign(new Error(`PokéAPI ${r.status}`), { status: r.status });
      return r.json();
    }));
    memo.get(url).catch(() => memo.delete(url));
  }
  return memo.get(url);
}
const tryJson = (url) => getJson(url).catch((e) => { if (e instanceof TypeError) throw e; return null; });

// Acepta especie ("Jellicent"), Pokémon ("vulpix-alola") o forma ("gastrodon-east")
async function resolve(species) {
  const name = norm(species);
  const poke = await tryJson(`${API}/pokemon/${name}`);
  if (poke) return { poke, form: poke.is_default ? null : poke.name };
  const sp = await tryJson(`${API}/pokemon-species/${name}`); // ej: jellicent → jellicent-male
  if (sp) return { poke: await getJson(sp.varieties.find((v) => v.is_default).pokemon.url), form: null };
  const f = await tryJson(`${API}/pokemon-form/${name}`);
  if (f) return { poke: await getJson(f.pokemon.url), form: f.name };
  throw new Error('No encontré ese Pokémon. Escríbelo en inglés (ej: Salamence).');
}

const esName = (list) =>
  list?.find((n) => n.language.name === 'es-419')?.name || list?.find((n) => n.language.name === 'es')?.name;
const pretty = (s) => s.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

// Formas que se eligen al registrar: cosméticas (Gastrodon Mar Este/Oeste, Vivillon…) y regionales
// (Alola, Galar, Hisui, Paldea). Sin megas, Gigamax ni formas de combate; macho/hembra va por el género.
async function formOptions(sp) {
  const def = await getJson(sp.varieties.find((v) => v.is_default).pokemon.url);
  const urls = [
    ...def.forms.map((f) => f.url),
    ...sp.varieties.filter((v) => !v.is_default).map((v) => `${API}/pokemon-form/${v.pokemon.name}`),
  ];
  const all = (await Promise.all(urls.map(tryJson))).filter(Boolean);
  const opts = all
    .filter((f) => !f.is_battle_only && !f.is_mega && !/-(gmax|totem|male|female)$|-totem-/.test(f.name))
    .map((f) => ({
      name: f.name,
      label: esName(f.form_names) || (f.form_name ? pretty(f.form_name) : 'Normal'),
      sprites: f.sprites,
      types: f.types?.map((t) => t.type.name),
      pokemon: f.pokemon.url,
    }));
  return opts.length > 1 ? opts : [];
}

const art = (spr, shiny) => {
  const o = spr?.other?.['official-artwork'];
  const h = spr?.other?.home;
  return shiny
    ? o?.front_shiny || h?.front_shiny || spr?.front_shiny
    : o?.front_default || h?.front_default || spr?.front_default;
};

// Imagen (normal y shiny), tipos y habilidad según género y forma.
// Devuelve también las formas para elegir (forms) y la elegida (form).
async function remoteInfo(species, { gender, form } = {}) {
  const r = await resolve(species);
  const sp = await getJson(r.poke.species.url);
  const forms = await formOptions(sp);
  const chosen = forms.find((f) => f.name === (form || r.form)) || null;
  const isBase = !chosen || chosen === forms[0];

  // Pokémon del que salen tipos y habilidad: la forma elegida, o la variedad hembra si existe
  let poke = r.poke;
  const idOf = (url) => Number(url.split('/').filter(Boolean).pop());
  if (chosen && idOf(chosen.pokemon) !== poke.id) {
    poke = await getJson(chosen.pokemon);
  } else if (isBase && gender === 'F') {
    const fem = sp.varieties.find((v) => v.pokemon.name.endsWith('-female'));
    if (fem) poke = await getJson(fem.pokemon.url);
  }

  const spr = chosen ? chosen.sprites : poke.sprites;
  const female = gender === 'F' && isBase;
  const image = (female && femaleArtwork(sp.id)) || art(spr, false) || art(poke.sprites, false);
  const shinyImage = (female && femaleArtwork(sp.id, true)) || art(spr, true) || art(poke.sprites, true) || image;
  const types = chosen?.types?.length ? chosen.types : poke.types.map((t) => t.type.name);

  const entry = poke.abilities.find((a) => !a.is_hidden) || poke.abilities[0];
  let ability = entry.ability.name;
  let description = '';
  try {
    const ar = await getJson(entry.ability.url);
    const nameEn = ar.names.find((n) => n.language.name === 'en');
    const es = ar.flavor_text_entries.find((f) => f.language.name === 'es');
    const en = ar.effect_entries.find((e) => e.language.name === 'en');
    ability = nameEn?.name || ability;
    description = (es?.flavor_text || en?.short_effect || '').replace(/\s+/g, ' ');
  } catch {
    /* si falla, se escribe a mano */
  }
  return {
    image, shinyImage, types, ability, description,
    forms: forms.map(({ name, label }) => ({ name, label })),
    form: chosen?.name || (forms[0]?.name ?? ''),
    // Si se escribió una forma ("gastrodon-east"), se guarda la especie ("Gastrodon")
    species: r.form ? prettyName(sp.name) : null,
    formImages: Object.fromEntries(forms.map((f) => [f.name, [art(f.sprites, false), art(f.sprites, true)]])),
  };
}

// Sin internet (o si PokéAPI no responde) se usan los datos que vienen con la app (src/data/guia.json):
// tipos, habilidad e imagen de la forma normal. Las formas regionales / alternas sí necesitan internet.
async function localPokemon(species) {
  const g = await loadGuia();
  const p = findExact(g, 'p', species) || g.pokemonByKey[norm(species)];
  if (!p) throw new Error('No encontré ese Pokémon. Escríbelo en inglés (ej: Salamence).');
  return { g, p };
}

async function localInfo(species, { gender } = {}) {
  const { g, p } = await localPokemon(species);
  const female = gender === 'F';
  const image = (female && femaleArtwork(p.id)) || artwork(p.id, false);
  const shinyImage = (female && femaleArtwork(p.id, true)) || artwork(p.id, true);
  const first = p.h.find((x) => x > 0) ?? Math.abs(p.h[0] ?? 0);
  const ab = g.abilityById[first];
  return {
    image, shinyImage,
    types: p.t.map((t) => t.toLowerCase()),
    ability: ab?.en || '', description: ab?.d || '',
    forms: [], form: '', species: null, formImages: {},
    offline: true,
  };
}

// Imagen (normal y shiny), tipos y habilidad: de PokéAPI, o de los datos de la app si no hay internet
export async function fetchPokemonInfo(species, opts = {}) {
  try {
    return await remoteInfo(species, opts);
  } catch (e) {
    if (!(e instanceof TypeError)) throw e;
    return localInfo(species, opts);
  }
}

// Forma de un Pokémon ya guardado, según su imagen (para preseleccionarla al editar)
export const formFromImage = (info, url) =>
  Object.entries(info.formImages || {}).find(([, imgs]) => url && imgs.includes(url))?.[0] || null;

// Evoluciones directas de una especie (sin megas ni formas alternas)
export async function fetchEvolutions(species) {
  try {
    return await remoteEvolutions(species);
  } catch (e) {
    if (!(e instanceof TypeError)) throw e;
    // Sin internet: las que evolucionan de esta especie según los datos de la app
    const { g, p } = await localPokemon(species);
    return g.pokemon.filter((x) => x.f === p.id).map((x) => x.k);
  }
}

async function remoteEvolutions(species) {
  const spData = await tryJson(`${API}/pokemon-species/${norm(species)}`);
  if (!spData) throw new Error('No encontré esa especie en PokéAPI.');

  const chain = await getJson(spData.evolution_chain.url);

  // Buscar el nodo de la especie actual dentro de la cadena
  const find = (node) => {
    if (node.species.name === spData.name) return node;
    for (const next of node.evolves_to) {
      const found = find(next);
      if (found) return found;
    }
    return null;
  };
  const node = find(chain.chain);
  if (!node) return [];

  return node.evolves_to.map((n) => n.species.name); // ['ivysaur']
}

export const prettyName = (s) =>
  s.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('-');