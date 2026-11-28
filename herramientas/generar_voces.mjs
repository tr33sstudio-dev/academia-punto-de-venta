// Genera por adelantado los audios de voz de todas las frases de la experiencia.
// Uso:  npm run voces              (genera solo los que faltan, con la voz de herramientas/voz.json)
//       npm run estudio-voces      (app local para escuchar, elegir la voz de Gemini y generar)
// Proveedor: "gemini" (Google AI Studio, necesita la clave) o "edge" (voz neural de Microsoft).
import { existsSync, mkdirSync, statSync, unlinkSync } from 'node:fs';
import { recolectarFrases, generarAudio, leerConfig, archivoDe, DIR_VOZ } from './frases.mjs';

const cfg = leerConfig();
mkdirSync(DIR_VOZ, { recursive: true });
const frases = recolectarFrases();
console.log(`${frases.length} frases encontradas`);
const pendientes = frases.filter((f) => !existsSync(archivoDe(f.t, cfg, f.hombre)));
const gem = cfg.proveedor === 'gemini';
console.log(`${pendientes.length} por generar con ${gem ? `Gemini (${cfg.gemini.voz} / ${cfg.gemini.vozHombre})` : `edge-tts (${cfg.voz})`}`);
let hechas = 0, fallas = 0, ultimoError = '';
const trabajador = async () => {
  while (pendientes.length) {
    const f = pendientes.shift();
    const archivo = archivoDe(f.t, cfg, f.hombre);
    try { (await generarAudio(f.t, f.hombre, cfg, archivo)) ? hechas++ : fallas++; } catch (e) { fallas++; ultimoError = e.message; if (/clave|401|403|diario/.test(e.message)) { console.error(e.message); pendientes.length = 0; } }
    if (existsSync(archivo) && statSync(archivo).size < 1500) { unlinkSync(archivo); }
    if ((hechas + fallas) % 20 === 0) console.log(`  ${hechas + fallas} listas…`);
  }
};
await Promise.all(Array.from({ length: gem ? 3 : 6 }, trabajador));
console.log(`Listo: ${hechas} generadas, ${fallas} con error.${ultimoError ? ' Último error: ' + ultimoError : ''}`);
