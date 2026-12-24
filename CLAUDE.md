# PokéLocke Tracker — contexto del proyecto

App web privada para que Miguel (entrenador "Hades") y su novia (entrenadora "Kore") registren sus retos Locke de Pokémon
(Nuzlocke, Hardlocke, Randomlocke, Ruletalocke, Megalocke…): partidas, Hall de la Fama, bitácoras de
puntuación, vidas compartidas y un ranking histórico de "Leyendas". Todo el texto de la UI, comentarios
y mensajes de error está en **español**; mantenlo así.

## Stack y estructura

```
backend/   Node + Express 5 + pg (CommonJS). Entrada: src/app.js
  src/middleware/errors.js Manejador de errores global (JSON en español)
  src/config/db.js        Pool de Postgres (DATABASE_URL con SSL, o DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME)
  src/routes/*.js         Rutas finas → controladores
  src/controllers/*.js    SQL escrito a mano con parámetros ($1…)
  src/utils/evoLine.js    Línea evolutiva (primera etapa): reusa la de la BD (lineFor) o consulta PokéAPI con caché y reintentos
  src/utils/series.js     Cálculo de vidas (series Megalocke y vidas propias)
  scripts/backfillLines.js Rellena evo_line de registros viejos
frontend/  React 19 + Vite 8 + React Router 7 (ESM). Lint: oxlint. Despliegue: Vercel (vercel.json)
  src/api.js              Cliente fetch; manda `Authorization: Bearer <token>` (sesión en localStorage)
  src/offline.js          Modo sin conexión: caché de GET en localStorage y cola de cambios (bitácoras, lockes, Hall)
  src/components/OfflineBar.jsx  Aviso sin conexión / pendientes / cambios que fallaron al subir
  src/session.js          Sesión: getSession, myName, isMine(...nombres), logout
  src/components/OwnerFilter.jsx  Filtro "Mío / <el otro> / Todos" + useTrainers() + passes()
  src/pokeapi.js          Autocompletar (imagen normal/shiny, tipos, habilidad) y evoluciones
  src/sections.js         Secciones del menú (main = pestaña en PC, mobile = barra de abajo en celular, el resto en "Más")
  src/components/NavTabs.jsx  Pestañas con íconos (PC) y barra fija abajo (celular, ≤760 px); Icon.jsx = íconos SVG
  src/pages/*.jsx         Login, Mostrar, Administrar, Bitacoras, Historial, Leyendas, Series, TablaTipos, Guia, Estadisticas, Minijuegos
  src/minijuegos.js       Minijuegos: día de México, Pokémon del día con semilla, pistas del Pokédle, preguntas del quiz, marcador
  src/stats.js            Cálculos de Estadísticas (resumen, por tipo/juego, cementerio, supervivencia, combates)
  src/components/Charts.jsx  Gráficas sin librerías (CSS/SVG): Tile, StackedBar, BarList, Donut, Legend
  src/data/typeChart.js   Tabla de efectividad de tipos (estática, Gen 6+), usada por /tipos y /guia
  src/data/guia.json      Índice de la Guía Pokémon (generado con scripts/build-guide-data.mjs desde los CSV de PokéAPI)
  src/guia.js             Guía: carga el índice, búsqueda en inglés/español/latino, movimientos por juego (public/data, sin internet)
  src/components/*.jsx    Formularios (FormParts.jsx), tarjetas, modal (Modal.css), navbar
  src/components/ConfirmDialog.jsx  Ventana de confirmación propia (useConfirm → ask({...}) devuelve promesa); reemplaza window.confirm
  src/components/FateScene.jsx  Escenas a pantalla completa: Giratina se lleva al que muere, Ho-Oh revive
  src/components/ZoomImage.jsx  Imagen que se ve en grande al tocarla (Leyendas, bitácora, Hall de la Fama, Administrar)
  src/components/TrainerAvatar.jsx  Burbuja de un entrenador: su foto de perfil o su inicial sobre su color (úsala siempre)
  src/trainerSprites.js   Personajes de "Mi perfil" (sprites de entrenador de Pokémon Showdown) y spriteUrl
database/  SQL sueltos que se aplican a mano, en este orden:
  schema.sql → seed.sql → scores.sql → legends.sql → legends_v2.sql → trainers_v3.sql
  → megalocke_v4.sql → lives_v5.sql → indexes.sql → duallocke_v6.sql
  → unique_keys_v7.sql → champion_position_v8.sql
  → lives_mode_v9.sql → trainers_v10.sql → duel_battles_v11.sql
  → duel_rounds_v12.sql → female_images_v13.sql → legend_images_v14.sql
  → trainer_colors_v15.sql → death_cause_v16.sql → profile_v17.sql
  → custom_sprite_v18.sql → minigames_v19.sql
```

Comandos: `cd backend && npm run dev` (nodemon, puerto 4000) · `cd frontend && npm run dev` · `npm run lint`.
Variables: backend `.env` (ver `.env.example`, más `ACCESS_KEY`, `AUTH_SECRET`, `FRONTEND_URL`, `DATABASE_URL`);
frontend `VITE_API_URL=http://localhost:4000/api`. No hay tests.

## Despliegue

GitHub (`main`) es la fuente de verdad: cada push despliega el frontend en Vercel y el backend en Render.
La base de datos Postgres está hospedada (servicio por confirmar) y algunos índices se crearon directo en
ella, no en `database/`.

