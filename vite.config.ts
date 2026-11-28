import { defineConfig, type Plugin } from 'vite';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Voz neural: en desarrollo, si falta el audio de una frase, se genera con edge-tts
 * (voz y velocidad en herramientas/voz.json) y se guarda en public/voz/<clave>.mp3.
 * Para dejar todas las frases listas de una vez: npm run voces
 */
const leerVoz = () => JSON.parse(readFileSync(resolve(import.meta.dirname, 'herramientas/voz.json'), 'utf8')) as { voz: string; vozHombre?: string; velocidad: string };
function vozNeural(): Plugin {
  const dir = resolve(import.meta.dirname, 'public/voz');
  const enCurso = new Map<string, Promise<boolean>>();
  const generar = (clave: string, texto: string, hombre: boolean) => {
    if (!enCurso.has(clave)) {
      enCurso.set(clave, new Promise<boolean>((ok) => {
        mkdirSync(dir, { recursive: true });
        const cfg = leerVoz();
        const voz = hombre ? (cfg.vozHombre ?? cfg.voz) : cfg.voz;
        const p = spawn('python', ['-m', 'edge_tts', '--voice', voz, `--rate=${cfg.velocidad}`, '--text', texto, '--write-media', resolve(dir, clave + '.mp3')], { windowsHide: true });
        p.on('close', (code) => ok(code === 0));
        p.on('error', () => ok(false));
      }));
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
