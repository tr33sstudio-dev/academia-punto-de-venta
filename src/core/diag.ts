// Diagnóstico en pantalla (se activa con ?diag=1): para revisar en un celular real qué está pasando
// sin computador al lado. Muestra el equipo, el perfil elegido, la fluidez, cuántos objetos se dibujan
// y los errores de Babylon (p. ej. sombreadores que la tarjeta gráfica no pudo compilar).
import { Logger, type Scene } from '@babylonjs/core';
import { PERFIL } from './equipo';

export function activarDiagnostico(scene: Scene) {
  if (new URLSearchParams(location.search).get('diag') !== '1') return;
  const errores: string[] = [];
  const anterior = Logger.OnNewCacheEntry;
  Logger.OnNewCacheEntry = (entrada: string) => {
    anterior?.(entrada);
    if (/error|unable|fail/i.test(entrada)) errores.push(entrada.replace(/<[^>]+>/g, '').slice(0, 160));
  };
  window.addEventListener('error', (e) => errores.push(String(e.message).slice(0, 160)));
  const caja = document.createElement('pre');
  caja.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:9999;max-width:calc(100vw - 12px);margin:0;padding:8px 10px;border-radius:10px;background:rgba(0,0,0,.78);color:#9f9;font:11px/1.35 monospace;white-space:pre-wrap;pointer-events:none';
  document.body.append(caja);
  const motor = scene.getEngine();
  const gl = (motor as unknown as { _gl?: WebGLRenderingContext })._gl;
  setInterval(() => {
    caja.textContent = [
      `GPU: ${PERFIL.gpu || '?'} (${PERFIL.nivelGpu})`,
      `WebGL ${(motor as unknown as { webGLVersion?: number }).webGLVersion ?? "?"} · memoria ${PERFIL.memoria ?? '?'} GB · núcleos ${PERFIL.nucleos}`,
      `Perfil: ${PERFIL.motivo} · efectos ${PERFIL.calidad} · tienda ${PERFIL.tiendaCompleta ? 'completa' : 'liviana'}`,
      `FPS ${motor.getFps().toFixed(0)} · resolución ${(1 / motor.getHardwareScalingLevel()).toFixed(2)}x · dibujados ${scene.getActiveMeshes().length}`,
      gl ? `Bloques ${gl.getParameter((gl as WebGL2RenderingContext).MAX_FRAGMENT_UNIFORM_BLOCKS ?? 0) ?? '-'} · texturas ${gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS)}` : '',
      `Errores (${errores.length}):`,
      ...errores.slice(-4),
    ].join('\n');
  }, 500);
}
