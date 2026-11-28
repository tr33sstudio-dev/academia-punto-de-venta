/**
 * Narración opcional. Está APAGADA por defecto; la persona la enciende con el botón de la barra.
 * - Cada frase es un MP3 de voz neural ya generado (public/voz/<clave>.mp3).
 *   Se generan todos con: npm run voces   (ver herramientas/generar_voces.mjs).
 * - En desarrollo, si falta una frase, el servidor la genera al vuelo.
 * - Título y texto se leen como frases separadas; la siguiente se precarga mientras suena la actual.
 * - Al cambiar de panel o tocar un botón, la voz se calla de inmediato (nunca se superponen).
 * - No se usa la voz del navegador (suena robótica): si falta un audio, simplemente no se lee.
 */
import { plano, clave as claveDe, vozEfectiva, type ConfigVoz } from './textoVoz.js';
import CONFIG from '../../herramientas/voz.json';
import { audio, sonido } from './sonido';

export interface OpcVoz { /** Voz de hombre (don Carlos, el administrador). */ hombre?: boolean }
const vozDe = (o?: OpcVoz) => vozEfectiva(CONFIG as ConfigVoz, !!o?.hombre);
const clave = (t: string, o?: OpcVoz) => claveDe(t, CONFIG, vozDe(o));

const CLAVE_PREF = 'pdv-voz';
const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));

class Voz {
  activa = false;
  private actual: HTMLAudioElement | null = null;
  private turno = 0;
  private cache = new Map<string, Promise<HTMLAudioElement | null>>();
  alCambiar: ((activa: boolean) => void) | null = null;

  constructor() {
    try { this.activa = localStorage.getItem(CLAVE_PREF) === 'si'; } catch { /* */ }
  }

  alternar() {
    this.activa = !this.activa;
    try { localStorage.setItem(CLAVE_PREF, this.activa ? 'si' : 'no'); } catch { /* */ }
    if (!this.activa) this.callar();
    this.alCambiar?.(this.activa);
    return this.activa;
  }

  private lista(partes: string | string[]) { return (Array.isArray(partes) ? partes : [partes]).map(plano).filter((t) => /[a-záéíóúñ0-9]/i.test(t)); }

  /** Descarga por adelantado los audios (para que la voz arranque justo cuando aparece el texto). */
  async preparar(partes: string | string[], o?: OpcVoz) {
    if (!this.activa) return;
    await Promise.all(this.lista(partes).map((t) => this.obtener(t, o)));
  }

  /**
   * Lee una o varias frases (texto o HTML) en orden, si la voz está encendida.
   * Devuelve una promesa que termina cuando acabó de leer (o cuando se interrumpe).
   */
  leer(partes: string | string[], forzar = false, o?: OpcVoz): Promise<void> {
    if (!this.activa && !forzar) return Promise.resolve();
    const lista = this.lista(partes);
    const mio = ++this.turno;
    this.detener();
    if (!lista.length) return Promise.resolve();
    lista.forEach((t, i) => { if (i < 2) this.obtener(t, o); });
    return (async () => {
      for (let i = 0; i < lista.length; i++) {
        if (mio !== this.turno) return;
        if (i + 1 < lista.length) this.obtener(lista[i + 1], o);
        const a = await this.obtener(lista[i], o);
        if (mio !== this.turno) return;
        if (!a) continue;
        this.actual = a;
        this.conectar(a);
        a.currentTime = 0;
        try { await a.play(); } catch { continue; }
        sonido.atenuar(true);
        await new Promise<void>((fin) => { a.onended = () => fin(); a.onpause = () => fin(); });
        sonido.atenuar(false);
        if (mio !== this.turno) return;
        await pausa(220);
      }
    })();
  }

  /** Descarga (y si hace falta, genera en desarrollo) el audio de una frase. */
  private obtener(texto: string, o?: OpcVoz): Promise<HTMLAudioElement | null> {
    const k = clave(texto, o);
    let p = this.cache.get(k);
    if (!p) {
      p = (async () => {
        const a = await this.cargar(`voz/${k}.mp3`);
        if (a) return a;
        if (import.meta.env.DEV) {
          try {
            const r = await fetch('/__voz', { method: 'POST', body: JSON.stringify({ clave: k, texto, hombre: !!o?.hombre }) });
            if (r.ok) return await this.cargar(`voz/${k}.mp3?g=1`);
          } catch { /* sin servidor */ }
        }
        // Si la frase aún no tiene audio con Gemini, se usa la voz anterior (edge-tts): nunca queda muda.
        if (CONFIG.proveedor === 'gemini') return this.cargar(`voz/${claveDe(texto, CONFIG, vozEfectiva({ ...(CONFIG as ConfigVoz), proveedor: 'edge' }, !!o?.hombre))}.mp3`);
        return null;
      })();
      this.cache.set(k, p);
      p.then((a) => { if (!a) this.cache.delete(k); });
    }
    return p;
  }

  private cargar(url: string): Promise<HTMLAudioElement | null> {
    return new Promise((ok) => {
      const a = new Audio();
      a.preload = 'auto'; a.volume = 0.95;
      const t = setTimeout(() => ok(null), 9000);
      a.oncanplay = () => { clearTimeout(t); a.oncanplay = null; ok(a); };
      a.onerror = () => { clearTimeout(t); ok(null); };
      a.src = url;
      a.load();
    });
  }

  private detener() {
    if (this.actual) { const a = this.actual; this.actual = null; a.pause(); }
  }

  callar() { this.turno++; this.detener(); }

  // ---------- Nivel de la voz (para mover la boca del personaje) ----------
  private analizador: AnalyserNode | null = null;
  private fuentes = new WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>();
  private datos: Float32Array<ArrayBuffer> | null = null;
  private conectar(a: HTMLAudioElement) {
    try {
      const c = audio();
      if (!this.analizador) { this.analizador = c.createAnalyser(); this.analizador.fftSize = 512; this.analizador.connect(c.destination); this.datos = new Float32Array(this.analizador.fftSize); }
      if (!this.fuentes.has(a)) { const s = c.createMediaElementSource(a); s.connect(this.analizador); this.fuentes.set(a, s); }
    } catch { /* sin WebAudio: la voz suena igual, solo sin lipsync */ }
  }
  /** Volumen actual de la voz (0 a 1, aprox.). */
  nivel(): number {
    if (!this.analizador || !this.datos || !this.actual || this.actual.paused) return 0;
    this.analizador.getFloatTimeDomainData(this.datos);
    let s = 0; for (let i = 0; i < this.datos.length; i++) s += this.datos[i] * this.datos[i];
    return Math.min(1, Math.sqrt(s / this.datos.length) * 6);
  }
}

export const voz = new Voz();
