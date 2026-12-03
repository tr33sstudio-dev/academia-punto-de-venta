// Perfil del equipo: decide qué tienda se carga (completa o liviana) y cuántos efectos se dibujan,
// según la tarjeta gráfica, la memoria, los núcleos y la red. Un celular potente ve la tienda completa;
// uno de gama baja, la liviana y sin efectos. Se puede forzar con ?calidad=alta|media|baja.

export type Calidad = 'alta' | 'media' | 'baja';
export type NivelGpu = 'alto' | 'medio' | 'bajo' | 'desconocido';

export interface Perfil {
  /** Efectos: alta (PC), media (sombras y brillo), baja (sin sombras ni brillo). */
  calidad: Calidad;
  /** true: tienda.glb (27 MB, texturas de 1024 px). false: tienda_movil.glb (13 MB, 512 px). */
  tiendaCompleta: boolean;
  /** Resolución máxima respecto a los píxeles de la pantalla (luego se ajusta sola según la fluidez). */
  resMax: number;
  tactil: boolean;
  gpu: string;
  nivelGpu: NivelGpu;
  memoria?: number;
  nucleos: number;
  redLenta: boolean;
  motivo: string;
}

/** Nombre de la tarjeta gráfica que informa el navegador (p. ej. «Adreno (TM) 730», «Mali-G57», «Apple GPU»). */
function nombreGpu(): string {
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return '';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const r = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return r;
  } catch { return ''; }
}

/** Clasifica las tarjetas gráficas de celular más comunes. */
export function nivelDeGpu(nombre: string): NivelGpu {
  const s = nombre.toLowerCase();
  let m = s.match(/adreno[^0-9]*(\d{3})/);
  if (m) { const n = +m[1]; return n >= 640 ? 'alto' : n >= 615 ? 'medio' : 'bajo'; }   // 640+ y toda la serie 7xx/8xx; 610 y menos, gama baja
  if (/immortalis|xclipse|apple (a|m)\d|apple gpu/.test(s)) return 'alto';              // gama alta de MediaTek/Samsung, iPhone
  m = s.match(/mali-g(\d+)/);
  if (m) { const n = +m[1]; if ([76, 77, 78].includes(n) || n >= 710) return 'alto'; if ([68, 610, 615].includes(n)) return 'medio'; return 'bajo'; }
  if (/mali-t|powervr|sgx|videocore/.test(s)) return 'bajo';
  if (/nvidia|geforce|radeon|\brtx\b|\bgtx\b|iris xe|arc\b/.test(s)) return 'alto';            // tabletas-PC y portátiles táctiles
  return 'desconocido';
}

function redLenta(): boolean {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string; downlink?: number } }).connection;
  if (!c) return false;
  if (c.saveData) return true;
  if (c.effectiveType && /(^|-)2g|3g/.test(c.effectiveType)) return true;
  return typeof c.downlink === 'number' && c.downlink > 0 && c.downlink < 4;
}

/** Red buena para bajar la tienda completa (27 MB) sin hacer esperar: 8 Mbps o más. Sin dato (iPhone), se asume que sí. */
function redRapida(): boolean {
  const c = (navigator as Navigator & { connection?: { downlink?: number; effectiveType?: string } }).connection;
  if (!c || typeof c.downlink !== 'number' || c.downlink <= 0) return true;
  return c.downlink >= 8 && (!c.effectiveType || c.effectiveType === '4g');
}

export function detectarPerfil(): Perfil {
  const tactil = matchMedia('(pointer: coarse)').matches;
  const gpu = nombreGpu();
  const nivelGpu = nivelDeGpu(gpu);
  const memoria = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const nucleos = navigator.hardwareConcurrency || 4;
  const lenta = redLenta();
  const dpr = window.devicePixelRatio || 1;
  const base = { tactil, gpu, nivelGpu, memoria, nucleos, redLenta: lenta };

  const forzada = new URLSearchParams(location.search).get('calidad');
  if (forzada === 'alta' || forzada === 'media' || forzada === 'baja')
    return { ...base, calidad: forzada, tiendaCompleta: forzada === 'alta' || (forzada === 'media' && !tactil), resMax: Math.min(dpr, forzada === 'alta' ? 1.75 : 2), motivo: 'forzada en la dirección' };

  // Computador: todo, salvo que la red sea lenta (entonces la tienda liviana, pero con todos los efectos)
  if (!tactil) return { ...base, calidad: 'alta', tiendaCompleta: !lenta, resMax: Math.min(dpr, 1.75), motivo: lenta ? 'computador con red lenta' : 'computador' };

  const esApple = /apple/i.test(gpu);
  const potente = nivelGpu === 'alto' && (memoria === undefined || memoria >= 6) && (esApple || nucleos >= 6);
  const debil = nivelGpu === 'bajo' || (memoria !== undefined && memoria <= 3) || nucleos <= 4;

  if (potente) { const completa = !lenta && redRapida(); return { ...base, calidad: 'media', tiendaCompleta: completa, resMax: Math.min(dpr, 2), motivo: completa ? 'celular potente' : 'celular potente con red justa' }; }
  if (debil) return { ...base, calidad: 'baja', tiendaCompleta: false, resMax: Math.min(dpr, 1.5), motivo: 'celular de gama baja' };
  // gama media o sin datos: tienda liviana; las tabletas de pantalla grande con sombras y brillo
  const grande = Math.min(screen.width, screen.height) >= 820;
  return { ...base, calidad: grande ? 'media' : 'baja', tiendaCompleta: false, resMax: Math.min(dpr, 2), motivo: grande ? 'tableta de gama media' : 'celular de gama media' };
}

export const PERFIL: Perfil = detectarPerfil();
// para revisar en la consola qué decidió el equipo (window.__perfil)
(window as unknown as { __perfil: Perfil }).__perfil = PERFIL;
console.info('[equipo]', PERFIL.motivo, PERFIL);