## Seguridad

Perfiles (`trainers_v10.sql`): tabla `trainers` (Hades, Kore) con contraseña scrypt. `/api/auth` es público
(GET /trainers, POST /login); todo lo demás de `/api` exige `Authorization: Bearer <token>` (HMAC con
`AUTH_SECRET`, o `ACCESS_KEY` si falta; dura 60 días). La primera vez que alguien entra crea su contraseña,
y para eso necesita la `ACCESS_KEY` del servidor (si está definida). Un 401 en el frontend borra la sesión.
- Leer: todo es visible para los dos. Escribir: solo lo propio. Middlewares en `src/middleware/auth.js`
  (`ownsLocke`, `ownsLog`, `ownsLogPokemon`, `ownsChampion`, `ownsLegend`, `ownsSeries`) → 403
  "Solo puedes modificar tus propias cosas". En un Duallocke los dos pueden editar/cerrar el locke, pero cada uno
  solo su bitácora y sus campeones.
- Al crear: el entrenador sale de la sesión (bitácora, campeón, serie, leyenda); el locke exige que tú seas
  `trainer` o `trainer2` y que ambos sean perfiles registrados (`utils/trainers.js` → `canonicalTrainer`).

## Modelo de datos

- Catálogos: `locke_types` (name, `lives_mode` = none | optional | required | series, `uses_lives` = usa series,
  `max_logs` = 1 o 2 bitácoras; al crear un tipo desde Mostrar se eligen los tres), `pokemon_types` (18, con color), `natures` (25).
- `lockes`: name, locke_type_id, game, status (`en_curso` | `ganado` | `perdido`), difficulty, rules,
  `trainer` (texto, nombre de un perfil de `trainers`), `trainer2` (solo Duallocke), `series_id` → locke_series,
  `start_lives` (vidas propias; en Duallocke, las de cada entrenador).
- `champions` (Hall de la Fama, máx. 6 por entrenador y locke, validado en backend): `trainer`, `position`, datos del Pokémon,
  habilidad, naturaleza, resumen, shiny, `evo_line`. Cascade al borrar el locke.
  Al añadir uno en Administrar se elige de tu bitácora de ese locke (vivos y muertos, con buscador;
  `components/BitacoraPicker.jsx`, cada fila con el degradado de sus tipos y etiqueta 💚 Vivo / 💀 / Hall): copia apodo, especie, género, imagen, tipos y shiny, y busca la habilidad.
- `score_logs` (bitácora de un locke, con su `trainer`; único por `(locke_id, lower(trainer))`) → `score_pokemon`: kills, assists, mvps, is_dead, died_at, `death_cause`, shiny, evo_line.
- `death_cause` (v16, texto ≤120, opcional): quién o qué lo derrotó. Se escribe en la alerta de 💀 Murió (campo + atajos en chips,
  `DEATH_CHIPS` en Bitacoras.jsx) o en Editar ficha si está muerto; revivir lo borra. Se ve en la ficha del cementerio, en el
  cementerio de Series y en "Los verdugos" de Estadísticas. Si la columna aún no existe, el backend guarda sin motivo (42703)
  y series/stats la leen con `to_jsonb(p)->>'death_cause'`.
- Claves únicas (`unique_keys_v7.sql`): `legends (lower(trainer), evo_line, lower(nickname))` y
  `score_pokemon (log_id, evo_line, lower(nickname))`.
- `duel_battles` (solo Duallocke): combates al mejor de 3 entre los dos entrenadores del locke: `winner`,
  `loser_rounds` (0 = 2-0, 1 = 2-1), `note`; ambos se calculan de sus peleas al guardar. `survivors` solo queda
  en combates viejos (antes de v12). Cascade al borrar el locke.
- `duel_rounds` → duel_battles: las 2 o 3 peleas del combate (`round_no`, `winner`, `survivors` 1..6 = vivos de
  quien ganó esa pelea). 2-0 = las dos primeras del mismo; 1-1 exige la tercera.
- `legends`: ficha manual (nickname, trainer, evo_line, gender, extra_points, extra_notes, `custom_image`).
  `image_url` quedó sin uso (v14 la copió a `custom_image`).
- **Imagen personalizada** (botón "Personalizar leyenda", solo en las propias): `custom_image` es una URL externa
  o `/api/legend-images/<id>?v=<n>` si se subió un archivo (el frontend lo achica a 512 px WEBP; GIF tal cual,
  máx. 1.5 MB). Las subidas viven en `legend_images` (bytea, en Postgres); `GET /api/legend-images/:id` es
  pública porque las `<img>` no mandan token. La leyenda muestra `custom_image` o, si no hay, la imagen del
  último registro (PokéAPI). Ningún proceso automático (autocompletar, imágenes de hembra, evolucionar,
  Editar leyenda) toca `custom_image`; si la leyenda era automática, personalizarla le crea la ficha.
  Se une a lo demás **por texto**: `lower(trainer) + evo_line + lower(nickname)`, sin FK.
- `locke_series`: serie Megalocke (start_lives, bonus_lives, bonus_if_deaths_under, trainer, locke_type_id).

## Reglas de negocio

- **Score** de un Pokémon en bitácora (calculado, no guardado): `kills + assists*0.5 + mvps*3`
  (constante `SCORE_SQL` en scoresController; también repetida en getLog y legendsController).
