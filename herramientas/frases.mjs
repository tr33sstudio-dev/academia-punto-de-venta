// Frases de la experiencia y generación de su audio (edge-tts o Gemini). Lo usan:
// herramientas/generar_voces.mjs (npm run voces), el estudio de voces (npm run estudio-voces) y el servidor de Vite.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { plano, clave, vozEfectiva } from '../src/ui/textoVoz.js';
import { todasLasLineasAdmin } from '../src/datos/dialogosAdmin.js';
import { ttsGemini } from './gemini_tts.mjs';

export const RAIZ = resolve(import.meta.dirname, '..');
export const DIR_VOZ = join(RAIZ, 'public/voz');
export const ARCHIVO_CFG = join(RAIZ, 'herramientas/voz.json');
export const leerConfig = () => JSON.parse(readFileSync(ARCHIVO_CFG, 'utf8'));
export const guardarConfig = (cfg) => writeFileSync(ARCHIVO_CFG, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
export const archivoDe = (t, cfg, hombre) => join(DIR_VOZ, clave(t, cfg, vozEfectiva(cfg, hombre)) + '.mp3');

/** Lee los literales de texto del código: '…', "…" y `…` (también plantillas anidadas dentro de ${…}). */
function literales(src) {
  const out = [];
  let i = 0;
  const cadena = (q) => { let s = ''; i++; while (i < src.length && src[i] !== q && src[i] !== '\n') { if (src[i] === '\\') { s += src[i] + (src[i + 1] ?? ''); i += 2; } else s += src[i++]; } i++; return s; };
  const plantilla = () => {   // i está en la comilla invertida
    let s = '', conVariables = false; i++;
    while (i < src.length && src[i] !== '`') {
      if (src[i] === '\\') { s += src[i] + (src[i + 1] ?? ''); i += 2; continue; }
      if (src[i] === '$' && src[i + 1] === '{') { conVariables = true; i += 2; codigo('}'); continue; }
      s += src[i++];
    }
    i++;
    if (!conVariables) out.push(s);
  };
  const codigo = (fin) => {
    let prof = 0;
    while (i < src.length) {
      const c = src[i];
      if (fin && c === '}' && prof === 0) { i++; return; }
      if (c === '{') prof++; else if (c === '}') prof--;
      if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '*') { const k = src.indexOf('*/', i + 2); i = k < 0 ? src.length : k + 2; continue; }
      if (c === "'" || c === '"') { out.push(cadena(c)); continue; }
      if (c === '`') { plantilla(); continue; }
      i++;
    }
  };
  codigo(null);
  return out;
}
/** Todas las frases fijas del código: [{ t, hombre }] (las de don Carlos, con voz de hombre). */
export function recolectarFrases() {
  const archivos = [];
  const recorrer = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) recorrer(p); else if (/\.(ts|js)$/.test(f) && !f.endsWith('.d.ts')) archivos.push(p); } };
  recorrer(join(RAIZ, 'src'));
  const frases = new Map();
  for (const a of archivos) {
    const hombre = /dialogosAdmin/.test(a);
    for (const lit of literales(readFileSync(a, 'utf8'))) {
      if (lit.length < 6) continue;
      const crudo = lit.replace(/\\'/g, "'").replace(/\\n/g, ' ');
      // debe parecer una frase (o una exclamación de los avisos, como «¡Correcto!»)
      // (dos palabras o más, aunque estén unidas por «y», comas o «·»: «Marketing y mercadeo», «PUM, index y parity»)
      if (!(/\s/.test(crudo) && (crudo.match(/[a-záéíóúñ]{2,}/gi) ?? []).length >= 2) && !/^¡[a-záéíóúñ ]{3,}!$/i.test(crudo)) continue;
      // los textos con HTML (negritas, recuadro de fórmula) se revisan sin las etiquetas: el atributo class="…" no es código
      const sinHtml = /<\/?[a-z][^>]*>/i.test(crudo) ? crudo.replace(/<[^>]+>/g, ' ') : crudo;
      if (/__|--|^\.|\d+px|sans-serif|pointer:|\bvidrio\b|\bspan\b/.test(sinHtml)) continue;   // clases CSS y fuentes, no son frases
      // código o CSS; el punto y coma en un párrafo («…entrepaños; cada producto…») sí es una frase
      if (/^[\w./-]+$/.test(crudo) || /[{}]|\S=|=\S|;\S|^\s*[a-z-]+\s*:[^;]*;|\bimport\b|\.png|\.glb|rgba?\(/.test(sinHtml)) continue;
      const t = plano(crudo);
      if (t.length >= 6) frases.set((hombre ? 'h|' : 'm|') + t, { t, hombre });
    }
  }
  for (const crudo of todasLasLineasAdmin()) { const t = plano(crudo); frases.set('h|' + t, { t, hombre: true }); }
  // frases con datos variables que se oyeron en la app sin audio (las anota el servidor de desarrollo)
  const extra = join(RAIZ, 'herramientas/frases_extra.json');
  if (existsSync(extra)) for (const f of JSON.parse(readFileSync(extra, 'utf8'))) frases.set((f.hombre ? 'h|' : 'm|') + f.t, { t: f.t, hombre: !!f.hombre });
  return [...frases.values()];
}

const edge = (voz, velocidad, texto, archivo) => new Promise((ok) => {
  const p = spawn('python', ['-m', 'edge_tts', '--voice', voz, `--rate=${velocidad}`, '--text', texto, '--write-media', archivo], { windowsHide: true });
  p.on('close', (c) => ok(c === 0)); p.on('error', () => ok(false));
});

/** Genera el audio de una frase con la voz configurada y lo guarda en el archivo indicado. */
export async function generarAudio(t, hombre, cfg, archivo, opcGemini) {
  if (cfg.proveedor === 'gemini' || opcGemini) {
    const g = cfg.gemini;
    const o = opcGemini ?? { modelo: g.modelo, voz: hombre ? (g.vozHombre ?? g.voz) : g.voz, estilo: hombre ? (g.estiloHombre ?? g.estilo) : g.estilo };
    writeFileSync(archivo, await ttsGemini(t, o));
    return true;
  }
  return edge(hombre ? (cfg.vozHombre ?? cfg.voz) : cfg.voz, cfg.velocidad, t, archivo);
}
