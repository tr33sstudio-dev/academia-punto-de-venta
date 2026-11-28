// Estudio de voces: app local para elegir y generar las voces con Gemini (Google AI Studio).
// Uso: npm run estudio-voces   → abre http://localhost:5180
// - Escuche muestras con cualquier voz y estilo antes de decidir.
// - Guarde la voz de la narradora y la de don Carlos, y genere todos los audios que falten.
// La clave de la API se guarda solo en herramientas/.gemini-key (en .gitignore) y nunca sale de este computador,
// salvo hacia la API de Google.
import { createServer } from 'node:http';
import { existsSync, mkdirSync, statSync, unlinkSync } from 'node:fs';
import { exec } from 'node:child_process';
import { recolectarFrases, generarAudio, leerConfig, guardarConfig, archivoDe, DIR_VOZ } from './frases.mjs';
import { claveApi, guardarClaveApi, ttsGemini, listarVoces, VOCES_GEMINI } from './gemini_tts.mjs';

const PUERTO = 5180;
let trabajo = { activo: false, total: 0, hechas: 0, fallas: 0, error: '', cancelar: false };

const json = (res, o, code = 200) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(o)); };
const leerCuerpo = (req) => new Promise((ok) => { let s = ''; req.on('data', (c) => (s += c)); req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch { ok({}); } }); });

async function generarTodo(cfg) {
  mkdirSync(DIR_VOZ, { recursive: true });
  const pendientes = recolectarFrases().filter((f) => !existsSync(archivoDe(f.t, cfg, f.hombre)));
  trabajo = { activo: true, total: pendientes.length, hechas: 0, fallas: 0, error: '', cancelar: false };
  const trabajador = async () => {
    while (pendientes.length && !trabajo.cancelar) {
      const f = pendientes.shift();
      const archivo = archivoDe(f.t, cfg, f.hombre);
      try { await generarAudio(f.t, f.hombre, cfg, archivo); trabajo.hechas++; }
      catch (e) { trabajo.fallas++; trabajo.error = e.message; if (/clave|401|403/.test(e.message)) trabajo.cancelar = true; }
      if (existsSync(archivo) && statSync(archivo).size < 1500) unlinkSync(archivo);
    }
  };
  await Promise.all(Array.from({ length: 3 }, trabajador));
  trabajo.activo = false;
}

const servidor = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(PAGINA); }
    if (url.pathname === '/api/estado') {
      const cfg = leerConfig();
      const frases = recolectarFrases();
      const faltan = frases.filter((f) => !existsSync(archivoDe(f.t, { ...cfg, proveedor: 'gemini' }, f.hombre))).length;
      return json(res, { tieneClave: !!claveApi(), cfg, voces: VOCES_GEMINI, frases: frases.length, faltanGemini: faltan, trabajo, muestras: frases.slice(0, 400).map((f) => ({ t: f.t, hombre: f.hombre })) });
    }
    if (url.pathname === '/api/clave' && req.method === 'POST') { const { clave } = await leerCuerpo(req); if (!clave || clave.length < 20) return json(res, { error: 'Clave inválida' }, 400); guardarClaveApi(clave); return json(res, { ok: true }); }
    if (url.pathname === '/api/muestra' && req.method === 'POST') {
      const o = await leerCuerpo(req);
      const mp3 = await ttsGemini(String(o.texto).slice(0, 600), { modelo: o.modelo, voz: o.voz, estilo: o.estilo });
      res.writeHead(200, { 'content-type': 'audio/mpeg' }); return res.end(mp3);
    }
    if (url.pathname === '/api/voces') { return json(res, await listarVoces(url.searchParams.get('filtro') ?? '')); }
    if (url.pathname === '/api/guardar' && req.method === 'POST') {
      const o = await leerCuerpo(req);
      const cfg = leerConfig();
      cfg.gemini = { modelo: o.modelo, voz: o.voz, estilo: o.estilo, vozHombre: o.vozHombre, estiloHombre: o.estiloHombre };
      cfg.proveedor = o.proveedor === 'edge' ? 'edge' : 'gemini';
      guardarConfig(cfg);
      return json(res, { ok: true, cfg });
    }
    if (url.pathname === '/api/generar' && req.method === 'POST') { if (!trabajo.activo) generarTodo(leerConfig()); return json(res, { ok: true }); }
    if (url.pathname === '/api/cancelar' && req.method === 'POST') { trabajo.cancelar = true; return json(res, { ok: true }); }
    res.writeHead(404); res.end();
  } catch (e) { json(res, { error: e.message }, 500); }
});
servidor.listen(PUERTO, '127.0.0.1', () => {
  const u = `http://localhost:${PUERTO}`;
  console.log(`Estudio de voces listo en ${u}  (Ctrl+C para cerrar)`);
  if (!process.argv.includes('--sin-abrir')) exec(process.platform === 'win32' ? `start "" ${u}` : `open ${u}`);
});

