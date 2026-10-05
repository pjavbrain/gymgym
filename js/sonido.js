// Aviso sonoro (WebAudio, sin archivos) + vibracion.

let ctx = null;

// Debe llamarse desde un gesto del usuario (primer toque) para desbloquear audio en iOS.
export function desbloquearAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    // "silencio" corto para completar el desbloqueo
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    g.gain.value = 0;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.02);
  } catch (_) { /* sin audio: no pasa nada */ }
}

function bip(cuando, freq, dur) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, cuando);
  g.gain.exponentialRampToValueAtTime(0.5, cuando + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, cuando + dur);
  o.connect(g).connect(ctx.destination);
  o.start(cuando);
  o.stop(cuando + dur + 0.02);
}

// Ejecuta `tocar(t0)` si hay audio disponible; nunca lanza.
function conAudio(tocar) {
  try {
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    tocar(ctx.currentTime + 0.01);
  } catch (_) { /* ignore */ }
}

function vibrar(patron) {
  try {
    if (navigator.vibrate) navigator.vibrate(patron);
  } catch (_) { /* ignore */ }
}

// Fin del descanso: tres pitidos cortos.
export function avisoFinDescanso() {
  conAudio((t0) => {
    bip(t0, 880, 0.16);
    bip(t0 + 0.22, 880, 0.16);
    bip(t0 + 0.44, 1175, 0.28);
  });
  vibrar([220, 120, 220, 120, 420]);
}

// Cuenta final del tiempo de trabajo (3, 2, 1): un pitido corto y grave.
export function bipCuenta() {
  conAudio((t0) => bip(t0, 660, 0.12));
  vibrar(60);
}

// Fin del tiempo de trabajo: un solo pitido largo, distinto al del descanso.
export function avisoFinTiempo() {
  conAudio((t0) => bip(t0, 1397, 1));
  vibrar([700]);
}
