/** Guarda el avance en este navegador. Si el navegador no permite guardar, la experiencia funciona igual. */
export interface Resultado { puntaje: number; detalle: string; fecha: string }
export interface Estado { nombre: string; paso: number; resultados: Record<string, Resultado>; inicio: string; vioIntro?: boolean }

// v2: la ruta cambió (nueva actividad de distribución), así que el avance anterior no aplica
const CLAVE = 'pdv-progreso-v2';

export class Progreso {
  estado: Estado;
  constructor() {
    this.estado = this.leer() ?? Progreso.nuevo();
  }
  static nuevo(): Estado { return { nombre: '', paso: 0, resultados: {}, inicio: new Date().toISOString() }; }
  private leer(): Estado | null {
    try { const t = localStorage.getItem(CLAVE); return t ? (JSON.parse(t) as Estado) : null; } catch { return null; }
  }
  guardar() { try { localStorage.setItem(CLAVE, JSON.stringify(this.estado)); } catch { /* sin almacenamiento */ } }
  reiniciar() { this.estado = Progreso.nuevo(); this.guardar(); }
  get hayAvance() { return this.estado.paso > 0; }
  registrar(id: string, puntaje: number, detalle: string) {
    this.estado.resultados[id] = { puntaje: Math.round(Math.max(0, Math.min(100, puntaje))), detalle, fecha: new Date().toISOString() };
    this.guardar();
  }
}