const PAGINA = /* html */ `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Estudio de voces</title>
<style>
:root{--f:#0E0F11;--p:#17181B;--l:#2A2B30;--t:#F2F2F2;--s:#A6A7AD;--m:#FFE000;--ok:#3DDC97;--e:#FF6B5E;color-scheme:dark}
*{box-sizing:border-box}body{margin:0;background:var(--f);color:var(--t);font:15px/1.5 "Segoe UI",system-ui,sans-serif}
main{max-width:1100px;margin:0 auto;padding:24px 16px 60px}h1{margin:0 0 4px;font-size:1.6rem}p.s{color:var(--s);margin:0 0 20px}
.tarj{background:var(--p);border:1px solid var(--l);border-radius:16px;padding:18px;margin-bottom:16px}
.tarj h2{margin:0 0 12px;font-size:1.05rem}.fila{display:flex;gap:12px;flex-wrap:wrap;align-items:center}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:16px}@media(max-width:800px){.cols{grid-template-columns:1fr}}
label{display:block;font-size:.8rem;color:var(--s);margin:10px 0 4px;font-weight:600}
input,select,textarea{width:100%;background:#0B0C0E;color:var(--t);border:1px solid var(--l);border-radius:10px;padding:9px 11px;font:inherit}
textarea{min-height:84px;resize:vertical}
button{background:var(--m);color:#1A1600;border:0;border-radius:10px;padding:10px 16px;font-weight:700;cursor:pointer;font:inherit;font-weight:700}
button.sec{background:#26272C;color:var(--t)}button:disabled{opacity:.5;cursor:default}
.estado{font-weight:700}.ok{color:var(--ok)}.mal{color:var(--e)}
.barra{height:10px;background:#26272C;border-radius:6px;overflow:hidden;margin-top:10px}.barra span{display:block;height:100%;background:var(--m);width:0;transition:width .4s}
.lista{max-height:300px;overflow:auto;border:1px solid var(--l);border-radius:10px}
.lista div{display:flex;gap:10px;align-items:center;padding:8px 10px;border-bottom:1px solid var(--l);font-size:.9rem}
.lista div span{flex:1}.lista small{color:var(--s);white-space:nowrap}.lista button{padding:5px 10px;font-size:.8rem}
.chip{display:inline-block;background:#26272C;border-radius:999px;padding:2px 9px;font-size:.75rem;color:var(--s)}
</style></head><body><main>
<h1>Estudio de voces · Gemini</h1>
<p class="s">Escuche voces de Google AI Studio, elija la de la narradora y la de don Carlos, y genere todos los audios de la experiencia.</p>

<section class="tarj"><h2>1. Clave de Google AI Studio</h2>
<div id="claveEstado" class="estado"></div>
<div id="claveForm"><p class="s" style="margin:8px 0">Cree una clave en <b>aistudio.google.com → Get API key</b> y péguela aquí. Se guarda solo en este computador (<code>herramientas/.gemini-key</code>, fuera de git).</p>
<div class="fila"><input id="clave" type="password" placeholder="Pegue aquí su clave de la API" style="flex:1;min-width:240px"><button id="btnClave">Guardar clave</button></div></div>
</section>

<section class="tarj"><h2>2. Elija las voces</h2>
<label>Modelo</label><input id="modelo">
<div class="cols">
<div><label>Narradora · voz</label><select id="voz"></select><label>Narradora · estilo (cómo debe hablar)</label><textarea id="estilo"></textarea>
<div class="fila" style="margin-top:8px"><button class="sec" data-probar="m">▶ Escuchar narradora</button></div></div>
<div><label>Don Carlos (administrador) · voz</label><select id="vozHombre"></select><label>Don Carlos · estilo</label><textarea id="estiloHombre"></textarea>
<div class="fila" style="margin-top:8px"><button class="sec" data-probar="h">▶ Escuchar a don Carlos</button></div></div>
</div>
<label>Frase de prueba</label><input id="prueba" value="Bienvenida a la Academia del Punto de Venta. Toque el entrepaño caliente: el que queda a la altura de los ojos. El precio final es de cinco mil doscientos pesos.">
<div class="fila" style="margin-top:10px"><button class="sec" id="btnBiblio">Buscar voces por acento (biblioteca)</button><input id="filtro" placeholder="Ej.: es-CO, es-MX, español latino" style="flex:1;min-width:200px"></div>
<div id="biblio" class="s"></div>
<audio id="audio" controls style="width:100%;margin-top:12px"></audio>
<div id="msg" class="estado"></div>
</section>

<section class="tarj"><h2>3. Guardar y generar</h2>
<div class="fila"><button id="btnGuardar">Guardar y usar Gemini</button><button class="sec" id="btnGenerar">Generar los audios que faltan</button><button class="sec" id="btnCancelar">Detener</button><button class="sec" id="btnEdge">Volver a la voz anterior (edge-tts)</button></div>
<p class="s" id="resumen" style="margin:10px 0 0"></p><div class="barra"><span id="prog"></span></div>
<p class="s" style="margin-top:10px">Al terminar, recargue la experiencia. Para publicar los audios nuevos, súbalos al repositorio (carpeta <code>public/voz</code>).</p>
</section>

<section class="tarj"><h2>Frases de la experiencia</h2>
<input id="buscar" placeholder="Buscar frase…"><div class="lista" id="lista" style="margin-top:8px"></div>
</section>
</main><script>
const $=(s)=>document.querySelector(s);let E;
const opcion=(sel,v)=>{sel.innerHTML=Object.entries(E.voces).map(([n,d])=>'<option value="'+n+'">'+n+' · '+d+'</option>').join('');sel.value=v};
async function cargar(){E=await (await fetch('/api/estado')).json();const g=E.cfg.gemini||{};
 $('#claveEstado').innerHTML=E.tieneClave?'<span class="ok">✓ Clave guardada</span>':'<span class="mal">Falta la clave</span>';$('#claveForm').style.display=E.tieneClave?'none':'';
 if(!$('#modelo').value){$('#modelo').value=g.modelo||'gemini-3.8-flash-tts';opcion($('#voz'),g.voz||'Kore');opcion($('#vozHombre'),g.vozHombre||'Charon');$('#estilo').value=g.estilo||'';$('#estiloHombre').value=g.estiloHombre||'';}
 pintarTrabajo();pintarLista();}
function pintarTrabajo(){const t=E.trabajo;const prov=E.cfg.proveedor==='gemini'?'Gemini':'edge-tts (anterior)';
 $('#resumen').textContent='Voz en uso: '+prov+' · '+E.frases+' frases · faltan '+E.faltanGemini+' con Gemini'+(t.activo?' · generando '+t.hechas+' de '+t.total:'')+(t.fallas?' · '+t.fallas+' con error ('+t.error+')':'');
 $('#prog').style.width=(t.total?Math.round(100*(t.hechas+t.fallas)/t.total):0)+'%';}
function pintarLista(){const q=$('#buscar').value.toLowerCase();$('#lista').innerHTML='';E.muestras.filter(f=>!q||f.t.toLowerCase().includes(q)).slice(0,120).forEach(f=>{const d=document.createElement('div');d.innerHTML='<span></span><small>'+(f.hombre?'don Carlos':'narradora')+'</small><button class="sec">▶</button>';d.querySelector('span').textContent=f.t;d.querySelector('button').onclick=()=>probar(f.hombre?'h':'m',f.t);$('#lista').append(d);});}
async function probar(quien,texto){const h=quien==='h';$('#msg').textContent='Generando muestra…';$('#msg').className='estado';
 const r=await fetch('/api/muestra',{method:'POST',body:JSON.stringify({texto:texto||$('#prueba').value,modelo:$('#modelo').value,voz:h?$('#vozHombre').value:$('#voz').value,estilo:h?$('#estiloHombre').value:$('#estilo').value})});
 if(!r.ok){const e=await r.json().catch(()=>({error:r.status}));$('#msg').textContent='Error: '+e.error;$('#msg').className='estado mal';return}
 $('#audio').src=URL.createObjectURL(await r.blob());$('#audio').play();$('#msg').textContent='';}
const datos=(prov)=>({proveedor:prov,modelo:$('#modelo').value,voz:$('#voz').value,estilo:$('#estilo').value,vozHombre:$('#vozHombre').value,estiloHombre:$('#estiloHombre').value});
document.querySelectorAll('[data-probar]').forEach(b=>b.onclick=()=>probar(b.dataset.probar));
$('#btnClave').onclick=async()=>{const r=await fetch('/api/clave',{method:'POST',body:JSON.stringify({clave:$('#clave').value})});$('#clave').value='';if(!r.ok)alert('La clave no parece válida');cargar();};
$('#btnGuardar').onclick=async()=>{await fetch('/api/guardar',{method:'POST',body:JSON.stringify(datos('gemini'))});$('#msg').textContent='Guardado: la experiencia usará Gemini.';$('#msg').className='estado ok';cargar();};
$('#btnEdge').onclick=async()=>{await fetch('/api/guardar',{method:'POST',body:JSON.stringify(datos('edge'))});cargar();};
$('#btnGenerar').onclick=async()=>{await fetch('/api/generar',{method:'POST'});cargar();};
$('#btnCancelar').onclick=async()=>{await fetch('/api/cancelar',{method:'POST'});cargar();};
$('#buscar').oninput=pintarLista;
$('#btnBiblio').onclick=async()=>{$('#biblio').textContent='Buscando…';const r=await fetch('/api/voces?filtro='+encodeURIComponent($('#filtro').value));const j=await r.json();
 if(!r.ok){$('#biblio').textContent='Error: '+j.error;return}const l=(j.voices||j.items||[]);
 if(!l.length){$('#biblio').textContent='Sin resultados.';return}
 l.forEach(v=>{const n=v.name||v.voice||v.id;if(n&&!E.voces[n])E.voces[n]=(v.description||v.accent||v.language||'biblioteca');});
 const a=$('#voz').value,b=$('#vozHombre').value;opcion($('#voz'),a);opcion($('#vozHombre'),b);$('#biblio').textContent=l.length+' voces añadidas a las listas.';};
cargar();setInterval(async()=>{if(E&&E.trabajo.activo){E=await (await fetch('/api/estado')).json();pintarTrabajo();}},2500);
</script></body></html>`;
