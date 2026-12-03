// Genera public/modelos/colision.json: grilla de 10 cm de la tienda (vista desde arriba) que marca dónde hay
// muebles, cajas, congeladores, columnas o paredes, para que el modo explorar no deje atravesarlos.
// Los estands (STAND_*) no entran: chocan con su caja, que se mueve en la actividad de distribución.
// Uso: con el servidor de desarrollo corriendo (npm run dev) y Chrome instalado:
//   node herramientas/mapa_colision.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';

const URL_ = process.argv[2] || 'http://localhost:5173/?paso=1&calidad=alta';
const SALIDA = path.resolve(import.meta.dirname, '../public/modelos/colision.json');
const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'colision-'));
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--remote-debugging-port=9566', `--user-data-dir=${perfil}`, '--headless=new', '--use-angle=d3d11', '--enable-gpu', '--mute-audio', '--window-size=800,600', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws; for (let i = 0; i < 50; i++) { try { const l = await (await fetch('http://127.0.0.1:9566/json')).json(); const p = l.find((t) => t.type === 'page'); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch {} await sleep(300); }
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pend = new Map(); ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } });
const cmd = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (js) => { const r = await cmd('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 600)); return r.result?.value; };
await cmd('Page.navigate', { url: URL_ });
for (let i = 0; i < 120 && !(await ev('!!(window.__mundo && window.__mundo.estands && Object.keys(window.__mundo.estands).length)')); i++) await sleep(500);
await sleep(3000);
const res = await ev(`(async () => {
  const m = window.__mundo, s = m.scene;
  const V = m.ojo.constructor;
  // un rayo de Babylon (se reutiliza: solo cambian origen, dirección y largo)
  const r = s.createPickingRay(0, 0, null, m.cam);
  const X0 = -32.4, X1 = -4.4, Y0 = 44.8, Y1 = 61.2, C = 0.1;
  const ancho = Math.round((X1 - X0) / C), alto = Math.round((Y1 - Y0) / C);
  const excluir = /^(ESTR_(Piso|Techo|Cubierta|Cielo_Raso|Lampara|Viga|Acera)|STAND_|NPC_|NP_|boca|piso)/;
  const mallas = s.meshes.filter((x) => x.isEnabled() && x.isVisible && x.getTotalVertices() > 0 && !excluir.test(x.name) && !/NPC_/.test(x.parent?.name ?? '') );
  const ok = new Set(mallas);
  const bits = new Uint8Array(Math.ceil(ancho * alto / 8));
  let llenas = 0;
  for (let j = 0; j < alto; j++) {
    for (let i = 0; i < ancho; i++) {
      const x = X0 + (i + 0.5) * C, y = Y0 + (j + 0.5) * C;
      // rayo vertical desde 1,85 m hasta 0,12 m: muebles, mostradores, congeladores, columnas y paredes
      r.origin.set(x, 1.85, -y); r.direction.set(0, -1, 0); r.length = 1.73;
      const h = s.pickWithRay(r, (mm) => ok.has(mm), true);
      if (h && h.hit) { const k = j * ancho + i; bits[k >> 3] |= 1 << (k & 7); llenas++; }
    }
    if (j % 4 === 0) await new Promise((z) => setTimeout(z, 0));
  }
  let bin = ''; for (const b of bits) bin += String.fromCharCode(b);
  return JSON.stringify({ x0: X0, y0: Y0, celda: C, ancho, alto, datos: btoa(bin), llenas, mallas: mallas.length });
})()`);
fs.writeFileSync(SALIDA, res);
const o = JSON.parse(res); console.log('colision.json', o.ancho, 'x', o.alto, 'celdas ocupadas', o.llenas, 'mallas', o.mallas, (fs.statSync(SALIDA).size / 1024).toFixed(1), 'KB');
ws.close(); chrome.kill(); try { fs.rmSync(perfil, { recursive: true, force: true }); } catch {}
