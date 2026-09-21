// Ayuda: glosario en un <dialog> sobre la vista actual.
// No es una ruta: abrirlo no desmonta la vista, asi el descanso sigue corriendo debajo.

import { el } from './ui.js';
import { GLOSARIO } from './glosario.js';

let dialogo = null;

function crear() {
  const cerrar = () => dialogo.close();

  const secciones = GLOSARIO.map((s) => el('section', {}, [
    el('h2', { class: 'bloque-titulo', text: s.titulo }),
    el('dl', { class: 'glosario' }, s.terminos.flatMap((t) => [
      el('dt', { class: 'glosario-termino', text: t.termino }),
      el('dd', { class: 'glosario-texto', text: t.texto }),
    ])),
  ]));

  const btnArriba = el('button', { class: 'header-exportar', type: 'button', text: 'Cerrar', onclick: cerrar });

  dialogo = el('dialog', { class: 'ayuda', 'aria-labelledby': 'ayuda-titulo' }, [
    el('div', { class: 'ayuda-cabeza' }, [
      el('h1', { id: 'ayuda-titulo', class: 'titulo ayuda-titulo', text: 'Glosario' }),
      btnArriba,
    ]),
    el('div', { class: 'ayuda-cuerpo' }, [
      el('p', { class: 'subtitulo', text: 'Los términos que aparecen en tus rutinas.' }),
      ...secciones,
      el('button', { class: 'btn btn-principal ayuda-cerrar', type: 'button', text: 'Cerrar', onclick: cerrar }),
    ]),
  ]);
  document.body.appendChild(dialogo);
  return btnArriba;
}

export function abrirAyuda() {
  const btnArriba = dialogo ? dialogo.querySelector('.ayuda-cabeza button') : crear();
  if (dialogo.open) return;
  dialogo.showModal();
  dialogo.querySelector('.ayuda-cuerpo').scrollTop = 0;
  btnArriba.focus();
}
