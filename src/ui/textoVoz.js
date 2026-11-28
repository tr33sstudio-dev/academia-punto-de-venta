// Normalización de textos para la voz. Lo usan la aplicación (src/ui/voz.ts) y el script que
// genera los audios por adelantado (herramientas/generar_voces.mjs), así ambos calculan la misma clave.

/** Palabras en MAYÚSCULAS (énfasis visual) -> minúscula con inicial: si no, la voz las deletrea o las lee raro. */
const sinMayusculas = (t) => t.replace(/\b([A-ZÁÉÍÓÚÑÜ]{3,})\b/g, (p) => (['PUM', 'SKU', 'OSA', 'OOS', 'SOS', 'SOV', 'POP', 'TAT', 'PMU'].includes(p) ? p : p[0] + p.slice(1).toLowerCase()));

/** Números como los diría una persona: miles sin puntos, pesos, centavos, decimales y porcentajes. */
const numeros = (t) => t
  .replace(/\$\s?(\d{1,3}(?:\.\d{3})+|\d+)(,(\d{1,2}))?/g, (_, n, __, c) => `${n.replace(/\./g, '')} pesos${c && Number(c) ? ` con ${Number(c.length === 1 ? c + '0' : c)} centavos` : ''}`)
  .replace(/(\d{1,3}(?:\.\d{3})+)/g, (n) => n.replace(/\./g, ''))
  .replace(/(\d+),(\d+)/g, '$1 coma $2')
  .replace(/(\d)\s?%/g, '$1 por ciento')
  .replace(/\s?\/\s?g\b/g, ' por gramo').replace(/\s?\/\s?ml\b/g, ' por mililitro')
  .replace(/\s=\s/g, ' es igual a ')
  .replace(/\$/g, '');

/** Convierte HTML de los paneles en texto para leer en voz alta. */
export function plano(html) {
  const t = String(html)
    .replace(/<br\s*\/?>/gi, '. ')
    .replace(/<\/(p|li|div|h\d)>/gi, '. ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/[•«»"“”]/g, '')
    .replace(/÷/g, ' dividido entre ').replace(/×/g, ' por ').replace(/−/g, ' menos ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:!?])/g, '$1')
    .replace(/([.!?:])\s*\.+/g, '$1')
    .trim();
  return numeros(sinMayusculas(t)).replace(/\s+/g, ' ').trim();
}

/**
 * Clave corta y estable del audio de un texto. Incluye la voz y la velocidad (herramientas/voz.json):
 * si se cambia la voz, se generan audios nuevos.
 */
export function clave(texto, cfg, voz = cfg.voz) {
  const t = voz + '|' + cfg.velocidad + '|' + texto;
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822519); }
  return ((h1 >>> 0).toString(36) + (h2 >>> 0).toString(36)).slice(0, 14);
}

/**
 * Identificador de la voz que se usa (entra en la clave del audio).
 * - proveedor "gemini": voz de Google AI Studio (modelo, voz y estilo); cambiar cualquiera crea audios nuevos.
 * - si no: voz neural de Microsoft (edge-tts).
 */
export function vozEfectiva(cfg, hombre = false) {
  if (cfg.proveedor === 'gemini' && cfg.gemini) {
    const g = cfg.gemini;
    return hombre ? `gemini:${g.modelo}:${g.vozHombre ?? g.voz}:${g.estiloHombre ?? g.estilo ?? ''}` : `gemini:${g.modelo}:${g.voz}:${g.estilo ?? ''}`;
  }
  return hombre ? (cfg.vozHombre ?? cfg.voz) : cfg.voz;
}
