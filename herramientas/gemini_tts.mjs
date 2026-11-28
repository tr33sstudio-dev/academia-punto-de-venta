// Voz con Gemini (Google AI Studio): genera el audio de una frase y lo guarda como MP3.
// La clave de la API se lee de la variable de entorno GEMINI_API_KEY o del archivo herramientas/.gemini-key
// (ese archivo está en .gitignore: nunca se sube al repositorio ni a la página publicada).
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Mp3Encoder } from '@breezystack/lamejs';

const API = 'https://generativelanguage.googleapis.com/v1beta';
const ARCHIVO_CLAVE = join(import.meta.dirname, '.gemini-key');

export function claveApi() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  if (existsSync(ARCHIVO_CLAVE)) return readFileSync(ARCHIVO_CLAVE, 'utf8').trim();
  return '';
}
export function guardarClaveApi(k) { writeFileSync(ARCHIVO_CLAVE, String(k).trim() + '\n', 'utf8'); }

/** Voces prediseñadas de Gemini con su carácter (documentación de AI Studio). */
export const VOCES_GEMINI = {
  Zephyr: 'Brillante', Puck: 'Animada', Charon: 'Informativa', Kore: 'Firme', Fenrir: 'Entusiasta', Leda: 'Juvenil',
  Orus: 'Firme', Aoede: 'Ligera', Callirrhoe: 'Tranquila', Autonoe: 'Brillante', Enceladus: 'Susurrante', Iapetus: 'Clara',
  Umbriel: 'Tranquila', Algieba: 'Suave', Despina: 'Suave', Erinome: 'Clara', Algenib: 'Grave', Rasalgethi: 'Informativa',
  Laomedeia: 'Animada', Achernar: 'Suave', Alnilam: 'Firme', Schedar: 'Pareja', Gacrux: 'Madura', Pulcherrima: 'Directa',
  Achird: 'Amigable', Zubenelgenubi: 'Casual', Vindemiatrix: 'Amable', Sadachbia: 'Vivaz', Sadaltager: 'Conocedora', Sulafat: 'Cálida',
};

/** Voces de la biblioteca extendida (si la cuenta la tiene), por ejemplo filtradas por acento. */
export async function listarVoces(filtro = '') {
  const k = claveApi();
  if (!k) throw new Error('Falta la clave de Gemini');
  const r = await fetch(`${API}/voices${filtro ? `?filter=${encodeURIComponent(filtro)}` : ''}`, { headers: { 'x-goog-api-key': k } });
  if (!r.ok) throw new Error(`Gemini ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.json();
}

/** Busca recursivamente el primer bloque de audio en base64 de la respuesta. */
function buscarAudio(o) {
  if (!o || typeof o !== 'object') return null;
  if (o.output_audio?.data) return o.output_audio.data;
  if ((o.type === 'audio' || /audio/.test(o.mime_type ?? o.mimeType ?? '')) && typeof o.data === 'string') return o.data;
  if (o.inlineData?.data) return o.inlineData.data;
  for (const v of Object.values(o)) { const a = buscarAudio(v); if (a) return a; }
  return null;
}

/** WAV (o PCM 16 bits) → MP3 mono 64 kbps. */
export function wavAMp3(buf) {
  let pcm = buf, rate = 24000, canales = 1;
  if (buf.slice(0, 4).toString('ascii') === 'RIFF') {
    let i = 12;
    while (i < buf.length - 8) {
      const id = buf.slice(i, i + 4).toString('ascii'), tam = buf.readUInt32LE(i + 4);
      if (id === 'fmt ') { canales = buf.readUInt16LE(i + 10); rate = buf.readUInt32LE(i + 12); }
      if (id === 'data') { pcm = buf.slice(i + 8, i + 8 + tam); break; }
      i += 8 + tam + (tam % 2);
    }
  }
  const muestras = new Int16Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.length / 2));
  const mono = canales === 1 ? muestras : muestras.filter((_, j) => j % canales === 0);
  const enc = new Mp3Encoder(1, rate, 64);
  const partes = [];
  for (let j = 0; j < mono.length; j += 1152) { const p = enc.encodeBuffer(mono.subarray(j, j + 1152)); if (p.length) partes.push(Buffer.from(p)); }
  const f = enc.flush(); if (f.length) partes.push(Buffer.from(f));
  return Buffer.concat(partes);
}

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Genera la frase con Gemini y devuelve el MP3.
 * opc: { modelo, voz, estilo }. Reintenta si la API pide esperar (límite de uso).
 */
export async function ttsGemini(texto, opc) { return wavAMp3(await ttsGeminiWav(texto, opc)); }

/** Igual que ttsGemini, pero devuelve el WAV tal cual (para cortarlo después en frases). */
export async function ttsGeminiWav(texto, opc) {
  const k = claveApi();
  if (!k) throw new Error('Falta la clave de Gemini (GEMINI_API_KEY o herramientas/.gemini-key)');
  const cuerpo = {
    model: opc.modelo,
    input: [{ type: 'user_input', content: [{ type: 'text', text: texto, ...(opc.estilo ? { annotations: [{ type: 'speech_metadata', style: opc.estilo }] } : {}) }] }],
    response_format: { type: 'audio' },
    generation_config: { speech_config: [{ voice: opc.voz }] },
  };
  for (let intento = 0; ; intento++) {
    const r = await fetch(`${API}/interactions`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': k }, body: JSON.stringify(cuerpo) });
    if (r.status === 429 || r.status >= 500) {
      const cuerpoError = await r.text();
      // límite diario (cuenta gratuita): no tiene sentido reintentar hasta mañana
      if (/per day|por día|RPD/i.test(cuerpoError)) throw new Error(`Límite diario de Gemini alcanzado: ${(JSON.parse(cuerpoError).error?.message ?? cuerpoError).slice(0, 220)}`);
      if (intento >= 6) throw new Error(`Gemini ${r.status} (límite de uso): intente más tarde`);
      await pausa(Math.min(60000, 4000 * 2 ** intento));
      continue;
    }
    if (!r.ok) throw new Error(`Gemini ${r.status}: ${(await r.text()).slice(0, 400)}`);
    const audio = buscarAudio(await r.json());
    if (!audio) throw new Error('Gemini no devolvió audio');
    return Buffer.from(audio, 'base64');
  }
}
