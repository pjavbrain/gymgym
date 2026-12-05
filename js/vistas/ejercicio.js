// Vistas 3-7: registro de series de un ejercicio + reloj de descanso y de tiempo.
// El reloj vive en reloj.js: salir de esta pantalla no lo detiene.

import { el, limpiar, toast, fmtFechaCorta, fmtNum, aNumero } from '../ui.js';
import {
  getDia, getEjercicio, indiceEjercicio, numSeries, esPorTiempo,
  descansoSegundos, primerNumero, partesDia, textoRango, unidadReps, esRangoPuro,
  pasosEjecucion, segundosObjetivo,
} from '../rutina.js';
import {
  getSesionAbierta, getSeriesDeEjercicioEnSesion, getUltimaVez,
  guardarSerie, getEstado, setEstado, getEstadosDeSesion,
} from '../db.js';
import { fmtTiempo, textoDuracion } from '../timer.js';
import * as reloj from '../reloj.js';
import { irA, setSesionActiva } from '../app.js';

let dejarDeEscuchar = null;
let retornoFin = null;

// Solo suelta lo que es de esta pantalla; el reloj sigue corriendo.
export function desmontar() {
  if (dejarDeEscuchar) { dejarDeEscuchar(); dejarDeEscuchar = null; }
  clearTimeout(retornoFin);
  retornoFin = null;
}

