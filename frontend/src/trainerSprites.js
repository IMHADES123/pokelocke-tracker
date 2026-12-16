// Personajes para el avatar de cuerpo entero ("Mi perfil" → Personaje).
// Son los sprites de entrenador de Pokémon Showdown; si alguno no carga, la galería lo oculta.
const BASE = 'https://play.pokemonshowdown.com/sprites/trainers/';

export const spriteUrl = (id) => (id && id !== 'custom' ? `${BASE}${id}.png` : null);
export const CUSTOM = 'custom';

// Imagen del personaje de un entrenador: la suya (subida o enlace) si eligió "custom", o la de la galería.
// sprite permite previsualizar una elección aún sin guardar.
export const characterUrl = (t, sprite = t?.avatar_sprite) =>
  sprite === CUSTOM ? (t?.avatar_custom || null) : spriteUrl(sprite);

export const SPRITE_GROUPS = [
  { title: 'Protagonistas', items: [
    ['red', 'Rojo'], ['leaf-gen3', 'Hoja'], ['ethan', 'Eco'], ['lyra', 'Lira'], ['kris', 'Kris'],
    ['brendan', 'Bruno'], ['may', 'Aura'], ['lucas', 'Lucas'], ['dawn', 'Maya'],
    ['hilbert', 'Lucho'], ['hilda', 'Liza'], ['nate', 'Nanuk'], ['rosa', 'Rizzo'],
    ['calem', 'Calem'], ['serena', 'Serena'], ['elio', 'Elio'], ['selene', 'Selene'],
    ['victor', 'Víctor'], ['gloria', 'Gloria'],
  ] },
  { title: 'Rivales y amigos', items: [
    ['blue', 'Azul'], ['silver', 'Plata'], ['barry', 'Israel'], ['n', 'N'], ['hop', 'Paul'],
    ['marnie', 'Roxy'], ['bede', 'Berto'], ['gladion', 'Gladio'], ['lillie', 'Lylia'],
  ] },
  { title: 'Campeones y líderes', items: [
    ['cynthia', 'Cintia'], ['lance', 'Lance'], ['steven', 'Máximo'], ['wallace', 'Plubio'],
    ['iris', 'Iris'], ['alder', 'Mirto'], ['diantha', 'Dianta'], ['leon', 'Lionel'],
    ['misty', 'Misty'], ['brock', 'Brock'], ['erika', 'Erika'], ['sabrina', 'Sabrina'],
    ['raihan', 'Roy'], ['elesa', 'Camila'], ['skyla', 'Gerania'],
  ] },
  { title: 'Villanos', items: [
    ['giovanni', 'Giovanni'], ['archie-gen3', 'Aquiles'], ['maxie-gen3', 'Magno'], ['cyrus', 'Helio'],
    ['ghetsis', 'Ghechis'], ['lysandre', 'Lysson'], ['guzma', 'Guzmán'], ['lusamine', 'Samina'],
  ] },
];

export const spriteName = (id) => {
  for (const g of SPRITE_GROUPS) {
    const hit = g.items.find(([k]) => k === id);
    if (hit) return hit[1];
  }
  return id === 'custom' ? 'Personalizado' : id || '';
};
