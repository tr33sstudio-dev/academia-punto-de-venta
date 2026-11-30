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
  /**
   * Partes que la persona ya recorrió completas (intro y actividades). Al repetir una actividad puede seguir
   * sin esperar a la narración; al empezar toda la ruta de nuevo se borra (ver olvidarHecho).
   */
  hecho(id: string): boolean {
    try { return (JSON.parse(localStorage.getItem('pdv-hecho') ?? '[]') as string[]).includes(id); } catch { return false; }
  }
  /** Al empezar la ruta de nuevo: todo vuelve a ser como la primera vez (se espera a la narradora en cada parte). */
  olvidarHecho() { try { localStorage.removeItem('pdv-hecho'); } catch { /* sin almacenamiento */ } }
  marcarHecho(id: string) {
    try {
      const l = JSON.parse(localStorage.getItem('pdv-hecho') ?? '[]') as string[];
      if (!l.includes(id)) localStorage.setItem('pdv-hecho', JSON.stringify([...l, id]));
    } catch { /* sin almacenamiento */ }
  }
  registrar(id: string, puntaje: number, detalle: string) {
    this.estado.resultados[id] = { puntaje: Math.round(Math.max(0, Math.min(100, puntaje))), detalle, fecha: new Date().toISOString() };
    this.guardar();
  }
}
