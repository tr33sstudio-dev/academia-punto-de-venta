/**
 * Sonidos de la experiencia, generados con WebAudio (sin archivos):
 * acierto, fallo, clic, transición y una música de ambiente suave (se activa con el botón «Música»).
 * Todo pasa por un AudioContext compartido; la voz también lo usa para medir el volumen (lipsync).
 */
let ctx: AudioContext | null = null;
export function audio(): AudioContext {
  if (!ctx) ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

const PREF_SFX = 'pdv-sfx', PREF_MUSICA = 'pdv-musica';
const leer = (k: string, d: boolean) => { try { const v = localStorage.getItem(k); return v === null ? d : v === 'si'; } catch { return d; } };
const guardar = (k: string, v: boolean) => { try { localStorage.setItem(k, v ? 'si' : 'no'); } catch { /* */ } };

class Sonido {
  efectos = leer(PREF_SFX, true);
  musicaActiva = leer(PREF_MUSICA, true);
  private musica: { parar: () => void } | null = null;
  private salida: GainNode | null = null;

  private destino(): GainNode {
    const c = audio();
    if (!this.salida) { this.salida = c.createGain(); this.salida.gain.value = 0.9; this.salida.connect(c.destination); }
    return this.salida;
  }

  /** Nota corta con envolvente suave. */
  private nota(f: number, t0: number, dur: number, tipo: OscillatorType = 'sine', vol = 0.18, deslizar = 0) {
    const c = audio(); const o = c.createOscillator(); const g = c.createGain();
    o.type = tipo; o.frequency.setValueAtTime(f, t0);
    if (deslizar) o.frequency.exponentialRampToValueAtTime(f * deslizar, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.destino()); o.start(t0); o.stop(t0 + dur + 0.05);
  }

  acierto() { if (!this.efectos) return; const t = audio().currentTime; this.nota(784, t, 0.18, 'sine', 0.16); this.nota(1175, t + 0.09, 0.32, 'sine', 0.14); this.nota(1568, t + 0.09, 0.32, 'triangle', 0.05); }
  fallo() { if (!this.efectos) return; const t = audio().currentTime; this.nota(220, t, 0.22, 'triangle', 0.16, 0.8); this.nota(165, t + 0.12, 0.3, 'triangle', 0.14, 0.85); }
  clic() { if (!this.efectos) return; const t = audio().currentTime; this.nota(1400, t, 0.05, 'square', 0.025); }
  logro() { if (!this.efectos) return; const t = audio().currentTime; [523, 659, 784, 1047].forEach((f, i) => this.nota(f, t + i * 0.09, 0.4, 'sine', 0.13)); }
  /** Transición suave (ruido filtrado que barre). */
  transicion() {
    if (!this.efectos) return;
    const c = audio(); const t = c.currentTime; const dur = 0.55;
    const b = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate); const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.5;
    const s = c.createBufferSource(); s.buffer = b;
    const fl = c.createBiquadFilter(); fl.type = 'bandpass'; fl.Q.value = 1.2; fl.frequency.setValueAtTime(400, t); fl.frequency.exponentialRampToValueAtTime(2400, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g).connect(this.destino()); s.start(t);
  }

  alternarEfectos() { this.efectos = !this.efectos; guardar(PREF_SFX, this.efectos); return this.efectos; }
  alternarMusica() { this.musicaActiva = !this.musicaActiva; guardar(PREF_MUSICA, this.musicaActiva); this.musicaActiva ? this.iniciarMusica() : this.pararMusica(); return this.musicaActiva; }

  /** Música de ambiente: acordes suaves (pad) que cambian lento, con filtro cálido. Muy baja. */
  iniciarMusica() {
    if (!this.musicaActiva || this.musica) return;
    const c = audio();
    const master = c.createGain(); master.gain.value = 0; master.connect(this.destino());
    master.gain.linearRampToValueAtTime(0.055, c.currentTime + 4);
    const filtro = c.createBiquadFilter(); filtro.type = 'lowpass'; filtro.frequency.value = 900; filtro.Q.value = 0.4; filtro.connect(master);
    // progresión cálida (Do maj7 · La m7 · Fa maj7 · Sol 6)
    const acordes = [[261.6, 329.6, 392.0, 493.9], [220.0, 261.6, 329.6, 392.0], [174.6, 220.0, 261.6, 329.6], [196.0, 246.9, 293.7, 329.6]];
    const voces = acordes[0].map(() => { const o = c.createOscillator(); o.type = 'sine'; const g = c.createGain(); g.gain.value = 0.22; o.connect(g).connect(filtro); o.start(); return o; });
    const o2 = acordes[0].map((f) => { const o = c.createOscillator(); o.type = 'triangle'; o.detune.value = 7; o.frequency.value = f / 2; const g = c.createGain(); g.gain.value = 0.06; o.connect(g).connect(filtro); o.start(); return o; });
    let k = 0;
    const cambiar = () => {
      const a = acordes[k % acordes.length]; const t = c.currentTime;
      voces.forEach((o, i) => o.frequency.setTargetAtTime(a[i], t, 1.2));
      o2.forEach((o, i) => o.frequency.setTargetAtTime(a[i] / 2, t, 1.2));
      k++;
    };
    cambiar();
    const id = setInterval(cambiar, 7000);
    this.musica = { parar: () => { clearInterval(id); const t = c.currentTime; master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(0, t, 0.6); setTimeout(() => { [...voces, ...o2].forEach((o) => o.stop()); master.disconnect(); }, 3000); } };
  }
  pararMusica() { this.musica?.parar(); this.musica = null; }
}

export const sonido = new Sonido();
