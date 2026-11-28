// Genera por adelantado los audios de voz de todas las frases de la experiencia.
// Uso:  npm run voces            (genera solo los que faltan)
//       npm run voces -- --muestras   (genera muestras de varias voces en muestras_voz/ para elegir)
// La voz y la velocidad se configuran en herramientas/voz.json.
import { readFileSync, readdirSync, statSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { plano, clave } from '../src/ui/textoVoz.js';
import { todasLasLineasAdmin } from '../src/datos/dialogosAdmin.js';

const raiz = resolve(import.meta.dirname, '..');
const cfg = JSON.parse(readFileSync(join(raiz, 'herramientas/voz.json'), 'utf8'));
const destino = join(raiz, 'public/voz');
mkdirSync(destino, { recursive: true });

const tts = (voz, velocidad, texto, archivo) => new Promise((ok) => {
  const p = spawn('python', ['-m', 'edge_tts', '--voice', voz, `--rate=${velocidad}`, '--text', texto, '--write-media', archivo], { windowsHide: true });
  p.on('close', (c) => ok(c === 0)); p.on('error', () => ok(false));
});

if (process.argv.includes('--muestras')) {
  const dir = join(raiz, 'muestras_voz');
  mkdirSync(dir, { recursive: true });
  const texto = 'Bienvenida a la Academia del Punto de Venta. Hoy va a aprender a ganar la batalla que se da en la góndola. Toque la etiqueta de precio que está en el borde del entrepaño.';
  const voces = ['es-CO-SalomeNeural', 'es-CO-GonzaloNeural', 'es-MX-DaliaNeural', 'es-US-PalomaNeural', 'en-US-AvaMultilingualNeural', 'en-US-EmmaMultilingualNeural', 'en-US-AndrewMultilingualNeural'];
  for (const v of voces) { const ok = await tts(v, '-4%', texto, join(dir, `${v}.mp3`)); console.log(ok ? 'listo' : 'ERROR', v); }
  process.exit(0);
}

// 1) Frases: todos los textos literales del código (sin variables ${...})
const archivos = [];
const recorrer = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) recorrer(p); else if (/\.(ts|js)$/.test(f) && !f.endsWith('.d.ts')) archivos.push(p); } };
recorrer(join(raiz, 'src'));
const frases = new Map(); // texto -> voz (las frases de don Carlos usan la voz de hombre)
// Las plantillas `...` se leen completas (con ${...} adentro) para no emparejar mal las comillas;
// las que llevan variables se descartan (no se pueden generar por adelantado).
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
for (const a of archivos) {
  const src = readFileSync(a, 'utf8');
  const voz = /dialogosAdmin/.test(a) ? (cfg.vozHombre ?? cfg.voz) : cfg.voz;
  for (const lit of literales(src)) {
    if (lit.length < 8) continue;
    const crudo = lit.replace(/\\'/g, "'").replace(/\\n/g, ' ');
    if (!/[a-záéíóúñ]{3,}\s+[a-záéíóúñ]{2,}/i.test(crudo)) continue;   // debe parecer una frase
    if (/^[\w./-]+$/.test(crudo) || /[{};=]|=>|\bimport\b|\.png|\.glb|rgba?\(/.test(crudo)) continue;
    const t = plano(crudo);
    if (t.length >= 6) frases.set(voz + '|' + t, { t, voz });
  }
}
// frases de don Carlos con cada marca (llevan variables): voz de hombre
for (const crudo of todasLasLineasAdmin()) { const t = plano(crudo); const v = cfg.vozHombre ?? cfg.voz; frases.set(v + '|' + t, { t, voz: v }); }
console.log(`${frases.size} frases encontradas en ${archivos.length} archivos`);

// 2) Generar las que faltan (6 a la vez)
const pendientes = [...frases.values()].filter((f) => !existsSync(join(destino, clave(f.t, cfg, f.voz) + '.mp3')));
console.log(`${pendientes.length} por generar con la voz ${cfg.voz} (${cfg.velocidad})`);
let hechas = 0, fallas = 0;
const trabajador = async () => {
  while (pendientes.length) {
    const f = pendientes.shift();
    const ok = await tts(f.voz, cfg.velocidad, f.t, join(destino, clave(f.t, cfg, f.voz) + '.mp3'));
    ok ? hechas++ : fallas++;
    if ((hechas + fallas) % 20 === 0) console.log(`  ${hechas + fallas} listas…`);
  }
};
await Promise.all(Array.from({ length: 6 }, trabajador));
console.log(`Listo: ${hechas} generadas, ${fallas} con error.`);
