// Arranque: service worker, Wake Lock, router de vistas, boton exportar.

import { cargarRutina } from './rutina.js';
import { desbloquearAudio } from './sonido.js';
import { descargarHistorial } from './exportar.js';
import { abrirAyuda } from './ayuda.js';
import { el, toast, plural } from './ui.js';
import * as reloj from './reloj.js';
import { fmtTiempo } from './timer.js';

import * as vistaModos from './vistas/modos.js';
import * as vistaDias from './vistas/dias.js';
import * as vistaCasa from './vistas/casa.js';
import * as vistaEjercicios from './vistas/ejercicios.js';
import * as vistaEjercicio from './vistas/ejercicio.js';

const app = document.getElementById('app');

// -------- navegacion --------
export function irA(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

let vistaActual = null;
let cadenaRender = Promise.resolve();

function parseHash() {
  const h = location.hash || '#/';
  const partes = h.replace(/^#\//, '').split('/').filter(Boolean);
  // ''            -> modos
  // gym           -> dias
  // casa/:modo    -> sesion guiada de casa
  // dia/:id       -> ejercicios
  // dia/:id/ej/:e -> ejercicio
  if (partes[0] === 'gym') return { vista: vistaDias, params: {} };
  if (partes[0] === 'casa' && partes[1]) return { vista: vistaCasa, params: { modo: partes[1] } };
  if (partes[0] === 'dia' && partes[2] === 'ej' && partes[3]) {
    return { vista: vistaEjercicio, params: { id: partes[1], ejId: partes[3] } };
  }
  if (partes[0] === 'dia' && partes[1]) {
    return { vista: vistaEjercicios, params: { id: partes[1] } };
  }
  return { vista: vistaModos, params: {} };
}

// Serializa los render para que dos navegaciones no se pisen (evita listas duplicadas).
function render() {
  cadenaRender = cadenaRender.then(renderReal, renderReal);
  return cadenaRender;
}

async function renderReal() {
  const { vista, params } = parseHash();
  if (vistaActual && vistaActual !== vista && typeof vistaActual.desmontar === 'function') {
    vistaActual.desmontar();
  }
  vistaActual = vista;
  try {
    await vista.montar(app, params);
  } catch (err) {
    console.error(err);
    app.textContent = 'Error: ' + err.message;
  }
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', render);

// -------- Wake Lock mientras haya sesion abierta --------
let wakeLock = null;
let sesionActiva = false;

export function setSesionActiva(activa) {
  sesionActiva = activa;
  if (activa) pedirWakeLock();
  else soltarWakeLock();
}

async function pedirWakeLock() {
  try {
    if ('wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    }
  } catch (_) { /* ignora: no critico */ }
}

function soltarWakeLock() {
  try { if (wakeLock) wakeLock.release(); } catch (_) { /* ignore */ }
  wakeLock = null;
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && sesionActiva) pedirWakeLock();
});

// -------- header --------
document.getElementById('btn-inicio').addEventListener('click', () => irA('#/'));
document.getElementById('btn-ayuda').addEventListener('click', abrirAyuda);
document.getElementById('btn-exportar').addEventListener('click', async () => {
  try {
    const r = await descargarHistorial();
    toast(`Historial exportado: ${plural(r.sesiones, 'sesión', 'sesiones')}`);
  } catch (e) {
    toast('No se pudo exportar. Vuelve a intentarlo.');
    console.error(e);
  }
});

// -------- reloj en la barra: se ve en toda pantalla que no sea la de su ejercicio --------
const chipTipo = el('span', { class: 'reloj-tipo' });
const chipNombre = el('span', { class: 'reloj-nombre' });
const chipCifra = el('span', { class: 'reloj-cifra' });
const chipIr = el('button', {
  class: 'reloj-ir', type: 'button',
  onclick: () => {
    const e = reloj.estado();
    if (e) irA(rutaDelReloj(e));
  },
}, [chipTipo, chipNombre, chipCifra]);
const chipCerrar = el('button', {
  class: 'reloj-cerrar', type: 'button', text: '×', 'aria-label': 'Cerrar el reloj',
  onclick: () => reloj.detener(),
});
const chip = el('div', { class: 'reloj-chip', hidden: true }, [chipIr, chipCerrar]);
document.querySelector('.app-header').appendChild(chip);

function rutaDelReloj(e) {
  return `#/dia/${e.diaId}/ej/${e.ejId}`;
}

function pintarChip(e) {
  const visible = !!e && location.hash !== rutaDelReloj(e);
  chip.hidden = !visible;
  if (!visible) return;
  const trabajo = e.tipo === 'trabajo';
  chip.classList.toggle('reloj-chip--trabajo', trabajo);
  chip.classList.toggle('reloj-chip--fin', e.terminado);
  const tipo = trabajo ? 'Tiempo' : 'Descanso';
  const texto = e.terminado ? `${tipo} terminado` : tipo;
  if (chipTipo.textContent !== texto) chipTipo.textContent = texto;
  if (chipNombre.textContent !== e.nombre) chipNombre.textContent = e.nombre;
  chipCifra.textContent = fmtTiempo(e.restante);
}

reloj.suscribir(pintarChip);
window.addEventListener('hashchange', () => pintarChip(reloj.estado()));

// -------- desbloqueo de audio en el primer toque --------
window.addEventListener('pointerdown', function once() {
  desbloquearAudio();
  window.removeEventListener('pointerdown', once);
}, { once: true });

// -------- service worker --------
// En localhost queda desactivado para poder iterar sin cache;
// forzar con ?sw=1. En cualquier otro host se registra siempre.
(() => {
  if (!('serviceWorker' in navigator)) return;
  const esLocal = ['localhost', '127.0.0.1', ''].includes(location.hostname);
  const forzar = new URLSearchParams(location.search).has('sw');
  if (esLocal && !forzar) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW no registrado', e));
  });
})();

// -------- init --------
(async function init() {
  try {
    await cargarRutina();
    if (!location.hash || location.hash === '#') {
      location.hash = '#/'; // dispara hashchange -> render (una sola vez)
    } else {
      render();
    }
  } catch (e) {
    app.textContent = 'No se pudo cargar la rutina: ' + e.message;
  }
})();
