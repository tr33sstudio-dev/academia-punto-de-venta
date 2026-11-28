/**
 * Sonidos de la experiencia, generados con WebAudio (sin archivos):
 * acierto, fallo, clic y transición. La música de ambiente es un archivo (public/musica/ambiente.mp3).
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

  // ---------- Música de ambiente (public/musica/ambiente.mp3, en bucle y baja) ----------
  // Pasa por WebAudio (un GainNode) porque en iPhone no se puede cambiar el volumen de un <audio>.
  private pista: HTMLAudioElement | null = null;
  private ganancia: GainNode | null = null;
  private volMusica = 0.22;
  private atenuada = false;
  /** Baja la música mientras habla la voz (para que se entienda bien). */
  atenuar(si: boolean) { if (this.atenuada !== si) { this.atenuada = si; this.rampa(this.musicaActiva ? this.meta() : 0, 0.5); } }
  private meta() { return this.atenuada ? this.volMusica * 0.4 : this.volMusica; }
  private rampa(v: number, seg: number) {
    if (!this.ganancia) return;
    const t = audio().currentTime, g = this.ganancia.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(v, t + seg);
  }
  iniciarMusica() {
    if (!this.musicaActiva) return;
    if (!this.pista) {
      this.pista = new Audio('musica/ambiente.mp3');
      this.pista.loop = true; this.pista.preload = 'auto';
      try {
        const c = audio();
        this.ganancia = c.createGain(); this.ganancia.gain.value = 0;
        c.createMediaElementSource(this.pista).connect(this.ganancia).connect(c.destination);
      } catch { this.pista.volume = this.volMusica; }
    }
    void this.pista.play().then(() => this.rampa(this.meta(), 3)).catch(() => { /* el navegador pide un toque antes */ });
  }
  pararMusica() {
    const a = this.pista; if (!a) return;
    this.rampa(0, 0.8);
    setTimeout(() => { if (!this.musicaActiva) a.pause(); }, 900);
  }

}

export const sonido = new Sonido();
