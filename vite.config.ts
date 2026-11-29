import { defineConfig, type Plugin } from 'vite';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Voz: en desarrollo, si una frase que se lee en voz alta no tiene audio grabado, se anota en
 * herramientas/frases_extra.json (no se genera una por una: la cuenta gratuita de Gemini da pocas peticiones).
 * Luego `npm run voces-lotes` las graba todas juntas con la voz elegida.
 */
function vozNeural(): Plugin {
  const extra = resolve(import.meta.dirname, 'herramientas/frases_extra.json');
  const anotar = (texto: string, hombre: boolean) => {
    const lista: { t: string; hombre: boolean }[] = existsSync(extra) ? JSON.parse(readFileSync(extra, 'utf8')) : [];
    if (lista.some((f) => f.t === texto && f.hombre === hombre)) return;
    lista.push({ t: texto, hombre });
    writeFileSync(extra, JSON.stringify(lista, null, 1) + '\n', 'utf8');
    console.warn('[voz] frase sin audio anotada:', texto.slice(0, 80));
  };
  return {
    name: 'voz-neural',
    configureServer(server) {
      server.middlewares.use('/__voz', (req, res) => {
        let cuerpo = '';
        req.on('data', (c) => (cuerpo += c));
        req.on('end', () => {
          try {
            const { texto, hombre } = JSON.parse(cuerpo) as { clave: string; texto: string; hombre?: boolean };
            if (typeof texto !== 'string' || texto.length > 1200) { res.statusCode = 400; return res.end(); }
            anotar(texto, !!hombre);
            res.statusCode = 404; res.end();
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