- **Bitácoras**: solo para lockes `en_curso`. **Un locke = una bitácora por entrenador** (otra partida del
  mismo juego es otro locke, p. ej. "Rojo Fuego Nuzlocke 2"). Límite: 5 bitácoras en curso **por entrenador**.
- **Duallocke** (`max_logs = 2`): lo juegan dos entrenadores (`trainer` y `trainer2`, distintos). Cada uno
  tiene su bitácora, sus vidas (`start_lives − sus muertes`, opcional) y su Hall de la Fama de 6.
  Ganar/perder el locke lo cierra para los dos. Renombrar un entrenador del locke actualiza sus bitácoras y campeones.
- El **entrenador** de un Pokémon (para Leyendas) es el de su bitácora (`score_logs.trainer`) o su campeón
  (`champions.trainer`), no el del locke.
  Cerrar el locke (Se ganó / Se perdió) la manda al Historial.
- **Pokémon congelados** (muertos, o de un locke terminado en el Historial): el dueño puede editar su ficha
  (nombre, especie, género, imagen, tipos) y evolucionarlo, pero **no gana puntos**: `updatePokemon`
  conserva kills, asistencias, MVP y shiny (`pokeState`). En el Historial no hay stats, Murió/Revivir,
  añadir ni borrar; el backend rechaza stats, muertes y Pokémon nuevos si el locke no está `en_curso`.
- **Leyendas** (`GET /api/legends`, calculado al vuelo), agrupando por entrenador + línea evolutiva + apodo:
  - 1 punto por cada 100 de score acumulado en todas sus bitácoras (floor).
  - +2 por cada locke distinto donde fue shiny.
  - Campeón de un locke **ganado**: posición 1→6 puntos … 6→1 punto. La posición (`champions.position`, 1..6,
    única por locke + entrenador) es el ranking que el entrenador le da a su equipo (1 = el que mejor lo hizo
    en la liga). Se elige en el formulario; si está ocupada, los dos campeones intercambian lugar; sin elegir
    toma la primera libre. Los campeones se listan por posición.
  - + extra_points manuales. Aparece si total ≥ 1 o si tiene ficha manual. Orden: total, luego score.
  - En el Detalle, cada bitácora es un enlace a `/bitacoras` (o `/historial` si el locke terminó)
    `?log=<id>&p=<pokemon>`: abre esa bitácora y resalta al Pokémon (`useFocusPokemon.js`).
- **Combates al mejor de 3** (Duallocke): se ven en la bitácora de cada entrenador (y en el Historial, solo lectura)
  con marcador partido en los colores de cada entrenador, tabla tipo liga con filas de su color y lista teñida por el ganador
  (`components/DuelBattles.jsx` + `DuelBattles.css`, `.db-*`). La ventana "Registrar combate" elige ganador con botones de color
  y los vivos con Pokébolas que se encienden del color del ganador. Orden de la tabla: más victorias, luego más
  victorias 2-0, luego más Pokémon vivos sumando las peleas que ganó. Cualquiera de los dos registra/edita/borra,
  solo con el locke `en_curso`.
- **Vidas**: muertes = Pokémon `is_dead` en bitácoras del locke. Las muertes solo importan cuando el locke
  tiene vidas; sin vidas no se registran todas las capturas, así que no se calcula derrota por muertes.
  - Megalocke con serie: `start_lives − muertes de todos sus lockes + bonus`; bonus = bonus_lives por cada
    locke ganado con muertes < bonus_if_deaths_under.
  - Hardlocke (siempre) / Randomlocke (opcional): vidas propias `start_lives − muertes`.
  - Duallocke (opcional): por entrenador. Las filas de locke traen `series` (entrenador 1) y `series2` (entrenador 2).
  - El formulario del locke decide qué mostrar por `lives_mode` del tipo (no por su nombre).
- **Línea evolutiva**: el backend la resuelve con `lineFor` (`utils/evoLine.js`): al editar sin cambiar especie
  conserva la guardada; si la especie ya existe en `score_pokemon`/`champions` reusa su línea; solo para especies
  nuevas consulta PokéAPI, y si no responde devuelve 503 y no guarda. Evolucionar (`PATCH /scores/pokemon/:pid/evolve`) cambia especie/imagen/tipos pero no la línea.
- Especies se escriben **en inglés** (como en PokéAPI).
- **Imagen según género y forma** (`pokeapi.js` → `fetchPokemonInfo(especie, { gender, form })`): la hembra de
  las especies con diferencias de género (`src/data/genderDiff.js`) usa su arte oficial si existe (Frillish,
  Jellicent, Pyroar, Meowstic, Indeedee, Basculegion, Oinkologne) o el modelo de Pokémon HOME (Heracross…).
  Las formas (Gastrodon/Shellos Mar Este/Oeste, Vivillon, regionales…) se eligen en el selector "Forma"
  (`usePokeInfo` + `components/FormSelect.jsx`) de bitácora y Hall de la Fama; no se guardan aparte: la especie
  queda la base ("Gastrodon") y la forma va en `image_url` (al editar se reconoce por la imagen). Sin megas ni
  Gigamax. `female_images_v13.sql` pasó a imagen de hembra lo ya registrado. La Guía tiene botón ♂/♀.

## API (todas bajo /api)

