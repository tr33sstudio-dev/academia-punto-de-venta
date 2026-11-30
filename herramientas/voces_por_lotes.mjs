// Voces con Gemini usando pocas peticiones (para la cuenta gratuita: ~10 peticiones al día).
// En vez de una petición por frase, se piden LOTES de muchas frases seguidas (separadas por pausas)
// y luego herramientas/cortar_lotes.py corta cada lote en una frase por archivo, ubicándolas con Whisper.
//
// Uso:  npm run voces-lotes                 (genera los lotes que permita el día y los corta)
//       npm run voces-lotes -- --max 4000   (caracteres por lote; por defecto 3800)
// Si se acaba el cupo del día, se detiene; al día siguiente se vuelve a correr y sigue con lo que falte.
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { join, basename } from 'node:path';
import { spawnSync } from 'node:child_process';
import { recolectarFrases, leerConfig, archivoDe, RAIZ } from './frases.mjs';
import { ttsGeminiWav } from './gemini_tts.mjs';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const MAX = Number(arg('--max', 3800));
const LOTES = Number(arg('--lotes', 99));
// --modelo: graba con otro modelo de Gemini (por ejemplo gemini-3.8-flash-lite-tts, que tiene su propio cupo gratuito)
// pero guarda el audio con la clave del modelo configurado, para que la app lo use ya.
// Esas frases quedan anotadas en herramientas/frases_otro_modelo.json para regrabarlas después si se quiere.
const MODELO = arg('--modelo', '');
// marcas que el modelo tiende a decir con acento en inglés
const PRONUNCIACION = ' Pronuncie las marcas como se dicen en Colombia, sin acento en inglés: «Big Cola» se dice «big cola».';
const cfg = leerConfig();
if (cfg.proveedor !== 'gemini') { console.error('herramientas/voz.json no usa Gemini (proveedor).'); process.exit(1); }
const g = cfg.gemini;
const carpeta = join(RAIZ, 'herramientas/.lotes');
mkdirSync(carpeta, { recursive: true });

const anotarOtroModelo = (lista) => {
  const ruta = join(RAIZ, 'herramientas/frases_otro_modelo.json');
  const previas = existsSync(ruta) ? JSON.parse(readFileSync(ruta, 'utf8')) : [];
  writeFileSync(ruta, JSON.stringify([...previas, ...lista.map((f) => ({ ...f, archivo: f.archivo.replace(RAIZ, '').replace(/\\/g, '/') }))], null, 1) + '\n');
};

// herramientas/frases_rehacer.json: audios mal cortados o mal pronunciados que se regraban.
// Se mueven a herramientas/.lotes/respaldo (quedan pendientes) y la lista se borra.
const REHACER = join(RAIZ, 'herramientas/frases_rehacer.json');
if (existsSync(REHACER)) {
  mkdirSync(join(carpeta, 'respaldo'), { recursive: true });
  for (const f of JSON.parse(readFileSync(REHACER, 'utf8'))) { const a = join(RAIZ, f.archivo); if (existsSync(a)) renameSync(a, join(carpeta, 'respaldo', basename(a))); }
  unlinkSync(REHACER);
}
const pendientes = recolectarFrases().filter((f) => !existsSync(archivoDe(f.t, cfg, f.hombre)));
console.log(`${pendientes.length} frases sin audio de Gemini (${MODELO || g.modelo}: ${g.voz} / ${g.vozHombre})`);

// lotes por voz, de hasta MAX caracteres. Las frases muy cortas (títulos, nombres) van en lotes aparte:
// Whisper casi no las ubica entre frases largas, pero en un lote de solo frases cortas cada pausa separa una frase.
const corta = (f) => f.t.split(/\s+/).length <= 4;
const lotes = [];
for (const [hombre, cortas] of [[true, false], [true, true], [false, false], [false, true]]) {
  let actual = [], largo = 0;
  for (const f of pendientes.filter((x) => x.hombre === hombre && corta(x) === cortas)) {
    if (actual.length && largo + f.t.length > MAX) { lotes.push({ hombre, frases: actual }); actual = []; largo = 0; }
    actual.push(f); largo += f.t.length + 2;
  }
  if (actual.length) lotes.push({ hombre, frases: actual });
}
console.log(`${lotes.length} lotes por pedir (máximo ${LOTES} ahora)`);

let pedidos = 0;
for (const [n, lote] of lotes.entries()) {
  if (pedidos >= LOTES) break;
  const texto = lote.frases.map((f) => f.t).join('\n<long pause>\n');
  // la nota de pronunciación solo va en la petición (no en voz.json: cambiaría la clave de todos los audios)
  const opc = { modelo: MODELO || g.modelo, voz: lote.hombre ? g.vozHombre : g.voz, estilo: (lote.hombre ? g.estiloHombre : g.estilo) + PRONUNCIACION };
  try {
    const wav = await ttsGeminiWav(texto, opc);
    const base = join(carpeta, `${Date.now()}_${n}`);
    writeFileSync(base + '.json', JSON.stringify(lote.frases.map((f) => ({ t: f.t, archivo: archivoDe(f.t, cfg, f.hombre) })), null, 1));
    writeFileSync(base + '.wav', wav);
    if (MODELO && MODELO !== g.modelo) anotarOtroModelo(lote.frases.map((f) => ({ t: f.t, hombre: f.hombre, archivo: archivoDe(f.t, cfg, f.hombre), modelo: MODELO })));
    pedidos++;
    console.log(`  lote ${n + 1}/${lotes.length}: ${lote.frases.length} frases, ${Math.round((wav.length - 44) / 48000)} s de audio`);
  } catch (e) {
    console.error('  ' + e.message);
    if (/diario|clave|401|403/.test(e.message)) break;
  }
}

console.log('Cortando los lotes en frases (Whisper)…');
const r = spawnSync('python', [join(RAIZ, 'herramientas/cortar_lotes.py'), carpeta], { stdio: 'inherit' });
const faltan = recolectarFrases().filter((f) => !existsSync(archivoDe(f.t, cfg, f.hombre))).length;
console.log(r.status === 0 ? `Listo. Faltan ${faltan} frases (se completan en la próxima corrida).` : 'Error al cortar los lotes.');
