# Pedro Acosta Training (repo `gymgym`)

PWA para registrar entrenamientos desde un iPhone 12 Pro Max, con 3 modos: gimnasio (elegir día, anotar peso y repeticiones por serie, descanso automático, exportar historial), casa con equipo y casa sin equipo (circuito guiado, sin historial). Uso real: un usuario, solo, a las 5 AM, con una mano y las manos sudadas.

- Nombre visible: "Pedro Acosta Training" (barra y pestaña) y "PA Training" bajo el ícono. Los identificadores internos siguen como `gymgym`: repo, base IndexedDB, `CACHE` e `id` del manifest. **No renombrarlos**: se pierden los datos o la instalación del iPhone.
- Producción: https://pjavbrain.github.io/gymgym/ (GitHub Pages desde `main`, raíz `/`)
- Repo: https://github.com/pjavbrain/gymgym (público)
- Mapa detallado y recorridos: `ARQUITECTURA.md`

## Stack

- HTML + CSS + JavaScript con módulos ES nativos. **Sin framework, sin build, sin bundler.**
- **Cero dependencias:** sin CDN, sin npm en runtime, sin fuentes descargadas. Es un requisito del usuario, no una preferencia.
- Datos: IndexedDB (`js/db.js`), base `gymgym`, versión 1.
- Offline: service worker `sw.js` con precache total y cache-first.
- Pantalla encendida: Screen Wake Lock mientras hay una sesión abierta.
- Tooling en Windows/PowerShell (`tools/`). Node 24 está instalado, pero la app no lo usa.

## Organización

```
index.html            shell; carga css/styles.css y js/app.js
sw.js                 precache (lista ASSETS) + versión de caché
manifest.json         PWA
rutina.json           rutina del gimnasio publicada (fuente de contenido, solo lectura)
casa-equipo.json      rutina de casa con equipo: una sesion en bloques (activacion, circuito, cierre)
casa-sin-equipo.json  rutina de casa sin equipo, misma forma
css/styles.css        tokens de diseño y todos los estilos
js/app.js             arranque, router por hash, Wake Lock, exportar, registro del SW
js/db.js              IndexedDB: sesiones, series, estadoEjercicios, export/import
js/rutina.js          carga rutina.json + helpers de interpretación
js/ui.js              el(), limpiar(), toast(), plural(), fmtNum(), aNumero()
js/timer.js           cuenta atrás contra Date.now() (rutinas de casa) y formato de tiempos
js/reloj.js           reloj global del gimnasio (descanso y tiempo de trabajo); persiste en localStorage `gymgym-reloj`
js/sonido.js          beeps con WebAudio + vibrate
js/exportar.js        descarga del historial y lectura/importación (suma, no reemplaza)
js/ayuda.js           boton Ayuda: glosario en un <dialog>, no una ruta (no corta el descanso)
js/glosario.js        contenido del glosario (solo tecnica, repo publico)
js/vistas/            una vista por pantalla; cada una exporta montar(cont, params) y opcionalmente desmontar()
  modos.js            #/          elegir modo
  dias.js             #/gym
  casa.js             #/casa/:modo sesion de casa paso a paso, sin IndexedDB
  ejercicios.js       #/dia/:id
  ejercicio.js        #/dia/:id/ej/:ejId
tools/                servir.ps1, generar-iconos.ps1 (en uso), generar-iconos.mjs (alternativa)
icons/                PNG generados; no editar a mano
```

## Comandos

```bash
powershell -ExecutionPolicy Bypass -File tools/servir.ps1 -Port 4173
```

```bash
powershell -ExecutionPolicy Bypass -File tools/generar-iconos.ps1
```

- En `localhost` el SW está **desactivado a propósito**. Para probar offline: `http://localhost:4173/?sw=1`.
- Verificar en viewport de 428×926. Lo esencial de la pantalla de serie debe caber sin scroll.
- No hay tests automáticos: verificar en el navegador (flujo guardar serie → descanso → completo → siguiente).

## Reglas de privacidad (no negociables)

- `rutina.json` publicado **no lleva** `consideraciones` ni `progresion`: son datos médicos. La versión completa es `rutina-completa.json`, solo local y en `.gitignore`. **Nunca volver a subir esos campos sin preguntar.**
- Lo mismo para las rutinas de casa: sus consideraciones y progresión viven en `privado.json`, solo local y en `.gitignore`.
- Nunca commitear `gymgym-historial-*.json` (exportaciones con datos personales).
- El repo es público: revisar que ningún cambio agregue datos de salud, nombres de terceros o datos personales.

## Convenciones al modificar