export async function montar(cont, { id, ejId }) {
  desmontar();
  limpiar(cont);

  const dia = getDia(id);
  const ej = getEjercicio(id, ejId);
  if (!dia || !ej) { irA('#/gym'); return; }

  const sesion = await getSesionAbierta();
  if (!sesion || sesion.diaId !== id) { irA(`#/dia/${id}`); return; }
  setSesionActiva(true);

  const total = numSeries(ej);
  const porTiempo = esPorTiempo(ej);
  const unidad = unidadReps(ej);
  const guardadas = await getSeriesDeEjercicioEnSesion(sesion.id, ej.id);
  const ultima = await getUltimaVez(ej.id, sesion.id);
  const mapa = new Map(guardadas.map((s) => [s.numeroSerie, s]));

  let serieActual = 1;
  while (serieActual <= total && mapa.has(serieActual)) serieActual++;
  if (serieActual > total) serieActual = total;

  const nombreDia = partesDia(dia).nombre;
  const estados = await getEstadosDeSesion(sesion.id);
  const posicion = indiceEjercicio(id, ejId);

  // ---------- esencial: nombre, cue, serie, objetivo, vez pasada ----------
  cont.appendChild(el('div', { class: 'serie-cabeza' }, [
    el('button', {
      class: 'volver', text: '‹', 'aria-label': `Volver al ${nombreDia.toLowerCase()}`,
      onclick: () => irA(`#/dia/${id}`),
    }),
    el('span', { class: 'serie-dia', text: nombreDia }),
    el('span', { class: 'serie-avance', text: `Ejercicio ${posicion + 1} de ${dia.ejercicios.length}` }),
  ]));
  // avance del dia: un tramo por ejercicio (verde completo, azul el actual)
  cont.appendChild(el('div', { class: 'tramos tramos--serie', 'aria-hidden': 'true' },
    dia.ejercicios.map((e, i) => {
      const est = estados.get(e.id) || 'pendiente';
      const cls = est === 'completo' ? 'tramo--completo' : i === posicion ? 'tramo--en-curso' : '';
      return el('span', { class: `tramo ${cls}` });
    })));
  const nombreEl = el('h1', { class: 'serie-nombre', text: ej.nombre });
  cont.appendChild(nombreEl);
  if (ej.cue) cont.appendChild(el('p', { class: 'serie-cue', text: ej.cue }));

  const numEl = el('span', { class: 'serie-num' });
  const pipsEl = el('span', { class: 'pips', 'aria-hidden': 'true' });
  if (!porTiempo) cont.appendChild(el('div', { class: 'serie-progreso' }, [numEl, pipsEl]));

  let objetivo = porTiempo
    ? textoRango(ej.repeticiones)
    : `${total} × ${textoRango(ej.repeticiones)}${esRangoPuro(ej.repeticiones) ? ' reps' : ''}`;
  if (ej.pesoObjetivo) objetivo += ` con ${ej.pesoObjetivo} kg`;

  cont.appendChild(el('dl', { class: 'datos' }, [
    el('dt', { text: 'Objetivo' }),
    el('dd', { text: objetivo }),
    el('dt', { text: 'Vez pasada' }),
    ddVezPasada(ultima, unidad),
    ...(!porTiempo && unidad === 'reps' && llegoAlTope(ultima, total, ej.repeticiones)
      ? [el('dt', { text: 'Hoy' }), el('dd', { class: 'sube-peso', text: 'Sube el peso: la vez pasada llegaste al tope en todas las series.' })]
      : []),
  ]));

  // ---------- carga ----------
  let pesoInput = null;
  let repsInput = null;
  if (!porTiempo) {
    const pasoReps = unidad === 's' ? 5 : 1;
    const nombreUnidad = { reps: 'repeticiones', s: 'segundos', min: 'minutos' }[unidad];
    pesoInput = inputCarga('peso-real', 'Peso en kilos');
    repsInput = inputCarga('reps-real', nombreUnidad[0].toUpperCase() + nombreUnidad.slice(1));
    cont.appendChild(el('div', { class: 'carga' }, [
      filaCarga(pesoInput, 'kg', 1, '1 kg'),
      filaCarga(repsInput, unidad, pasoReps, `${pasoReps} ${unidad === 'reps' ? 'repetición' : nombreUnidad}`),
    ]));
    prefill();
  }

  // ---------- acciones (zona del pulgar) ----------
  // Cronometro: ejercicios por tiempo (bici, caminata) y series medidas en segundos (wall sit).
  const segObjetivo = segundosObjetivo(ej);
  const pasoTrabajo = unidad === 'min' ? 60 : 5;
  let tiempoHecho = false;

  const btnGuardar = porTiempo ? null : el('button', { class: 'btn', onclick: onGuardar });
  const btnIniciar = segObjetivo
    ? el('button', {
      class: 'btn', text: `Iniciar ${textoDuracion(segObjetivo)}`,
      onclick: () => iniciarTrabajo(segObjetivo),
    })
    : null;
  const btnDescansar = el('button', {
    class: 'btn', text: 'Descansar', onclick: () => iniciarDescanso(descansoSegundos(ej)),
  });
  const btnCompleto = el('button', { class: 'btn', text: 'Ejercicio completo', onclick: onCompleto });
  const botones = [btnGuardar, btnIniciar, btnDescansar, btnCompleto].filter(Boolean);
  const acciones = el('div', { class: 'acciones' }, botones);
  cont.appendChild(acciones);

  // ---------- reloj: reemplaza a las acciones mientras corre ----------
  const cifra = el('div', { class: 'descanso-cifra', role: 'timer' });
  const descTexto = el('p', { class: 'descanso-texto' });
  const btnMenos = el('button', { class: 'btn', onclick: () => ajustarReloj(-1) });
  const btnMas = el('button', { class: 'btn', onclick: () => ajustarReloj(1) });
  const btnSaltar = el('button', { class: 'btn', text: 'Saltar', onclick: terminarReloj });
  const descanso = el('div', { class: 'descanso', hidden: true }, [
    cifra, descTexto, btnMenos, btnMas, btnSaltar,
  ]);
  cont.appendChild(descanso);

  // ---------- que viene despues ----------
  const siguiente = dia.ejercicios[posicion + 1];
  cont.appendChild(el('p', { class: 'sigue' }, siguiente
    ? [el('span', { class: 'sigue-etiqueta', text: 'Sigue' }), el('span', { class: 'sigue-nombre', text: siguiente.nombre })]
    : [el('span', { class: 'sigue-nombre', text: 'Último ejercicio del día' })]));

  // ---------- extras plegables: como se hace, notas, video ----------
  const extras = el('div', { class: 'extras' });
  const pasos = pasosEjecucion(ej);
  if (pasos.length) {
    extras.appendChild(el('details', {}, [
      el('summary', { text: 'Cómo se hace' }),
      el('ol', { class: 'pasos' }, pasos.map((p) => el('li', { text: p }))),
    ]));
  }
  if (ej.notas) {
    extras.appendChild(el('details', {}, [
      el('summary', { text: 'Notas' }),
      el('p', { class: 'notas-texto', text: ej.notas }),
    ]));
  }
  if (ej.videoUrl) {
    extras.appendChild(el('a', {
      class: 'link-video', href: ej.videoUrl, target: '_blank', rel: 'noopener noreferrer',
      text: 'Ver video del ejercicio',
    }));
  }
  if (extras.childNodes.length) cont.appendChild(extras);

  actualizar();
  dejarDeEscuchar = reloj.suscribir(pintarReloj);

  // ================= funciones internas =================

  function todasGuardadas() {
    for (let i = 1; i <= total; i++) if (!mapa.has(i)) return false;
    return true;
  }

  function actualizar() {
    const listo = porTiempo || todasGuardadas();

    if (!porTiempo) {
      numEl.replaceChildren(`Serie ${serieActual} `, el('span', { class: 'serie-total', text: `de ${total}` }));
      pipsEl.replaceChildren(...Array.from({ length: total }, (_, i) => {
        const n = i + 1;
        const cls = mapa.has(n) ? 'pip pip--hecha' : n === serieActual ? 'pip pip--actual' : 'pip';
        return el('span', { class: cls });
      }));

      btnGuardar.className = 'btn' + (listo ? '' : ' btn-principal');
      btnGuardar.textContent = mapa.has(serieActual)
        ? `Corregir serie ${serieActual}`
        : `Guardar serie ${serieActual}`;
      btnGuardar.disabled = false;
    }

    // azul mientras quedan series; verde cuando estan todas guardadas
    nombreEl.classList.toggle('serie-nombre--completo', !porTiempo && listo);

    // El cronometro es lo primero en un ejercicio por tiempo; al terminarlo pasa a ser "completo".
    const cronometroPrimero = porTiempo && btnIniciar && !tiempoHecho;
    btnCompleto.className = 'btn' + (listo && !cronometroPrimero ? ' btn-principal' : '');
    if (btnIniciar) btnIniciar.className = 'btn' + (cronometroPrimero ? ' btn-principal' : '');
    btnDescansar.className = 'btn';

    // Los botones no principales van de a dos; si sobra uno, ocupa el ancho completo.
    const secundarios = botones.filter((b) => !b.classList.contains('btn-principal'));
    if (secundarios.length % 2 === 1) secundarios[secundarios.length - 1].classList.add('btn-ancho');
  }

  function prefill() {
    const ya = mapa.get(serieActual);
    const previa = mapa.get(serieActual - 1);
    const ultimaMisma = ultima && ultima.series.find((s) => s.numeroSerie === serieActual);
    const ultimaAlgo = ultima && ultima.series[ultima.series.length - 1];

    const peso = ya?.pesoReal ?? previa?.pesoReal ?? ultimaMisma?.pesoReal
      ?? ultimaAlgo?.pesoReal ?? primerNumero(ej.pesoObjetivo);
    const reps = ya?.repsReal ?? ultimaMisma?.repsReal ?? previa?.repsReal
      ?? primerNumero(ej.repeticiones);

    pesoInput.value = fmtNum(peso);
    repsInput.value = fmtNum(reps);
  }

  async function onGuardar() {
    btnGuardar.disabled = true; // evita doble toque
    const n = serieActual;
    const corrigiendo = mapa.has(n);

    const reg = await guardarSerie({
      sesionId: sesion.id,
      ejercicioId: ej.id,
      ejercicioNombre: ej.nombre,
      numeroSerie: n,
      pesoReal: aNumero(pesoInput.value),
      repsReal: aNumero(repsInput.value),
    });
    mapa.set(n, reg);
    if ((await getEstado(sesion.id, ej.id)) === 'pendiente') {
      await setEstado(sesion.id, ej.id, 'en-curso');
    }
    toast(corrigiendo ? `Serie ${n} corregida` : `Serie ${n} guardada`);

    if (serieActual < total) {
      serieActual++;
      prefill();
    }
    actualizar();

    if (!corrigiendo) iniciarDescanso(descansoSegundos(ej));
  }

  // El reloj de descanso no se toca: sigue corriendo en la pantalla del siguiente ejercicio.
  async function onCompleto() {
    await setEstado(sesion.id, ej.id, 'completo');
    desmontar();
    irA(siguiente ? `#/dia/${id}/ej/${siguiente.id}` : `#/dia/${id}`);
  }

  // ---------- reloj ----------

  function iniciarDescanso(seg) {
    reloj.iniciar({ tipo: 'descanso', segundos: seg, diaId: id, ejId: ej.id, nombre: ej.nombre });
  }

  function iniciarTrabajo(seg) {
    reloj.iniciar({ tipo: 'trabajo', segundos: seg, diaId: id, ejId: ej.id, nombre: ej.nombre });
  }

  // direccion: -1 resta, 1 suma
  function ajustarReloj(direccion) {
    const e = reloj.estado();
    if (!e) return;
    reloj.sumar(direccion * (e.tipo === 'trabajo' ? pasoTrabajo : 30));
  }

  // Cierra el reloj de este ejercicio. Si era de tiempo en una serie medida en segundos,
  // deja los segundos hechos en el campo para guardarlos.
  function terminarReloj() {
    clearTimeout(retornoFin);
    retornoFin = null;
    const r = reloj.detener();
    if (r && r.tipo === 'trabajo' && r.transcurrido > 0) {
      tiempoHecho = true;
      if (repsInput && unidad === 's') repsInput.value = fmtNum(r.transcurrido);
      actualizar();
    }
  }

  // Refleja el reloj en pantalla: solo si es de este ejercicio reemplaza a las acciones.
  function pintarReloj(e) {
    const mio = reloj.esDe(e, id, ej.id);
    acciones.hidden = mio;
    descanso.hidden = !mio;
    if (!mio) {
      clearTimeout(retornoFin);
      retornoFin = null;
      return;
    }

    const trabajo = e.tipo === 'trabajo';
    const faltan = !porTiempo && !todasGuardadas();
    descanso.classList.toggle('descanso--trabajo', trabajo);
    descanso.classList.toggle('descanso--fin', e.terminado);
    cifra.textContent = fmtTiempo(e.restante);

    const paso = trabajo ? pasoTrabajo : 30;
    const unidadPaso = paso >= 60 ? `${paso / 60} min` : `${paso} s`;
    ponerTexto(btnMenos, `−${unidadPaso}`);
    ponerTexto(btnMas, `+${unidadPaso}`);
    btnMenos.setAttribute('aria-label', `Restar ${unidadPaso}`);
    btnMas.setAttribute('aria-label', `Sumar ${unidadPaso}`);

    if (trabajo) {
      ponerTexto(descTexto, e.terminado ? 'Tiempo terminado' : 'Tiempo');
      ponerTexto(btnSaltar, e.terminado ? 'Seguir' : 'Parar');
    } else {
      ponerTexto(descTexto, e.terminado
        ? (faltan ? `Descanso terminado. Sigue la serie ${serieActual}` : 'Descanso terminado')
        : (faltan ? `Descanso antes de la serie ${serieActual}` : 'Descanso'));
      ponerTexto(btnSaltar, e.terminado ? 'Seguir' : 'Saltar');
    }

    // Al terminar, la pantalla vuelve sola a las acciones a los 5 s.
    if (e.terminado && retornoFin == null) {
      retornoFin = setTimeout(() => {
        retornoFin = null;
        const actual = reloj.estado();
        if (actual && actual.terminado && reloj.esDe(actual, id, ej.id)) terminarReloj();
      }, 5000);
    } else if (!e.terminado && retornoFin != null) {
      clearTimeout(retornoFin);
      retornoFin = null;
    }
  }
}