- `auth`: GET /trainers (público, con perfil) · POST /login · GET /me · PUT /password · PUT /profile · PUT /photo · PUT /sprite
- `trainer-photos` / `trainer-sprites`: GET /:id (públicas, foto de perfil y personaje propio subidos)

- `catalogs`: GET pokemon-types, natures, locke-types · POST locke-types
- `lockes`: GET / · GET /full?type_id= · GET /:id · POST / · PUT /:id · PATCH /:id/status · DELETE /:id ·
  POST/PUT/DELETE /:id/champions[/:championId] · GET/POST /:id/battles · PUT/DELETE /:id/battles/:battleId
- `scores`: GET/POST /logs · GET/DELETE /logs/:id · POST /logs/:id/pokemon · PUT /pokemon/:pid ·
  PATCH /pokemon/:pid/stat {field, delta} · PATCH /pokemon/:pid/dead {is_dead, death_cause} · PATCH /pokemon/:pid/evolve ·
  DELETE /pokemon/:pid
- `legends`: GET / · GET /sources · POST / (upsert por clave) · PUT /image {nickname, evo_line, url | data} · PUT /:id · DELETE /:id
- `legend-images`: GET /:id (pública, imagen subida de una leyenda)
- `series`: GET / (cada locke con `dead`) · POST / · PUT /:id · DELETE /:id
- `stats`: GET / (lockes, pokemon de bitácoras, champions y battles en filas compactas; el frontend agrupa)
- `minigames`: GET / ({ today, results }; sin la tabla manda `missing`) · POST / {game, day?, won, attempts, score, detail} (diario repetido → 409)

## Hall de la Fama (/, página Mostrar)

- Encabezado "Salón de la Fama" con conteo (ganados, en curso, perdidos, campeones) del tipo y filtro elegidos.
- Filtro Mío / Kore / Todos en pastillas con avatar e indicador que se desliza (`OwnerFilter`, igual en todas las páginas)
  y tipos de locke como chips (+ "Nuevo tipo"). Ganados primero, luego en curso, luego perdidos.
- Cada locke es una tarjeta, todas plegadas al cargar: ganado con borde dorado, en curso neutra. Muestra los 6 sprites
  del equipo (lugares vacíos con mini Pokébola) y botón Pokébola "Ver campeones". Un locke **perdido** no se
  despliega: lleva 6 calaveritas 💀 y "Sin campeones".
- `ChampionCard`: medalla #1 oro / #2 plata / #3 bronce, brillo con el color de su tipo (dorado si es shiny),
  tipos rellenos (`TypeBadge solid`) y animación escalonada al abrir. Respeta `prefers-reduced-motion`.
- Títulos con la fuente Fredoka (Google Fonts, cae a Inter sin conexión).

## Administrar (/admin)

- `pages/Administrar.jsx` + `pages/Administrar.css` (`.ad-*`). Carga `GET /lockes/full` (lockes con sus campeones).
  Resumen (en curso, ganados, perdidos, campeones; tocar uno filtra), pastillas por estado y tipo, buscador.
- Tarjetas por estado (⏳ en curso azul, 🏆 ganado dorado, 💀 perdido rojo) con chips de tipo/juego/dificultad/vidas y el
  mini equipo de cada entrenador (6 lugares, "N/6"). Botones ✏️ Editar (azul), 👑 Campeones (dorado) y ⋯ → Eliminar.
- Campeones: 6 lugares por posición con medalla; un lugar vacío "+" abre "Añadir campeón" con esa posición (`defaultPosition`).
  En celular "+ Nuevo locke" es botón flotante.

## Ventanas y formularios

- **Editar locke** (`LockeForm.jsx`) y **Editar serie** (SeriesForm en `Series.jsx`): vista previa arriba y `FormSection`
  de color; tipo de locke en chips con su `lockeTypeColor` (`.lk-types`), entrenador(es) en pastillas, estado y dificultad
  en botones (`.lk-status`, `.lk-diff`), vidas con atajos ❤️ y `Stepper`. Estilos en `Modal.css` (`.lk-*`, `.sr-form-*`).

- `components/Modal.jsx` + `Modal.css`: encabezado con color e ícono según el título (o `tone` / `icon`), entrada con
  rebote, hoja desde abajo en celular, Esc / ✕ / tocar afuera cierran y, si hubo cambios, preguntan antes. Guardar y
  Cancelar quedan fijos abajo. En PC el cursor va al primer campo.
- `components/FormParts.jsx`: `PokePreview` (sprite y tipos en vivo), `FormSection`, `Stepper` (− / +), `GenderPicker`,
  `ShinySwitch`, `TypePicker` (chips; 1.º toque = tipo 1). Los usan `ScorePokemonForm` y `ChampionForm`, que además
  cargan imagen y tipos solos 0.7 s después de escribir la especie (si hay internet).
- **Evolucionar** (`EvolveForm.jsx` + `EvolveScene.css`): opciones con su sprite en silueta; al elegir, escena a pantalla
  completa como en los juegos (siluetas que se alternan, destello, revelación con caja de texto). "Detener" la cancela;
  se guarda al tocar "¡Genial!" o solo a los ~4 s. Sin internet o sin imágenes se guarda directo.
- **Leyendas**: `LegendForm` (Editar/Nueva) y `LegendImageForm` (Personalizar) muestran `LegendPreview` (carta con el marco
  de su rango y puntos en vivo); puntos extra con − / + y botones rápidos; Personalizar con pestañas URL / Subir y zona
  para arrastrar. `GET /legends/sources` trae también `image_url`.
