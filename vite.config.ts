import { defineConfig, type Plugin } from 'vite';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Voz: en desarrollo, si falta el audio de una frase, se genera con la voz de herramientas/voz.json
 * (Gemini o edge-tts) y se guarda en public/voz/<clave>.mp3.
 * Para dejar todas las frases listas de una vez: npm run voces
 */
function vozNeural(): Plugin {
  const dir = resolve(import.meta.dirname, 'public/voz');
  const enCurso = new Map<string, Promise<boolean>>();
  const generar = (clave: string, texto: string, hombre: boolean) => {
    if (!enCurso.has(clave)) {
      enCurso.set(clave, (async () => {
        mkdirSync(dir, { recursive: true });
        // edge-tts o Gemini, según herramientas/voz.json (mismo código que npm run voces)
        const { generarAudio, leerConfig } = await import('./herramientas/frases.mjs');
        try { return await generarAudio(texto, hombre, leerConfig(), resolve(dir, clave + '.mp3')); } catch (e) { console.warn('[voz]', (e as Error).message); return false; }
      })());
    }
    return enCurso.get(clave)!;
  };
  return {
    name: 'voz-neural',
    configureServer(server) {
      server.middlewares.use('/__voz', (req, res) => {
        let cuerpo = '';
        req.on('data', (c) => (cuerpo += c));
        req.on('end', async () => {
          try {
            const { clave, texto, hombre } = JSON.parse(cuerpo) as { clave: string; texto: string; hombre?: boolean };
            if (!/^[a-z0-9]{6,16}$/.test(clave) || typeof texto !== 'string' || texto.length > 1200) { res.statusCode = 400; return res.end(); }
            const ok = existsSync(resolve(dir, clave + '.mp3')) || (await generar(clave, texto, !!hombre));
            res.statusCode = ok ? 200 : 500; res.end();
          } catch { res.statusCode = 400; res.end(); }
        });
      });
    },
  };
}

export default defineConfig({
  base: './',
  server: { host: true, port: 5173 },
  build: { chunkSizeWarningLimit: 9000, target: 'es2020' },
  plugins: [vozNeural()],
});
