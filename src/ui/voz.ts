/**
 * Narración opcional. Está APAGADA por defecto; la persona la enciende con el botón de la barra.
 * - Cada frase es un MP3 de voz neural ya generado (public/voz/<clave>.mp3).
 *   Se generan todos con: npm run voces   (ver herramientas/generar_voces.mjs).
 * - En desarrollo, si falta una frase, el servidor la anota en herramientas/frases_extra.json para grabarla.
 * - Título y texto se leen como frases separadas; la siguiente se precarga mientras suena la actual.
 * - Las lecturas van en cola: cada audio se escucha completo antes del siguiente (nunca se cortan ni se superponen).
 *   Solo se corta al saltar la intro, apagar la voz o salir a explorar.
 * - Solo se usa la voz de la narradora (y la de don Carlos): ni la del navegador ni la anterior (edge-tts), que suenan robóticas.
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
    if (!lista.length) return Promise.resolve();
    // Cada lectura espera a que termine la anterior: los audios nunca se cortan entre sí.
    // Si la misma lectura ya está en espera (por ejemplo, el mismo aviso dos veces), no se repite.
    const id = (o?.hombre ? 'h|' : 'm|') + lista.join('|');
    const pendiente = this.enEspera.get(id);
    if (pendiente) return pendiente;
    const mio = this.turno;
    lista.slice(0, 2).forEach((t) => this.obtener(t, o));
    const p = this.cola.then(async () => {
      this.enEspera.delete(id);
      for (let i = 0; i < lista.length; i++) {
        if (mio !== this.turno) return;
        if (i + 1 < lista.length) this.obtener(lista[i + 1], o);
        const a = await this.obtener(lista[i], o);
        if (mio !== this.turno) return;
        if (!a) continue;
        this.actual = a;
        this.hombre = !!o?.hombre;
        this.conectar(a);
        a.currentTime = 0;
        try { await a.play(); } catch { continue; }
        sonido.atenuar(true);
        await new Promise<void>((fin) => { a.onended = () => fin(); a.onpause = () => fin(); });
        sonido.atenuar(false);
        if (mio !== this.turno) return;
        await pausa(220);
      }
    });
    this.enEspera.set(id, p);
    this.cola = p.catch(() => undefined);
    return p;
  }
  private cola: Promise<unknown> = Promise.resolve();
  private enEspera = new Map<string, Promise<void>>();
  private hombre = false;
  /** Termina cuando ya no queda nada por leer (incluye lo que se pida justo ahora). Máximo 2 minutos por seguridad. */
  async silencio(): Promise<void> {
    const limite = performance.now() + 120000;
    await pausa(80);
    for (;;) {
      const c = this.cola;
      await Promise.race([c, pausa(Math.max(0, limite - performance.now()))]);
      if (c === this.cola || performance.now() >= limite) return;
    }
  }
  /** true mientras suena (o espera turno) alguna lectura. */
  get hablando() { return !!this.actual && !this.actual.paused || this.enEspera.size > 0; }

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

  /** Corta la voz y descarta lo que esperaba turno (saltar la intro, apagar la voz, salir a explorar). */
  callar() { this.turno++; this.enEspera.clear(); this.cola = Promise.resolve(); this.detener(); }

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
  /** Volumen actual de la voz (0 a 1, aprox.). Con hombre=true, solo cuenta la voz de don Carlos (no la narradora). */
  nivel(hombre?: boolean): number {
    if (!this.analizador || !this.datos || !this.actual || this.actual.paused) return 0;
    if (hombre !== undefined && hombre !== this.hombre) return 0;
    this.analizador.getFloatTimeDomainData(this.datos);
    let s = 0; for (let i = 0; i < this.datos.length; i++) s += this.datos[i] * this.datos[i];
    return Math.min(1, Math.sqrt(s / this.datos.length) * 6);
  }
}

export const voz = new Voz();
