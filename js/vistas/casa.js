// Rutinas de casa: una sola sesion guiada paso a paso (activacion, circuito por rondas, cierre).
// Sin historial: solo se recuerda el paso actual del dia en localStorage.

import { el, limpiar, plural } from '../ui.js';
import {
  cargarCasa, pasosCasa, textoRango, esRangoPuro, rangoCorto, pasosEjecucion,
} from '../rutina.js';
import { crearTemporizador, fmtTiempo } from '../timer.js';
import { avisoFinDescanso } from '../sonido.js';
import { irA, setSesionActiva } from '../app.js';

let temporizador = null;
let retornoFin = null;

export function desmontar() {
  if (temporizador) { temporizador.detener(); temporizador = null; }
  clearTimeout(retornoFin);
  setSesionActiva(false);
}

// ---------- progreso del dia (por modo) ----------

function hoy() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

// Paso guardado hoy para ese modo, o null. Nunca falla (modo privado, storage bloqueado).
export function progresoCasa(modo) {
  try {
    const p = JSON.parse(localStorage.getItem('gymgym-casa-' + modo));
    return p && p.fecha === hoy() && Number.isInteger(p.paso) ? p.paso : null;
  } catch (_) { return null; }
}

function guardarProgreso(modo, paso) {
  try {
    if (paso == null) localStorage.removeItem('gymgym-casa-' + modo);
    else localStorage.setItem('gymgym-casa-' + modo, JSON.stringify({ fecha: hoy(), paso }));
  } catch (_) { /* sin storage: se pierde el paso al recargar */ }
}

// ---------- vista ----------