// Evita reescribir el mismo texto cada 250 ms (no pisa un toque en curso).
function ponerTexto(nodo, texto) {
  if (nodo.textContent !== texto) nodo.textContent = texto;
}

// ---------- helpers de construccion ----------

// Peso de la sesion anterior bien visible: "40 kg × 8, 8, 7"; si el peso cambio entre
// series, una por una ("40 kg × 8", "35 kg × 7"). unidad: 'reps', 's' o 'min'.
function ddVezPasada(ultima, unidad) {
  if (!ultima) return el('dd', { class: 'vacio-dato', text: 'Sin registros anteriores' });
  const dd = el('dd', {});
  const sufijo = unidad === 'reps' ? '' : ` ${unidad}`;
  const pesos = ultima.series.map((s) => s.pesoReal);
  const mismoPeso = pesos[0] != null && pesos.every((p) => p === pesos[0]);

  if (mismoPeso) {
    const reps = ultima.series.map((s) => (s.repsReal != null ? fmtNum(s.repsReal) : '–')).join(', ');
    dd.appendChild(el('span', { class: 'vp-peso', text: `${fmtNum(pesos[0])} kg` }));
    dd.appendChild(el('span', { class: 'vp-serie', text: `× ${reps}${sufijo}` }));
  } else {
    for (const s of ultima.series) dd.appendChild(el('span', { class: 'vp-serie', text: formatoSerie(s, sufijo) }));
  }
  dd.appendChild(el('span', { class: 'vp-fecha', text: fmtFechaCorta(ultima.fecha) }));
  return dd;
}

