// Genera public/modelos/tienda_movil.glb a partir de tienda.glb: la versión que cargan celulares y tabletas.
//   - texturas a 512 px como máximo, en WebP (la original pide ~500 MB de memoria de video)
//   - geometría simplificada sin cambiar la silueta (error máximo 0,08 %)
//   - comprimida con Draco, igual que la original. Los nombres de objetos no cambian (las actividades los usan).
// Uso: node herramientas/tienda_movil.mjs   (usa npx @gltf-transform/cli@4, se descarga la primera vez)
import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const M = resolve(import.meta.dirname, '../public/modelos');
const tmp = mkdtempSync(join(tmpdir(), 'tienda-movil-'));
const g = (args) => execSync(`npx -y @gltf-transform/cli@4 ${args}`, { stdio: 'inherit' });
try {
  g(`resize "${join(M, 'tienda.glb')}" "${join(tmp, '1.glb')}" --width 512 --height 512`);
  g(`webp "${join(tmp, '1.glb')}" "${join(tmp, '2.glb')}" --quality 72`);
  g(`simplify "${join(tmp, '2.glb')}" "${join(tmp, '3.glb')}" --ratio 0.5 --error 0.0008`);
  g(`draco "${join(tmp, '3.glb')}" "${join(M, 'tienda_movil.glb')}"`);
  console.log('tienda_movil.glb:', (statSync(join(M, 'tienda_movil.glb')).size / 1e6).toFixed(1), 'MB');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