export async function montar(cont, { modo }) {
  desmontar();
  limpiar(cont);

  const rutina = await cargarCasa(modo);
  if (!rutina) { irA('#/'); return; }
  const pasos = pasosCasa(rutina);
  const pasosEj = pasos.filter((p) => p.tipo === 'ejercicio');

  mostrarResumen();

  // ================= resumen =================

  function mostrarResumen() {
    desmontar();
    limpiar(cont);
    window.scrollTo(0, 0);

    const guardado = progresoCasa(modo);

    cont.appendChild(el('div', { class: 'cabeza' }, [
      el('button', { class: 'volver', text: '‹', 'aria-label': 'Volver a los modos', onclick: () => irA('#/') }),
      el('div', {}, [
        el('h1', { class: 'titulo titulo-pantalla', text: rutina.nombre }),
        el('p', { class: 'subtitulo', text: rutina.sesion.nombre }),
      ]),
    ]));

    if (guardado != null && guardado > 0 && guardado < pasos.length) {
      cont.appendChild(el('div', { class: 'aviso' }, [
        el('p', { text: 'Tienes esta sesión a medias.' }),
        el('button', { class: 'btn btn-principal', text: 'Continuar', onclick: () => mostrarPaso(guardado) }),
        el('button', { class: 'btn', text: 'Empezar de nuevo', onclick: () => mostrarPaso(0) }),
      ]));
    } else {
      cont.appendChild(el('button', {
        class: 'btn btn-principal btn-empezar', text: 'Empezar', onclick: () => mostrarPaso(0),
      }));
    }

    cont.appendChild(el('dl', { class: 'datos datos-casa' }, [
      el('dt', { text: 'Equipo' }),
      el('dd', { text: rutina.equipo.length ? rutina.equipo.join(', ') : 'Nada. Solo una silla, el sofá y una toalla.' }),
    ]));

    for (const b of rutina.sesion.bloques) {
      if (!b.ejercicios.length) continue;
      const detalle = b.tipo === 'circuito'
        ? `${plural(b.rondas, 'ronda', 'rondas')} sin descanso entre ejercicios`
        : null;
      cont.appendChild(el('h2', { class: 'bloque-titulo' }, [
        b.nombre,
        detalle && el('span', { class: 'bloque-detalle', text: detalle }),
      ]));
      const lista = el('ul', { class: 'lista' });
      for (const ej of b.ejercicios) {
        lista.appendChild(el('li', {}, [
          el('div', { class: 'fila fila-casa' }, [
            el('span', { class: 'fila-ej-nombre', text: ej.nombre }),
            el('span', { class: 'fila-ej-grupo', text: ej.grupoMuscular }),
            el('span', { class: 'fila-ej-objetivo', text: rangoCorto(ej.repeticiones) }),
          ]),
        ]));
      }
      cont.appendChild(lista);
    }
  }

  // ================= paso a paso =================

  function mostrarPaso(i) {
    if (temporizador) { temporizador.detener(); temporizador = null; }
    clearTimeout(retornoFin);
    if (i >= pasos.length) { mostrarFin(); return; }
    if (i < 0) i = 0;

    guardarProgreso(modo, i);
    setSesionActiva(true);
    limpiar(cont);
    window.scrollTo(0, 0);

    const p = pasos[i];

    cont.appendChild(el('div', { class: 'serie-cabeza' }, [
      el('button', {
        class: 'volver', text: '‹', 'aria-label': 'Volver al resumen', onclick: mostrarResumen,
      }),
      el('span', { class: 'serie-dia', text: rutina.nombre }),
    ]));

    const etiqueta = p.bloque.tipo === 'circuito'
      ? [`Ronda ${p.ronda} `, el('span', { class: 'serie-total', text: `de ${p.rondas}` })]
      : [p.bloque.nombre];
    cont.appendChild(el('div', { class: 'serie-progreso' }, [el('span', { class: 'serie-num' }, etiqueta)]));
    cont.appendChild(tramosProgreso(i));

    if (p.tipo === 'descanso') pintarDescanso(i, p);
    else pintarEjercicio(i, p);
  }

  function tramosProgreso(i) {
    const actual = pasos[i];
    return el('div', { class: 'tramos tramos-casa', 'aria-hidden': 'true' }, pasosEj.map((pe) => {
      const idx = pasos.indexOf(pe);
      const estado = idx < i ? 'completo' : pe === actual ? 'en-curso' : 'pendiente';
      return el('span', { class: `tramo tramo--${estado}` });
    }));
  }

  function textoSiguiente(i) {
    const sig = pasos[i + 1];
    if (!sig) return 'Fin de la sesión';
    if (sig.tipo === 'descanso') return `Descanso de ${sig.segundos} s`;
    return sig.ej.nombre;
  }

  function pintarEjercicio(i, p) {
    const ej = p.ej;
    cont.appendChild(el('h1', { class: 'serie-nombre serie-nombre--casa', text: ej.nombre }));
    if (ej.cue) cont.appendChild(el('p', { class: 'serie-cue', text: ej.cue }));

    let objetivo = textoRango(ej.repeticiones) + (esRangoPuro(ej.repeticiones) ? ' reps' : '');
    if (ej.pesoObjetivo) objetivo += ` con ${ej.pesoObjetivo}`;

    cont.appendChild(el('dl', { class: 'datos' }, [
      el('dt', { text: 'Objetivo' }),
      el('dd', { class: 'dato-objetivo', text: objetivo }),
      el('dt', { text: 'Sigue' }),
      el('dd', { class: 'dato-sigue', text: textoSiguiente(i) }),
    ]));

    cont.appendChild(el('div', { class: 'acciones acciones-casa' }, [
      el('button', { class: 'btn btn-principal', text: 'Hecho', onclick: () => mostrarPaso(i + 1) }),
      el('button', {
        class: 'btn btn-ancho', text: 'Anterior', disabled: i === 0,
        onclick: () => mostrarPaso(i - 1),
      }),
    ]));

    const extras = el('div', { class: 'extras' });
    const lista = pasosEjecucion(ej);
    if (lista.length) {
      extras.appendChild(el('details', {}, [
        el('summary', { text: 'Cómo se hace' }),
        el('ol', { class: 'pasos' }, lista.map((t) => el('li', { text: t }))),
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
  }

  function pintarDescanso(i, p) {
    const siguienteRonda = p.ronda + 1;
    cont.appendChild(el('h1', { class: 'serie-nombre', text: 'Descanso' }));

    const cifra = el('div', { class: 'descanso-cifra', role: 'timer' });
    const texto = el('p', { class: 'descanso-texto', text: `Antes de la ronda ${siguienteRonda}` });
    const btnSaltar = el('button', { class: 'btn', text: 'Saltar', onclick: () => mostrarPaso(i + 1) });
    const caja = el('div', { class: 'descanso descanso-casa' }, [
      cifra,
      texto,
      el('button', {
        class: 'btn', text: '−10 s', 'aria-label': 'Restar 10 segundos',
        onclick: () => temporizador && temporizador.sumar(-10),
      }),
      el('button', {
        class: 'btn', text: '+10 s', 'aria-label': 'Sumar 10 segundos',
        onclick: () => temporizador && temporizador.sumar(10),
      }),
      btnSaltar,
    ]);
    cont.appendChild(caja);

    cont.appendChild(el('dl', { class: 'datos' }, [
      el('dt', { text: 'Sigue' }),
      el('dd', { class: 'dato-sigue', text: textoSiguiente(i) }),
    ]));

    temporizador = crearTemporizador({
      onTick: (r) => { cifra.textContent = fmtTiempo(r); },
      onFin: () => {
        caja.classList.add('descanso--fin');
        texto.textContent = `Descanso terminado. Empieza la ronda ${siguienteRonda}`;
        btnSaltar.textContent = 'Seguir';
        avisoFinDescanso();
        retornoFin = setTimeout(() => mostrarPaso(i + 1), 5000);
      },
    });
    temporizador.iniciar(p.segundos);
  }

  // ================= fin =================

  function mostrarFin() {
    guardarProgreso(modo, null);
    setSesionActiva(false);
    limpiar(cont);
    window.scrollTo(0, 0);

    const circuito = rutina.sesion.bloques.find((b) => b.tipo === 'circuito');
    cont.appendChild(el('h1', { class: 'serie-nombre serie-nombre--completo', text: 'Sesión terminada' }));
    cont.appendChild(el('p', {
      class: 'fin-texto',
      text: circuito
        ? `Completaste ${plural(circuito.rondas, 'ronda', 'rondas')} del circuito.`
        : 'Completaste todos los ejercicios.',
    }));
    cont.appendChild(el('button', { class: 'btn btn-principal', text: 'Volver al inicio', onclick: () => irA('#/') }));
  }
}