- **Color por tipo de locke** (`lockeTypeColor` en `logUtils.js`): Nuzlocke verde, Hardlocke rojo, Randomlocke morado,
  Ruletalocke rosa, Megalocke azul, Duallocke verde agua; los tipos nuevos toman uno fijo por su nombre. Se usa en los
  chips de Mostrar, Administrar, Bitácoras e Historial (`.chip.typed`, `.lk-type`).

## Bitácoras (/bitacoras)

- Cupo de bitácoras en curso como 5 mini Pokébolas por entrenador (`BallMeter`).
- Cada bitácora en curso se trae completa al cargar (también la deja lista sin conexión) para mostrar su equipo
  en la tarjeta (`TeamStrip`: vivos por puntaje, muertos en gris, "+N"), vivos/muertos y MVP.
- Un Duallocke es **una sola tarjeta**: entrenador del locke a la izquierda, `trainer2` a la derecha y en medio el
  marcador de combates (de `GET /lockes/:id/battles`). Cada lado abre su bitácora debajo.
- Acciones Se ganó / Se perdió / Eliminar en el menú ⋯ (`ActionMenu`); un solo botón "Abrir bitácora".
- Bitácora abierta: resumen (vivos, muertos, combates), podio top 3 plegable y plegado por defecto (`.lp-*`), equipo, "Cementerio" desplegable y
  combates al final. En celular "+ Pokémon" es un botón flotante.
- `ScoreCard`: botones de un toque +Kill / +Asist. / +MVP justo debajo del nombre; "Ajustar" muestra filas de color (Kills rojo,
  Asistencias azul, MVP dorado; `.adj-*`) con − / + y atajos −5 / +5 / +10.
- Buscador del equipo (`components/PokemonList.jsx` + `PokemonList.css`, `.pl-*`): lupa, contador ("8 vivos"), orden en chips
  (Más puntos, Más kills, Más MVP, Nombre, Recientes) y filtro por tipo con su color.
- `ActionMenu` (⋯) acepta `title`/`subtitle` (encabezado) e `icon`/`desc` por opción (íconos en cuadro de color por `tone`).
  Acciones de color (`.act-btn`): Ajustar verde agua, Editar ficha azul, Evolución morado, 💀 Murió rojo, 💚 Revivir verde.
  Los muertos llevan calaverita 💀 (junto al nombre, sobre el sprite y en `TeamStrip`) además del gris.

## Historial (/historial)

- `pages/Historial.jsx` + `pages/Historial.css` (`.hx-*`). Resumen (terminados, ganados, perdidos, % victoria, caídos),
  línea de tiempo (🏆/💀 por fecha, racha actual; tocar un punto abre y baja a esa tarjeta), filtros en pastillas
  (resultado y tipo de locke con color), buscador por nombre o juego y orden (reciente, antiguo, más caídos, más vivos).
- Tarjetas doradas (ganado) o rojas (perdido): juego, entrenador, fecha, chips de tipo / Duallocke / vidas, equipo
  (`TeamStrip`, se traen todas las bitácoras terminadas) y barra de supervivencia (😱 si fue brutal).
- "Abrir ficha": vivos, caídos, MVP, podio (`components/LogPodium.jsx`, compartido con Bitácoras; utilidades en
  `src/logUtils.js`), sobrevivientes (solo editar/evolucionar), cementerio y combates del Duallocke.
- "🏆 Ver en el Hall" (solo ganados) lleva a `/?type=<locke_type_id>&locke=<id>`: Mostrar elige ese tipo, abre la
  tarjeta y la resalta. `GET /scores/logs` trae además `game`, `locke_type_id` y `locke_type`.

## Leyendas (/leyendas)