### Código
- Nombres de variables, funciones y archivos **en español**, igual que el código existente.
- Comentarios en español **sin tildes** (así está todo el código); los textos visibles al usuario **sí llevan tildes**.
- Construir DOM con `el(tag, props, hijos)` de `ui.js`. Acepta `false`/`null` en hijos para condicionales y también `el(tag, hijos)`.
- Toda vista nueva: `export async function montar(cont, params)` que empieza con `limpiar(cont)`; si deja timers o listeners, exportar `desmontar()`.
- Agregar rutas en `parseHash()` de `app.js`. Los render están serializados (`cadenaRender`): no llamar `montar` en paralelo.
- Números que escribe el usuario: siempre con `aNumero()` (acepta coma decimal del teclado iOS). Para mostrar, `fmtNum()`.
- Interpretación de `rutina.json`, siempre vía helpers de `rutina.js`:
  - `series: null` → ejercicio por tiempo (`esPorTiempo`): sin registro de series.
  - `descansoSegundos: null` → 90 s (`descansoSegundos`).
  - `repeticiones` es texto libre ("6-8", "8 por pierna", "30-45 s"): usar `textoRango`, `rangoCorto`, `unidadReps`, `esRangoPuro`.
  - `ejecucion` (lista de pasos) → desplegable "Cómo se hace" bajo las acciones (cerrado al entrar, igual que "Notas"), vía `pasosEjecucion`. Solo técnica: nada de lesiones ni diagnósticos (el repo es público).
  - Sin imágenes: se decidió quitarlas (campos `imagenInicial`/`imagenFinal` eliminados). No volver a agregarlas sin preguntar.
  - `videoUrl` solo como enlace secundario discreto.
- Cambios de contenido en `rutina.json` → replicarlos en `rutina-completa.json` (local).
- Rutinas de casa: sin historial por decisión del usuario. No guardarlas en IndexedDB ni en la exportación; solo el paso actual del día en `localStorage` (`gymgym-casa-<modo>`). Los bloques se recorren con `pasosCasa()` de `rutina.js`.

### Datos (IndexedDB)
- No cambiar `keyPath` ni índices sin subir `DB_VERSION` y escribir la migración en `onupgradeneeded`.
- El id de `series` es `${sesionId}::${ejercicioId}::${numeroSerie}` para que `put()` corrija en vez de duplicar. Mantenerlo.
- Una sola sesión abierta a la vez (`asegurarSesion` devuelve `{ conflicto }` si hay otra).
- Si cambia la forma de los datos, mantener compatible el formato de exportación (`formato: 'gymgym-historial'`, `version`).

### Service worker (fácil de olvidar)
- **Cualquier cambio en archivos de la app → subir `CACHE` en `sw.js`** (`gymgym-v2` → `gymgym-v3`). Sin esto, el iPhone sigue con la versión vieja.
- **Archivo nuevo de la app → agregarlo a `ASSETS`** en `sw.js`, o no funcionará offline.

### Diseño (skill `frontend-design` aplicada)
- Tokens en `:root` de `styles.css`: caucho `#1c1b19`, goma `#2a2926`, línea `#3b3935`, tiza `#eeece7`, polvo `#a39f97`, azul disco 20 kg `#5a93f2` (descanso, en curso, hoy), verde disco 10 kg `#63b86a` (completo). No agregar colores fuera de los tokens.
- Tipos: `--f-display` (DIN Condensed → Bahnschrift) para cifras y nombres; `--f-texto` (Avenir Next → Segoe UI) para texto. Solo fuentes del sistema.
- Botones ≥ 60px de alto (principal 72px). Discos −/+ redondos de 64px: peso de 1 en 1 kg, repeticiones de 1 en 1 (segundos de 5 en 5).
- Listas con reglas, no tarjetas. Etiquetas en minúscula normal: **sin MAYÚSCULAS espaciadas, sin "·" como separador, sin "›" o "→" al final de botones**.
- Descanso en la zona del pulgar; avisos (`toast`) arriba.
- Título del ejercicio en la pantalla de series: azul mientras faltan series, verde cuando están todas guardadas (`serie-nombre--completo`).
- Respetar `prefers-reduced-motion` y `:focus-visible`.
- Si `.descanso` u otro bloque usa `display`, recordar que `[hidden]` se fuerza con `!important`.

### Textos de interfaz
- Español con **tú** (no voseo), frases cortas, sentence case.
- El botón y su confirmación usan la misma palabra: "Guardar serie 2" → "Serie 2 guardada"; "Corregir" → "corregida".
- Plurales con `plural()`. Errores concretos y sin disculpas; pantallas vacías que ofrecen una acción.

### Limitaciones conocidas de iOS
- `navigator.vibrate` no funciona en Safari iOS: no prometer vibración en iPhone.
- El audio solo se habilita tras el primer toque (`desbloquearAudio`).
- Con la app en segundo plano no suena el fin del descanso.

## Git

- Rama `main`; push a `main` = deploy a Pages.
- Identidad configurada solo en este repo (no global).
- Commit solo cuando el usuario lo pida.
- En PowerShell 5.1, los mensajes con comillas se rompen: escribir el mensaje en un archivo y usar `git commit -F`.
- Los avisos `LF will be replaced by CRLF` son inofensivos.

- Pantalla de serie: arriba "Ejercicio N de M" y tramos del dia (verde completo, azul el actual). Si la vez pasada todas las series llegaron al tope del rango, muestra "Sube el peso" (progresion doble, `llegoAlTope`).
- El dia `noche` (terapia de rodilla) va despues del domingo en `rutina.json`; no corresponde a un dia de la semana.

## Pendiente (fase 2)

Resumen de sesión al cerrar el día · pantalla de consideraciones/progresión (sin publicar datos médicos) · tipo de equipo por ejercicio y pesos escritos (pausado).
