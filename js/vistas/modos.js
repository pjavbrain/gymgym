// Vista 0: elegir el modo de entrenamiento (gimnasio, casa con equipo, casa sin equipo).

import { el, limpiar } from '../ui.js';
import { getDia, partesDia } from '../rutina.js';
import { getSesionAbierta } from '../db.js';
import { progresoCasa } from './casa.js';
import { irA } from '../app.js';

const MODOS = [
  { hash: '#/gym', nombre: 'Gimnasio', detalle: 'Tu rutina de la semana, día por día' },
  { hash: '#/casa/casa-equipo', modo: 'casa-equipo', nombre: 'Casa con equipo', detalle: 'Circuito con bandas elásticas' },
  { hash: '#/casa/casa-sin-equipo', modo: 'casa-sin-equipo', nombre: 'Casa sin equipo', detalle: 'Circuito con tu peso corporal' },
];

export async function montar(cont) {
  limpiar(cont);

  cont.appendChild(el('h1', { class: 'titulo titulo-pantalla titulo-inicio', text: '¿Dónde entrenas hoy?' }));

  const abierta = await getSesionAbierta();
  if (abierta) {
    const nombre = partesDia(getDia(abierta.diaId) || { nombre: abierta.diaNombre }).nombre.toLowerCase();
    cont.appendChild(el('div', { class: 'aviso' }, [
      el('p', { text: `Tienes el ${nombre} del gimnasio sin cerrar.` }),
      el('button', {
        class: 'btn btn-principal',
        text: `Continuar el ${nombre}`,
        onclick: () => irA(`#/dia/${abierta.diaId}`),
      }),
    ]));
  }

  const lista = el('ul', { class: 'lista' });
  for (const m of MODOS) {
    const enCurso = m.modo ? progresoCasa(m.modo) != null : abierta != null;
    lista.appendChild(el('li', {}, [
      el('button', { class: 'fila' + (enCurso ? ' fila--hoy' : ''), onclick: () => irA(m.hash) }, [
        el('span', { class: 'fila-dia-nombre' }, [m.nombre, enCurso && el('span', { class: 'hoy', text: 'En curso' })]),
        el('span', { class: 'fila-dia-foco', text: m.detalle }),
      ]),
    ]));
  }
  cont.appendChild(lista);
}
