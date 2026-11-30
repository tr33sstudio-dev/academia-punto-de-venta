import type { Mundo } from '../core/mundo';
import type { UI } from '../ui/ui';
import type { Progreso } from '../core/progreso';
import type { NombreIcono } from '../ui/iconos';

export interface Contexto { mundo: Mundo; ui: UI; progreso: Progreso }

export interface ResultadoActividad {
  puntaje: number; detalle: string;
  /** Se ejecuta al cerrar «Actividad completada» (p. ej., para dejar la tienda como estaba después de verla organizada). */
  despues?: () => Promise<void>;
}

export interface Actividad {
  id: string;
  titulo: string;
  /** Dónde ocurre (estand o zona de la tienda). */
  lugar: string;
  icono: NombreIcono;
  /** Qué va a aprender (se muestra antes de empezar). */
  aprendera: string[];
  minutos: number;
  /** Si no suma al puntaje (bienvenida, recorrido). */
  sinPuntaje?: boolean;
  ejecutar(ctx: Contexto): Promise<ResultadoActividad>;
  /** Mensaje clave que se muestra al terminar. */
  clave: string;
}

/** Espera un toque sobre un objeto marcado como tocable. Devuelve sus datos. */
export function esperarToque(ctx: Pick<Contexto, 'mundo'>, filtro?: (dato: Record<string, any>) => boolean): Promise<{ dato: Record<string, any>; malla: any } | null> {
  return new Promise((resolver) => {
    ctx.mundo.alTocar = (m) => {
      const dato = m?.metadata ?? null;
      if (!dato) { resolver(null); return; }
      if (filtro && !filtro(dato)) return;
      resolver({ dato, malla: m });
    };
  });
}

export const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
