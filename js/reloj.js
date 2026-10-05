// Reloj de la sesion de gimnasio: descanso entre series o tiempo de trabajo.
// Vive fuera de las vistas: seguir corriendo al salir del ejercicio y sonar al terminar.
// Cuenta contra Date.now() y se guarda en localStorage para sobrevivir a una recarga.

import { avisoFinDescanso, avisoFinTiempo, bipCuenta } from './sonido.js';

const CLAVE = 'gymgym-reloj';
const SONAR_HASTA_MS = 15 * 1000;     // un fin mas viejo que esto ya no suena al volver
const VIGENCIA_MS = 30 * 60 * 1000;   // al recargar, un reloj terminado hace mas que esto se descarta

// est = { tipo: 'descanso' | 'trabajo', diaId, ejId, nombre, total, finEn, terminado }
let est = null;
let intervalo = null;
let ultimoBip = null;
const oyentes = new Set();

// ---------- persistencia ----------

function guardar() {
  try {
    if (est) localStorage.setItem(CLAVE, JSON.stringify(est));
    else localStorage.removeItem(CLAVE);
  } catch (_) { /* sin storage: el reloj sigue, pero no sobrevive a una recarga */ }
}

function restaurar() {
  try {
    const p = JSON.parse(localStorage.getItem(CLAVE));
    const valido = p && (p.tipo === 'descanso' || p.tipo === 'trabajo')
      && typeof p.diaId === 'string' && typeof p.ejId === 'string' && Number.isFinite(p.finEn);
    if (!valido || Date.now() - p.finEn > VIGENCIA_MS) { localStorage.removeItem(CLAVE); return; }
    est = {
      tipo: p.tipo, diaId: p.diaId, ejId: p.ejId, nombre: String(p.nombre || ''),
      total: Number.isFinite(p.total) ? p.total : 0, finEn: p.finEn, terminado: false,
    };
    if (Date.now() >= est.finEn) est.terminado = true;
    else arrancar();
  } catch (_) { est = null; }
}

// ---------- estado ----------

function restante() {
  return est ? Math.max(0, Math.ceil((est.finEn - Date.now()) / 1000)) : 0;
}

// Copia del estado con el tiempo restante, o null si no hay reloj.
export function estado() {
  return est ? { ...est, restante: restante() } : null;
}

export function esDe(e, diaId, ejId) {
  return !!e && e.diaId === diaId && e.ejId === ejId;
}

function avisar() {
  const e = estado();
  for (const f of oyentes) f(e);
}

// Llama a `fn` ya mismo y en cada cambio. Devuelve la funcion para dejar de escuchar.
export function suscribir(fn) {
  oyentes.add(fn);
  fn(estado());
  return () => oyentes.delete(fn);
}

// ---------- reloj ----------

function arrancar() {
  if (!intervalo) intervalo = setInterval(tick, 250);
}

function parar() {
  if (intervalo) { clearInterval(intervalo); intervalo = null; }
}

function tick() {
  if (!est) { parar(); return; }
  const r = restante();
  if (r <= 0 && !est.terminado) {
    est.terminado = true;
    parar();
    guardar();
    if (Date.now() - est.finEn < SONAR_HASTA_MS) {
      if (est.tipo === 'trabajo') avisoFinTiempo();
      else avisoFinDescanso();
    }
  } else if (!est.terminado && est.tipo === 'trabajo' && r <= 3 && r !== ultimoBip) {
    ultimoBip = r;
    bipCuenta();
  }
  avisar();
}

export function iniciar({ tipo, segundos, diaId, ejId, nombre }) {
  est = { tipo, diaId, ejId, nombre, total: segundos, finEn: Date.now() + segundos * 1000, terminado: false };
  ultimoBip = null;
  guardar();
  arrancar();
  tick();
}

// Suma (o resta) segundos; tambien reabre un reloj que ya terminaba.
export function sumar(segundos) {
  if (!est) return;
  est.terminado = false;
  est.finEn = Math.max(est.finEn, Date.now()) + segundos * 1000;
  est.total = Math.max(0, est.total + segundos);
  ultimoBip = null;
  guardar();
  arrancar();
  tick();
}

// Cierra el reloj. Devuelve { tipo, transcurrido } (segundos que alcanzo a correr) o null.
export function detener() {
  if (!est) return null;
  const salida = { tipo: est.tipo, transcurrido: Math.max(0, est.total - restante()) };
  est = null;
  parar();
  guardar();
  avisar();
  return salida;
}

// Al volver a la app el intervalo pudo quedar congelado: ponerse al dia de inmediato.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && est && !est.terminado) tick();
});

restaurar();