// Progresion doble: si la vez pasada se hicieron todas las series y cada una llego
// al tope del rango ("6-8" -> 8, "8 por pierna" -> 8), toca subir el peso.
function llegoAlTope(ultima, total, repeticiones) {
  if (!ultima || ultima.series.length < total) return false;
  const m = String(repeticiones || '').match(/(\d+)(?:\s*[-–]\s*(\d+))?/);
  if (!m) return false;
  const tope = Number(m[2] || m[1]);
  return ultima.series.every((s) => s.repsReal != null && s.repsReal >= tope);
}

function formatoSerie(s, sufijo) {
  const p = s.pesoReal;
  const r = s.repsReal;
  if (p != null && r != null) return `${fmtNum(p)} kg × ${fmtNum(r)}${sufijo}`;
  if (p != null) return `${fmtNum(p)} kg`;
  if (r != null) return `${fmtNum(r)}${sufijo}`;
  return '–';
}

function inputCarga(id, etiqueta) {
  return el('input', {
    id, type: 'text', inputmode: 'decimal', autocomplete: 'off',
    enterkeyhint: 'done', 'aria-label': etiqueta,
  });
}

function filaCarga(input, unidad, paso, textoPaso) {
  return el('div', { class: 'carga-fila' }, [
    el('button', {
      type: 'button', class: 'disco', text: '−', 'aria-label': `Quitar ${textoPaso}`,
      onclick: () => ajustar(input, -paso),
    }),
    el('label', { class: 'carga-valor' }, [input, el('span', { class: 'carga-unidad', text: unidad })]),
    el('button', {
      type: 'button', class: 'disco', text: '+', 'aria-label': `Sumar ${textoPaso}`,
      onclick: () => ajustar(input, paso),
    }),
  ]);
}

function ajustar(input, delta) {
  let v = (aNumero(input.value) ?? 0) + delta;
  if (v < 0) v = 0;
  input.value = fmtNum(Math.round(v * 100) / 100);
}
