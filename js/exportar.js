// Exportar todo el historial a un JSON descargable, e importar uno exportado antes.

import { exportarTodo, importarTodo } from './db.js';

function fechaArchivo() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export async function descargarHistorial() {
  const data = await exportarTodo();
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = `gymgym-historial-${fechaArchivo()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);

  const n = data.datos.sesiones.length;
  return { sesiones: n, series: data.datos.series.length };
}

// ---------- importar ----------

const tieneTexto = (v) => typeof v === 'string' && v !== '';

// Lee y valida un archivo de historial. Devuelve los registros utiles; lanza Error con el motivo.
export async function leerHistorial(archivo) {
  let obj;
  try {
    obj = JSON.parse(await archivo.text());
  } catch (_) {
    throw new Error('El archivo no es un historial de Pedro Acosta Training.');
  }
  if (!obj || obj.formato !== 'gymgym-historial' || !obj.datos) {
    throw new Error('El archivo no es un historial de Pedro Acosta Training.');
  }
  const lista = (v) => (Array.isArray(v) ? v : []);
  const sesiones = lista(obj.datos.sesiones).filter((s) => s && tieneTexto(s.id));
  const series = lista(obj.datos.series).filter((s) => s && tieneTexto(s.id)
    && tieneTexto(s.sesionId) && tieneTexto(s.ejercicioId) && tieneTexto(s.registrada));
  const estadoEjercicios = lista(obj.datos.estadoEjercicios)
    .filter((e) => e && tieneTexto(e.sesionId) && tieneTexto(e.ejercicioId));
  if (!sesiones.length && !series.length) throw new Error('El archivo no trae entrenamientos.');
  return { sesiones, series, estadoEjercicios };
}

// Suma el historial al que ya hay: no borra nada. Una sesion que venia abierta se cierra,
// para no chocar con la que tengas abierta ahora (solo puede haber una).
export async function importarHistorial({ sesiones, series, estadoEjercicios }) {
  const cerradas = sesiones.map((s) => (s.estado === 'abierta'
    ? { ...s, estado: 'cerrada', cerrada: s.cerrada || s.iniciada }
    : s));
  await importarTodo(
    { formato: 'gymgym-historial', datos: { sesiones: cerradas, series, estadoEjercicios } },
    { modo: 'combinar' },
  );
}