- "Salón de Leyendas": contadores (leyendas, ultra, shiny), "+ Nueva leyenda", filtro Mío / <el otro> / Todos,
  orden Puntos / Score / Shiny (el # se cuenta en ese orden) y buscador por apodo, especie o línea.
- **Rangos** por puntos de leyenda, de 50 en 50 (`src/rarity.js` → `tierOf`, clases CSS `.tier-0`…`.tier-6`):
  Común 0–50 (gris), Poco común 51–100 (verde), Raro 101–150 (azul), Épico 151–200 (morado),
  Especial 201–250 (rosa), Leyenda 251–300 (dorado), Ultra leyenda 301+ (diamante con brillo animado).
- Podio top 3 (oro/plata/bronce) y "Más leyendas" como cartas coleccionables con el marco de su rango y barra hacia
  el siguiente. Al tocar una se abre arriba su panel: stats con íconos, avance de rango, frase (`extra_notes`),
  "Hazañas" (halls y bitácoras, con enlace) y botones Personalizar (morado), Editar (azul) y ⋯ → Restablecer.
- Panel y cartas de "Más leyendas" usan el color del **tipo principal del Pokémon** (`--pc`, de `type1_color` del último registro;
  `GET /api/legends` manda `type1/2` y `type1/2_color`); el rango va en la pastilla. Estadísticas rellenas (Score rojo, Ligas
  dorado, Shiny cian, Extra morado). Cada hazaña lleva el color de su tipo de locke (`lockeTypeColor`, campeón dorado) y un chip
  con su nombre (`locke_type` en runs y halls).

## Series de vidas (/series)

- `pages/Series.jsx` + `pages/Series.css`. Cada serie es una tarjeta con encabezado del color del entrenador y estado
  (💚 Tranquilo / ⚠️ En peligro < 20% / 💀 Sin vidas), anillo "vidas de posibles" (iniciales + bonus ganados) y una vida
  por corazón (❤️ quedan, 💛 bonus, 💀 perdidas; con más de 120 se resume).
- Reto del bonus por locke en curso, camino de lockes (🏆 / 💀 / ⏳), gráfica de vidas (−1 por muerte, +bonus al ganar)
  y cementerio desplegable (enlaza a la bitácora o al Historial con `?log=&p=`).
- `GET /api/series` trae en cada locke `dead` (sus Pokémon muertos). "+ Agregar locke" asigna uno de tus lockes
  sin serie del mismo tipo (`PUT /lockes/:id` con `series_id`). Eliminar va en el menú ⋯.

## Mi perfil (/perfil)

- `pages/Perfil.jsx` + `Perfil.css` (`.pf-*`); se abre tocando tu burbuja de arriba o desde "Más". `?t=Kore` muestra el del otro (solo lectura).
- `profile_v17.sql`: en `trainers` agrega `display_name` (nombre para mostrar; `name` sigue siendo la llave de todo y no cambia),
  `title` (frase), `avatar_sprite` (personaje de cuerpo entero), `photo_url` y `buddy_name`/`buddy_image` (compañero, de sus leyendas);
  tabla `trainer_photos` (bytea, como `legend_images`; el frontend recorta en cuadrado a 256 px WEBP). Si falta el SQL, `/auth/profile`
  y `/auth/photo` responden 409 con el aviso, y `/auth/trainers` sigue funcionando (`SELECT *`).
- Color: paleta de 12 + selector libre; al guardar se actualiza la sesión y `refreshTrainers()` (OwnerFilter.jsx) avisa a todos los `useTrainers`.
- Tarjeta: foto con marco según lockes ganados (bronce 1, plata 3, oro 6, diamante 10), personaje, nombre, frase, compañero, mini ficha
  (ganados, % victoria, kills, mejor leyenda; `trainerProfile` de stats.js) e insignias (los `ACHIEVEMENTS` logrados). Cambiar contraseña.
- Personaje propio (`custom_sprite_v18.sql`): subir imagen (máx. 320 px, conserva transparencia; GIF tal cual, tabla
  `trainer_sprites`) o pegar enlace → `avatar_custom`, y queda elegido con `avatar_sprite = 'custom'`. `characterUrl(t)` en
  trainerSprites.js da la imagen del personaje (galería o propio).
- El personaje sale junto a las victorias en el marcador de los duelos y en el espacio libre de cada lado de la tarjeta
  del Duallocke en Bitácoras (`.dual-sprite`, mirando al centro); el nombre para mostrar en la barra de arriba, duelos y perfil.

## Usuarios y dispositivos

- Kore usa más el celular y Miguel la computadora: toda pantalla debe verse bien en ambos.
- Miguel es **Hades**, su novia es **Kore**. Cada quien entra con su perfil, edita solo lo suyo y ve lo del otro
  con el filtro "Mío / <el otro> / Todos" (en Mostrar, Administrar, Bitácoras, Historial, Leyendas, Series).
- Al migrar (`trainers_v10.sql`) todo lo existente quedó a nombre de Hades; en Duallockes viejos el otro lugar es Kore.

## Modo sin conexión (PWA)

- `vite-plugin-pwa` (vite.config.js): app instalable; el service worker guarda la app, las imágenes y las
  consultas a PokéAPI. Los datos de la API **no** pasan por el service worker: `api.js` guarda cada GET en
  localStorage (`pl_cache:<ruta>`).
- **Lecturas rápidas** (`request` en api.js): si hay copia se devuelve al instante y se revisa el servidor por detrás
  (cada ruta como mucho cada 10 s); si cambió, `announceFresh()` emite `pokelocke:synced` y las páginas recargan con
  `useOnSync`. Así no se espera a que despierte Render. Excepciones: `/auth/*` y los 15 s después de guardar algo
  (`markWrite`) van primero al servidor. Sin copia se espera al servidor; sin conexión queda la copia.
- `warmCache()` (App.jsx, al entrar con sesión) guarda catálogos, lockes, series, bitácoras en curso y leyendas, para que
  Administrar y Bitácoras funcionen sin conexión aunque no se hayan abierto antes.
- Escrituras sin conexión van a la cola `pl_queue` (por entrenador) y se suben **en orden estricto** al volver el internet
  (si una falla, las siguientes esperan a que se corrija o descarte): Pokémon de bitácora (add/update/stat/dead/evolve/delete),
  `log-create`, `locke-create`, `locke-update`, `locke-status`, `champ-add`, `champ-update`, `champ-delete`. Lo nuevo lleva
  id temporal `tmp-…` (campos `lockeId`/`logId`/`pid`/`champId`, mapa en `pl_idmap`) y se remapea al subir.
  `overlayLockes` / `overlayLogs` / `overlayLog` muestran lo pendiente encima de la copia. Crear una serie nueva sí necesita internet.
- Al subir, `completeInfo` completa imagen y tipos (y la habilidad de un campeón) con PokéAPI. Si un intento pudo llegar al
  servidor (`tried`), antes de crear de nuevo se busca si ya existe (`ALREADY` en api.js) para no duplicar.
- **Autocompletar sin internet** (`pokeapi.js`): si PokéAPI no responde, `fetchPokemonInfo` usa el índice de la Guía (tipos,
  habilidad, arte oficial; sin formas, `offline: true`) y `fetchEvolutions` sus evoluciones. Los formularios cargan solos igual.
- **Imágenes sin internet**: los sprites chicos de los 1,025 Pokémon vienen en `public/sprites/<id>.png`, los de hembra en
  `public/sprites/female/<id>.png` y las variedades hembra por su id (~1.1 MB, precache; `scripts/download-sprites.mjs`).
  `src/imageFallback.js` cambia cualquier `<img>` de PokéAPI que falle a ese sprite (hembra si la URL era de hembra).
  `warmImages()` (api.js, 1 vez al día) guarda el arte de sus Pokémon (bitácoras en curso, Hall, leyendas).
- Errores 4xx al subir quedan en la barra (`OfflineBar`) para corregir especie / reintentar / descartar (descartar algo nuevo
  descarta lo que dependía de ello). Sin migraciones de BD.

## Estadísticas (/estadisticas)

- Usa `GET /api/stats` + `GET /api/legends` y agrupa en el navegador según el filtro "Mío / <el otro> / Todos"
  (en Todos compara a los dos lado a lado). Sin conexión muestra lo último guardado (caché de GET) y recarga con `useOnSync`.
- "Probabilidad de victoria" = tasa histórica: ganados / terminados (no es predicción). Un Duallocke cuenta para los dos.
  La racha usa el orden de `created_at` (no se guarda la fecha de cierre).
- Pestañas (General, Pokémon, Hall y Leyendas, Duallocke, Logros) para no saturar. Gráficas: donas, anillos de %, podios, tarjetas con sprite, nube de apodos y barra "versus".
- Secciones: resumen, por tipo de locke, por juego, cementerio (con buscador de apodo), especies que más mueren,
  supervivencia por tipo y por especie, mejores actuaciones, apodos repetidos, Hall de la Fama, apariciones de
  leyendas (lockes distintos), tipos favoritos (dona) y combates de Duallocke.
- Por entrenador (`trainerProfile` en stats.js): tarjeta con kills/MVP/shinys/campeones/muertes y su mejor Pokémon;
  en "Todos", tablero "Hades vs Kore" (`VERSUS`, 👑 a quien va ganando) y secciones en columnas con franja de su color (`PerTrainer`).
- Nuevas: línea de tiempo por mes, locke más limpio/trágico, vidas que sobraron (vidas propias, sin series), asesino serial,
  ¿cuándo mueren? (`died_at` − inicio del locke), shinys, naturalezas y habilidades del Hall, racha y remontadas de Duallocke
  (`isComeback`) y Logros (`ACHIEVEMENTS`, 52 con progreso, categoría `cat` de `ACH_CATS` y medalla `tier` 1 bronce …
  4 diamante; filtros por categoría y Logrados / Pendientes). Tocar un Pokémon abre su ficha (`PokeDetail`). Números con `CountUp`.
- `GET /api/stats` manda además `difficulty`, `died_at`, `created_at` de bitácora y `ability`/`nature` de campeones.
- Colores: estados ganado/perdido/en curso (verde/rojo/amarillo), tipos con su color de `pokemon_types`,
  entrenadores con el color de su perfil.

## Guía Pokémon (/guia)

- Para Kore: busca Pokémon, movimientos y habilidades por nombre en inglés, español de los juegos o latino
  (es-419 de PokéAPI); se muestra el español de los juegos. Ficha: habilidades, stats, evoluciones,
  debilidades (ajustadas si se elige otra habilidad, Randomlocke) y movimientos por juego (default Platino,
  recuerda el último en `pl_guia_juego`).
- Lo estático va en `src/data/guia.json` (regenerar: `cd frontend && node scripts/build-guide-data.mjs`);
  los movimientos por juego van en `public/data/learnsets/<n>.json` (100 Pokémon por archivo) y quién aprende cada
  movimiento en `public/data/learners.json` (regenerar: `node scripts/build-learnsets.mjs`). El service worker los guarda.
- Funciona **sin internet** (solo el grito necesita conexión), y también el botón "Consultar info" (`components/GuideLink.jsx`).
- Diseño (`pages/Guia.jsx` + `components/GuiaHome.jsx`, `GuiaCompare.jsx`, `GuiaParts.jsx`; datos y utilidades en `src/guiaUi.js`):
  - Portada: panel rojo tipo Pokédex con el buscador, recientes (`pl_guia_recientes`) y favoritos (`pl_guia_favoritos`,
    en este dispositivo), Pokémon del día (`pokemonOfDay`, igual para todos ese día), "Tu equipo en curso" (vivos de tus
    bitácoras en curso) y "Explorar por tipo" (18 botones de color + filtro de generación). Los cuadros de Pokémon,
    el equipo y los recientes/favoritos llevan el degradado de sus tipos (`tint` en GuiaHome, `--c1`/`--c2`).
  - Ficha: encabezado con el degradado de sus tipos, shiny con destellos, grito (`PokeAPI/cries`, .ogg), favorito,
    ⚖️ Comparar, ♂/♀, anterior/siguiente por número y pestañas Info (habilidades, evoluciones con íconos, hexágono y
    barras de stats) / Combate (debilidades ×4…×0, habilidad de Randomlocke, a quién le pegan sus tipos) /
    Movimientos (juego, método y filtros por tipo y categoría).
  - Comparar: `/guia?p=<a>&vs=<b>` (vs vacío = elegir el segundo): stats enfrentadas con 👑, quién le gana a quién (STAB) y resumen.
- Notas para principiantes (STAB, físico/especial) quedan para unos minijuegos futuros.

## Tabla de tipos (/tipos)

- Pestañas 🛡️ Mi Pokémon / 👥 Mi equipo / ⚔️ Mi ataque (`pages/TablaTipos.jsx`). Botones de tipo con ícono y color
  (`TYPE_ICON` de `guiaUi.js`), encabezado con el degradado de los tipos y resultados en tarjetas ×4…×0.
- Mi Pokémon: uno o dos tipos, buscar un Pokémon (índice de la Guía) o tocar uno de tu equipo en curso (`useMyTeam.js`,
  también lo usa la Guía); habilidad que cambia debilidades (`ABILITY_DEFENSE`).
- Mi equipo: tus 6 vivos con más puntaje (se pueden quitar/agregar): cuántos son débiles / resisten cada tipo,
  "Cuidado con" (débiles la mitad o más) y "Nadie lo resiste".
- Mi ataque: hasta 4 tipos de movimiento; cada tipo rival cuenta con el mejor (×2 / ×1 / ×½ / ×0) y "pegas ×2 a N de 18".
- Tabla completa con leyenda, fila y columna resaltadas al pasar o tocar, y columna de tipos fija.

## Minijuegos (/minijuegos)

- `pages/Minijuegos.jsx` + `Minijuegos.css` (`.mj-*`, cada juego con su color en `--gc`); juegos en `components/MjPokedle.jsx`,
  `MjSilueta.jsx` (diario `MjSiluetaDia` e infinito `MjSilueta`), `MjQuiz.jsx`, piezas en `MjParts.jsx` y `MjResult.jsx`.
  `?j=pokedle|silueta_dia|silueta|quiz_tipos` abre un juego. Pestaña "Juegos" en PC; en celular va en "Más".
- Portada: tablero "Hades vs Kore" (duelos diarios = cada reto que jugaron los dos, gana quien acertó en menos intentos;
  rachas, retos ganados y récords), tarjetas de "Retos del día" y "Siempre disponibles", cuenta regresiva.
- **Diarios** (iguales para los dos, cambian a medianoche de México, `dayKey`): Pokédle (8 intentos; pistas tipo 1/2,
  generación, altura y peso en verde/amarillo/rojo con ↑↓; altura `al` en dm y peso `pe` en hg del índice de la Guía)
  y Silueta del día (3 intentos escribiendo; pistas: tipo, luego generación e inicial). El Pokémon sale de
  `dailyPokemon(g, juego, día)` (semilla). Lo del otro se ve como cuadritos solo cuando terminas el tuyo.
- **Infinitos** con 3 vidas: ¿Quién es ese Pokémon? (4 opciones, filtro de generaciones en `pl_mj_gens`) y Quiz de tipos
  (súper eficaz, resiste, inmune, multiplicador, y ×4/×¼ contra Pokémon reales). Se guarda el puntaje al perder (si > 0).
- `minigames_v19.sql`: tabla `minigame_results` (una fila por partida; diarios únicos por entrenador + juego + día).
  El reto a medias se guarda en el dispositivo (`pl_mj:<entrenador>:<juego>:<día>`); sin internet la partida queda en
  `pl_mj_pending` y se sube al volver a abrir Minijuegos.

## Convenciones

- Controladores `async` sin try/catch salvo para dar un mensaje específico (p. ej. `23505` duplicado → 409);
  Express 5 manda los rechazos a `src/middleware/errors.js`, que traduce códigos de Postgres (23505, 23503,
  23502, 23514, 22P02…) y JSON inválido a 400/409, rutas inexistentes de `/api` a 404 y el resto a 500
  (con log). Errores al cliente siempre como `{ error: 'mensaje en español' }`.
- Validaciones en backend: estado del locke (`en_curso`/`ganado`/`perdido`), no sumar stats a Pokémon muertos,
  máximo 6 campeones por entrenador, campeón solo se borra dentro de su locke.
- Campos de stats en SQL dinámico solo desde lista blanca (`STAT_FIELDS`).
- Frontend: estado local con useState, sin librería de estado; páginas cargan con `api.*` y muestran `error`.
- Confirmaciones (muerte, revivir, borrar, cerrar locke) con `useConfirm` (`ConfirmDialog.jsx`): encabezado de color por
  `tone`, ficha del Pokémon, datos de lo que se pierde y nota. Solo "cambios sin guardar" del Modal y la barra offline siguen con `window.confirm`.
- Burbujas del equipo (`TeamStrip`, mini equipo de Administrar) y tarjetas de bitácora (`ScoreCard`): círculo/borde con el color
  del tipo principal (`--tc`); shiny con borde dorado, brillo y estrellita ✦ (`.slot-star`).
- Colores de entrenador (`trainer_colors_v15.sql`): Hades azul celeste #38bdf8, Kore rosa #f472b6.

## Pendientes conocidos (ver plan de mejora)

- Sin tabla de migraciones; sin tests. Las columnas `trainer` siguen siendo texto (no FK a `trainers`);
  la validación contra perfiles está en el backend.
