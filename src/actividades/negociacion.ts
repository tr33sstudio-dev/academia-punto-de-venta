import type { Actividad, Contexto } from './tipos';
import { espera, esperarToque } from './tipos';
import { VISTAS, NPC, type Mueble, type P3 } from '../datos/tienda';
import { CATALOGO, imagenProducto } from '../datos/catalogo';
import { Exhibidor, type Cara } from '../core/exhibidor';
import { b2w } from '../core/mundo';
import { el } from '../ui/ui';
import { voz } from '../ui/voz';
import { MARCAS, lineasAdmin, type Marca } from '../datos/dialogosAdmin.js';
import { Color3, DynamicTexture, MeshBuilder, Ray, StandardMaterial, Vector3, type Mesh, type AbstractMesh } from '@babylonjs/core';

// ---------------------------------------------------------------------------
// Datos: marcas que se pueden negociar y banco de situaciones (se eligen al azar)
// ---------------------------------------------------------------------------

interface Opcion { texto: string; puntos: number; criterio: string }
interface Ronda { dice: string; opciones: Opcion[] }
const r = <T,>(lista: T[]) => lista[Math.floor(Math.random() * lista.length)];
const mezclar = <T,>(lista: T[]) => [...lista].sort(() => Math.random() - 0.5);

/** Construye una conversación distinta cada vez: una situación al azar por etapa, con las opciones en otro orden. */
function conversacion(m: Marca): Ronda[] {
  const M = m.nombre, C = m.categoria, L = lineasAdmin(m);
  const apertura: Ronda[] = [
    { dice: L.apertura[0], opciones: [
      { texto: `Buenos días, don Carlos. Gracias por recibirme. Seré breve: le traigo una propuesta para vender más ${C}.`, puntos: 25, criterio: 'Cordial y directo: saluda, agradece y anuncia un beneficio para la tienda.' },
      { texto: `Necesito que me dé un espacio para ${M}. Es urgente.`, puntos: -10, criterio: 'Exigir sin saludar ni explicar genera rechazo.' },
      { texto: 'Hola. Vengo a ver si me puede ayudar con un espacio.', puntos: 5, criterio: 'Es amable, pero no dice qué gana la tienda.' } ] },
    { dice: L.apertura[1], opciones: [
      { texto: `Entiendo, don Carlos, no le quito mucho tiempo. Tengo una idea para que su categoría de ${C} venda más sin cargarle trabajo a su equipo.`, puntos: 25, criterio: 'Reconoce la situación del administrador y ofrece un beneficio sin más carga.' },
      { texto: 'Bueno, eso no es culpa mía. Vengo por lo mío.', puntos: -15, criterio: 'Responder con actitud defensiva cierra la conversación.' },
      { texto: 'Mejor vuelvo otro día, ¿le parece?', puntos: 0, criterio: 'Pierde la oportunidad: con una propuesta clara y breve podía avanzar.' } ] },
  ];
  const objecion: Ronda[] = [
    { dice: L.objecion[0], opciones: [
      { texto: 'Porque mi marca siempre ha sido la mejor del mercado.', puntos: 0, criterio: 'Es una opinión, no un dato. El administrador necesita cifras.' },
      { texto: `${M} tiene hoy el ${m.share}% del lineal de ${C} y sus ventas crecieron ${m.crecimiento} el último mes. Con un espacio adicional, toda la categoría vende más.`, puntos: 25, criterio: 'Argumenta con datos de participación (Share of Shelf) y ventas.' },
      { texto: 'Si no me lo da, voy a hablar con su jefe.', puntos: -20, criterio: 'Las amenazas rompen la relación con la tienda.' } ] },
    { dice: L.objecion[1], opciones: [
      { texto: 'Pues quite otra cosa y ponga la mía.', puntos: -15, criterio: 'Pedir que saquen a otros sin argumentos genera rechazo.' },
      { texto: `Le propongo un exhibidor pequeño junto a la punta, que no estorba el paso. ${M} rota rápido: ${m.share}% del lineal y creciendo ${m.crecimiento}.`, puntos: 25, criterio: 'Propone una solución concreta al problema de espacio y la respalda con datos.' },
      { texto: 'Bueno, si no hay espacio, no hay nada que hacer.', puntos: 0, criterio: 'Se rinde ante la primera objeción. Busque una alternativa.' } ] },
    { dice: L.objecion[2], opciones: [
      { texto: `En las tiendas donde tiene exhibición adicional, ${M} creció ${m.crecimiento}. Hoy tiene el ${m.share}% del lineal. Le propongo una prueba medible.`, puntos: 25, criterio: 'Responde a la objeción con datos y propone medir resultados.' },
      { texto: 'Se mueve poco porque ustedes no la exhiben bien.', puntos: -15, criterio: 'Culpar a la tienda genera rechazo.' },
      { texto: 'Es que es muy buena, de verdad.', puntos: 5, criterio: 'Sin datos, el argumento es débil.' } ] },
  ];
  const beneficio: Ronda[] = [
    { dice: L.beneficio[0], opciones: [
      { texto: 'Eso no es mi problema, eso lo hace su personal.', puntos: -15, criterio: 'Traslada el trabajo a la tienda y suena descortés.' },
      { texto: 'Le puedo dejar unos productos de regalo para usted.', puntos: -5, criterio: 'No ofrezca regalos personales: ofrezca beneficios para la tienda.' },
      { texto: 'Yo me encargo de armar y surtir el exhibidor, con material POP, y de mantenerlo limpio y con precios visibles.', puntos: 25, criterio: 'Propone un beneficio claro para la tienda y asume la responsabilidad.' } ] },
    { dice: L.beneficio[1], opciones: [
      { texto: 'Yo vengo dos veces por semana a surtirlo, reviso los agotados y le dejo el reporte de disponibilidad.', puntos: 25, criterio: 'Se compromete con la disponibilidad (OSA) y con informar resultados.' },
      { texto: 'Eso depende de su bodega, no de mí.', puntos: -10, criterio: 'Evadir la responsabilidad resta confianza.' },
      { texto: 'No creo que pase, tranquilo.', puntos: 0, criterio: 'Sin un compromiso concreto, la promesa no convence.' } ] },
  ];
  const cierre: Ronda[] = [
    { dice: L.cierre[0], opciones: [
      { texto: 'Por dos semanas. Al final le traigo un reporte de ventas para que usted decida si lo mantenemos.', puntos: 25, criterio: 'Acuerdo concreto y medible, y deja la decisión al administrador.' },
      { texto: 'Para siempre, si es posible.', puntos: -5, criterio: 'Pedir sin límite reduce la confianza. Mejor un plazo concreto.' },
      { texto: 'Lo que usted diga está bien.', puntos: 5, criterio: 'Es respetuoso, pero pierde la oportunidad de acordar algo medible.' } ] },
    { dice: L.cierre[1], opciones: [
      { texto: 'Con gusto. ¿Le parece si lo probamos desde hoy por quince días y el lunes le muestro cómo va?', puntos: 25, criterio: 'Cierra con una propuesta concreta y una fecha de seguimiento.' },
      { texto: 'Siempre me dice lo mismo.', puntos: -10, criterio: 'El reproche no ayuda a cerrar.' },
      { texto: 'Listo, la otra semana vuelvo.', puntos: 0, criterio: 'Acepta sin intentar un cierre concreto.' } ] },
  ];
  return [r(apertura), r(objecion), r(beneficio), r(cierre)].map((ro) => ({ ...ro, opciones: mezclar(ro.opciones) }));
}

// ---------------------------------------------------------------------------
// Boca de don Carlos: se abre y se cierra con el volumen de la voz (lipsync básico)
// ---------------------------------------------------------------------------
function bocaAdmin(ctx: Contexto): { dispose(): void } {
  const { mundo } = ctx;
  const s = mundo.scene;
  const raiz = mundo.nodo(NPC.administrador);
  const mallas = raiz ? (raiz.getChildMeshes(false) as AbstractMesh[]).filter((m) => m.isEnabled() && m.getTotalVertices() > 0) : [];
  if (!mallas.length) return { dispose() {} };
  mallas.forEach((m) => m.computeWorldMatrix(true));
  const caja = mundo.caja(mallas);
  const min = caja.min, max = caja.max;
  const alto = max.y - min.y;
  // la cara mira hacia la cámara de la negociación
  const ojo = b2w(VISTAS.negociacion[0]);
  const centro = new Vector3((min.x + max.x) / 2, 0, (min.z + max.z) / 2);
  const haciaCam = new Vector3(ojo.x - centro.x, 0, ojo.z - centro.z).normalize();
  // cabeza: el punto más alto; la boca, ~0.105 del alto bajo la coronilla y delante de la cara
  const cabeza = mallas.flatMap((m) => { const p = m.getVerticesData('position'); if (!p) return []; const w = m.getWorldMatrix(); const out: Vector3[] = []; for (let i = 0; i < p.length; i += 3) { const v = Vector3.TransformCoordinates(new Vector3(p[i], p[i + 1], p[i + 2]), w); if (v.y > max.y - alto * 0.16) out.push(v); } return out; });
  if (!cabeza.length) return { dispose() {} };
  const cx = cabeza.reduce((a, v) => a + v.x, 0) / cabeza.length, cz = cabeza.reduce((a, v) => a + v.z, 0) / cabeza.length;
  // un rayo desde delante de la cara hacia la boca dibujada: la boca 3D se pega a la superficie
  const aprox = new Vector3(cx, max.y - alto * 0.113, cz);
  const hit = s.pickWithRay(new Ray(aprox.add(haciaCam.scale(0.6)), haciaCam.scale(-1), 1.2), (m) => mallas.includes(m));
  const normal = hit?.hit ? (hit.getNormal(true) ?? haciaCam) : haciaCam;
  const n = normal.add(haciaCam).normalize();   // un poco hacia la cámara, para que se vea de frente
  const pos = hit?.hit && hit.pickedPoint ? hit.pickedPoint.add(n.scale(0.004)) : aprox.add(haciaCam.scale(0.12));
  const mat = new StandardMaterial('mat_boca', s);
  mat.diffuseColor = new Color3(0.2, 0.05, 0.06); mat.emissiveColor = new Color3(0.14, 0.03, 0.04); mat.specularColor = Color3.Black();
  mat.backFaceCulling = false;
  const boca = MeshBuilder.CreateDisc('boca_admin', { radius: 0.5, tessellation: 24 }, s);
  boca.material = mat; boca.isPickable = false; boca.position = pos;
  boca.lookAt(pos.subtract(n));
  boca.scaling.set(0.05, 0.007, 1);
  let abierta = 0;
  const obs = s.onBeforeRenderObservable.add(() => {
    const n = voz.nivel(true);
    abierta += ((n > 0.04 ? 0.01 + n * 0.03 : 0.007) - abierta) * 0.45;
    boca.scaling.y = abierta; boca.scaling.x = 0.05 - abierta * 0.3;
  });
  return { dispose: () => { s.onBeforeRenderObservable.remove(obs); boca.dispose(); mat.dispose(); } };
}

// ---------------------------------------------------------------------------
// Exhibidor adicional (lo crea la aplicación junto a la punta de mascotas)
// ---------------------------------------------------------------------------
const RACK = { x0: -9.9, ancho: 1.0, frente: 47.62, fondo: 0.42, niveles: [0.12, 0.62, 1.12] };
function crearRack(ctx: Contexto, marca: Marca): { dispose(): void } {
  const s = ctx.mundo.scene;
  const piezas: Mesh[] = [];
  const mat = new StandardMaterial('mat_rack', s); mat.diffuseColor = new Color3(0.12, 0.12, 0.13); mat.specularColor = new Color3(0.3, 0.3, 0.3);
  const caja = (n: string, c: P3, t: [number, number, number], m = mat) => { const b = MeshBuilder.CreateBox(n, { width: t[0], height: t[2], depth: t[1] }, s); b.position = b2w(c); b.material = m; b.isPickable = false; piezas.push(b); return b; };
  const xc = RACK.x0 + RACK.ancho / 2, yc = RACK.frente + RACK.fondo / 2;
  caja('rack_fondo', [xc, RACK.frente + RACK.fondo, 0.85], [RACK.ancho, 0.03, 1.7]);
  caja('rack_lado_i', [RACK.x0, yc, 0.85], [0.03, RACK.fondo, 1.7]);
  caja('rack_lado_d', [RACK.x0 + RACK.ancho, yc, 0.85], [0.03, RACK.fondo, 1.7]);
  for (const z of RACK.niveles) caja('rack_repisa', [xc, yc, z - 0.015], [RACK.ancho, RACK.fondo, 0.03]);
  // cabecera con la marca (material POP)
  const t = new DynamicTexture('tex_rack_cab', { width: 1024, height: 256 }, s, true);
  const g = t.getContext() as unknown as CanvasRenderingContext2D;
  g.fillStyle = '#C8102E'; g.fillRect(0, 0, 1024, 256); g.fillStyle = '#FFE000'; g.fillRect(0, 210, 1024, 46);
  g.fillStyle = '#fff'; g.font = 'bold 120px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(marca.nombre.toUpperCase(), 512, 104);
  g.fillStyle = '#1A1600'; g.font = 'bold 34px Arial, sans-serif'; g.fillText('¡Nutrición para su mascota!', 512, 233); t.update();
  const mc = new StandardMaterial('mat_rack_cab', s); mc.diffuseTexture = t; mc.emissiveTexture = t; mc.emissiveColor = new Color3(0.5, 0.5, 0.5);
  const cab = MeshBuilder.CreatePlane('rack_cabecera', { width: RACK.ancho, height: 0.26 }, s);
  cab.position = b2w([xc, RACK.frente - 0.01, 1.84]); cab.material = mc; cab.isPickable = false; piezas.push(cab);
  return { dispose: () => { piezas.forEach((p) => p.dispose()); mat.dispose(); mc.dispose(); t.dispose(); } };
}

/** Armar el exhibidor: solo la marca negociada, bolsas grandes abajo y pequeñas arriba. */
async function armarExhibidor(ctx: Contexto, marca: Marca): Promise<number> {
  const { mundo, ui } = ctx;
  const rack = crearRack(ctx, marca);
  const exs = RACK.niveles.map((z) => new Exhibidor(mundo, { frente: RACK.frente, normal: [0, -1], izquierda: RACK.x0, ancho: RACK.ancho, z, riel: 0, fondo: RACK.fondo } as Mueble));
  // ranuras: arriba y medio 4 pequeñas; abajo 3 grandes
  const plan: { nivel: number; sku: string; s: number; w: number }[] = [];
  [2, 1].forEach((n) => { for (let i = 0; i < 4; i++) plan.push({ nivel: n, sku: marca.chica, s: 0.05 + i * 0.235, w: 0.2 }); });
  for (let i = 0; i < 3; i++) plan.push({ nivel: 0, sku: marca.grande, s: 0.06 + i * 0.3, w: 0.26 });
  const ranuras = plan.map((p, i) => {
    const c = exs[p.nivel].punto(p.s + p.w / 2, 0.12, RACK.niveles[p.nivel] + 0.16);
    return { ...p, i, malla: mundo.espacio(`rack_ranura_${i}`, c, [p.w - 0.02, 0.2, 0.3], { ranura: i }), cara: null as Cara | null };
  });
  await mundo.ver([[-9.4, 45.75, 1.55], [-9.4, 47.85, 1.02]], 2000, { curva: 'arco' });
  const skus = [marca.chica, marca.grande, marca.competidor];
  let elegido: string | null = null, revisiones = 0;
  const bandeja = el('div', { class: 'bandeja', role: 'group', 'aria-label': 'Productos' });
  const llenas = () => ranuras.filter((x) => x.cara).length;
  const pintar = () => {
    bandeja.replaceChildren(...skus.map((s) => {
      const b = el('button', { type: 'button', class: elegido === s ? 'activo' : '' }, el('img', { src: imagenProducto(s), alt: '' }), el('span', {}, `${CATALOGO[s].marca} ${CATALOGO[s].contenido}`));
      b.onclick = () => { elegido = s; pintar(); ui.tarea('Ahora toque un recuadro de luz del exhibidor'); };
      return b;
    }));
  };
  let fin: () => void = () => {};
  const listo = new Promise<'fin'>((ok) => (fin = () => ok('fin')));
  let marcas: { dispose(): void }[] = [];
  const revisar = () => {
    marcas.forEach((m) => m.dispose()); marcas = [];
    revisiones++;
    const mal = ranuras.filter((x) => x.cara?.sku !== x.sku);
    if (!mal.length) { fin(); return; }
    marcas = [mundo.resaltar(mal.map((x) => x.cara ? x.cara.unidades[0] : x.malla), 'error', mal.length === 1 ? 'Revise este' : `Revise estos ${mal.length}`)];
    ui.aviso('error', `Hay ${mal.length} espacio(s) mal`, ' Recuerde: solo su marca (el espacio lo negoció usted), bolsas grandes abajo y pequeñas arriba. Toque un producto para quitarlo.', 6500, ['Hay espacios mal armados.', 'Recuerde: solo su marca (el espacio lo negoció usted), bolsas grandes abajo y pequeñas arriba. Toque un producto para quitarlo.']);
  };
  const panel = () => {
    ui.panel({ icono: 'caja', etiqueta: 'Exhibición adicional', titulo: `Arme el exhibidor de ${marca.nombre}`,
      texto: `Usted consiguió el espacio. Ahora cumpla lo que prometió: <b>solo productos ${marca.nombre}</b> (el espacio es de su marca), <b>bolsas grandes abajo</b> (pesan y el cliente las alcanza fácil) y <b>pequeñas arriba</b>, con todos los espacios llenos.`,
      extra: el('div', {}, el('p', { class: 'referencia__titulo' }, 'Toque un producto y luego un recuadro de luz'), bandeja),
      acciones: [{ texto: 'Revisar mi exhibidor', icono: 'ok', desactivado: llenas() < ranuras.length, alHacer: revisar }], leer: llenas() === 0,
      voz: ['Arme el exhibidor de su marca.', 'Usted consiguió el espacio. Ahora cumpla lo que prometió: <b>solo productos de su marca</b> (el espacio es de su marca), <b>bolsas grandes abajo</b> (pesan y el cliente las alcanza fácil) y <b>pequeñas arriba</b>, con todos los espacios llenos.'] });
    ui.tarea(llenas() < ranuras.length ? 'Llene cada recuadro de luz del exhibidor' : 'Toque «Revisar mi exhibidor»', 'caja');
    ui.estado(elegido ? `Elegido: ${CATALOGO[elegido].marca} ${CATALOGO[elegido].contenido}` : 'Elija un producto', `${llenas()} de ${ranuras.length}`);
  };
  pintar(); panel();
  ui.ayuda(() => { const x = ranuras.find((y) => y.cara?.sku !== y.sku); if (!x) return; const m = mundo.resaltar([x.cara ? x.cara.unidades[0] : x.malla], 'guia', `Aquí va: ${CATALOGO[x.sku].marca} ${CATALOGO[x.sku].contenido}`); setTimeout(() => m.dispose(), 4000); });
  while (true) {
    const t = await Promise.race([esperarToque({ mundo }), listo]);
    if (t === 'fin') break;
    if (!t) continue;
    const idx = t.dato.ranura ?? t.dato.enRanura;
    if (idx === undefined) continue;
    const x = ranuras[idx];
    marcas.forEach((m) => m.dispose()); marcas = [];
    if (x.cara) { exs[x.nivel].quitar(x.cara); x.cara = null; x.malla.isPickable = true; x.malla.visibility = 1; }
    else if (!elegido) ui.aviso('info', 'Primero elija un producto', ' Tóquelo en el panel.');
    else {
      const c = exs[x.nivel].agregarCara(x.s + (x.w - CATALOGO[elegido].medida[0]) / 2, elegido, 2);
      c.unidades.forEach((u) => { u.isPickable = true; u.metadata = { ...u.metadata, tocable: true, enRanura: x.i }; });
      x.cara = c; x.malla.isPickable = false; x.malla.visibility = 0;
    }
    panel();
  }
  ranuras.forEach((x) => x.malla.dispose());
  ui.tarea(null);
  const ok = mundo.resaltar(ranuras.map((x) => x.cara!.unidades[0]), 'ok', '¡Exhibidor listo!');
  ui.ocultarPanel();
  ui.aviso('ok', '¡Exhibidor listo!', ` Bloque de ${marca.nombre}, ordenado y lleno: así se cumple lo negociado.`, 4000, ['¡Exhibidor listo!', 'Ordenado y lleno: así se cumple lo negociado.']);
  await espera(2600);
  ok.dispose();
  exs.forEach((e) => e.limpiar()); rack.dispose();
  return revisiones - 1;
}

/** Paso final: Negociación con el administrador de mal genio (junto a la punta del estand de mascotas). */
export const negociacion: Actividad = {
  id: 'negociacion',
  titulo: 'Negocie un espacio adicional',
  lugar: 'Pasillo del estand de mascotas',
  icono: 'chat',
  aprendera: ['Hablar con un administrador ocupado o de mal genio, con poco tiempo para responder.', 'Argumentar con datos (participación, ventas) y con beneficios para la tienda.', 'Cerrar un acuerdo concreto y cumplirlo: armar la exhibición adicional.'],
  minutos: 6,
  clave: 'Una buena negociación es cordial, usa datos y ofrece un beneficio para la tienda. Termine con un acuerdo concreto… y cúmplalo en el punto de venta.',
  async ejecutar(ctx) {
    const { mundo, ui } = ctx;
    mundo.mostrar(NPC.administrador, true);
    mundo.mostrar(NPC.mercaderista, false);
    await mundo.ver(VISTAS.negociacion, 2000, { curva: 'grua' });

    // 1) Elegir qué marca negociar
    const marca = await new Promise<Marca>((ok) => {
      const lista = el('div', { class: 'elegir-producto' }, ...MARCAS.map((m) => {
        const b = el('button', { type: 'button' }, el('img', { src: imagenProducto(m.chica), alt: '' }), el('span', {}, m.nombre), el('small', {}, m.categoria));
        b.onclick = () => ok(m);
        return b;
      }));
      ui.panel({ icono: 'chat', etiqueta: 'Antes de hablar', titulo: '¿Qué marca va a negociar?', texto: 'Elija el producto para el que quiere conseguir un <b>espacio adicional</b> (un exhibidor junto a la punta de mascotas). Después tendrá que armarlo.', extra: lista });
      ui.tarea('Elija la marca que va a negociar', 'chat');
    });
    ui.tarea(null);

    let animo = 25;
    const barra = el('span', { style: `width:${animo}%` });
    const texto = el('div', { class: 'globo__texto' });
    // la barra de disposición queda arriba; el globo de texto va anclado sobre la cabeza de don Carlos
    const dialogo = el('div', { class: 'dialogo dialogo--solo-animo' },
      el('div', { class: 'animo vidrio' }, el('span', {}, 'Disposición de don Carlos'), el('div', { class: 'animo__barra', role: 'meter', 'aria-label': 'Disposición del administrador' }, barra)));
    ui.raiz.append(dialogo);
    const globo = el('div', { class: 'globo-anclado', 'aria-live': 'polite' },
      el('div', { class: 'globo vidrio' }, el('div', { class: 'globo__nombre' }, 'Don Carlos · Administrador'), texto));
    const quitarAncla = mundo.anclar(globo, [-9.09, 47.39, 1.98]);
    // el globo sigue a don Carlos, pero nunca se sale de la pantalla (en los planos cercanos la cabeza queda arriba)
    const interior = globo.firstElementChild as HTMLElement;
    const ajustar = mundo.scene.onAfterRenderObservable.add(() => {
      interior.style.translate = '0 0';
      const r = interior.getBoundingClientRect();
      if (!r.width) return;
      const arriba = (document.querySelector('.barra')?.getBoundingClientRect().bottom ?? 60) + 70;
      const dx = r.left < 12 ? 12 - r.left : r.right > innerWidth - 12 ? innerWidth - 12 - r.right : 0;
      const dy = r.top < arriba ? arriba - r.top : 0;
      interior.style.translate = `${dx}px ${dy}px`;
      interior.classList.toggle('globo--sin-cola', dy > 0);
    });
    const quitarGlobo = () => { mundo.scene.onAfterRenderObservable.remove(ajustar); quitarAncla(); };
    const boca = bocaAdmin(ctx);
    /** Muestra lo que dice don Carlos. Con esperarVoz, no sigue hasta que termina de hablar
     *  (así la narradora no lo interrumpe al aparecer el panel siguiente). */
    const decir = async (t: string, esperarVoz = false) => {
      const hablando = voz.leer(t, false, { hombre: true });
      texto.textContent = '';
      for (let i = 1; i <= t.length; i += 2) { texto.textContent = t.slice(0, i); await espera(14); }
      texto.textContent = t;
      if (esperarVoz) { await hablando; await espera(300); }
    };
    const RONDAS = conversacion(marca);
    const SEGUNDOS = 20;
    let malas = 0, armado = 0;
    // si se acaba el tiempo: «Game over» y la conversación vuelve a empezar (máximo dos intentos)
    const INTENTOS = 2;
    let intento = 1;
    try {
      for (let i = 0; i < RONDAS.length; i++) {
        const ro = RONDAS[i];
        mundo.ver(i % 2 === 0 ? VISTAS.negociacionCerca : VISTAS.negociacion, 1400, { curva: 'recta' });
        if (intento > 1 && i === 0) ui.aviso('info', 'Segundo intento', ' Responda antes de que se acabe el tiempo.', 3500, false);
        ui.ocultarPanel();
        // la primera vez, el reloj arranca cuando don Carlos termina de hablar
        await decir(ro.dice, !ui.libre);
        await ui.listo();
        const cont = el('div', {});
        const reloj = el('div', { class: 'reloj-resp' }, el('span', {}, `${SEGUNDOS} s`), el('div', { class: 'reloj-resp__barra' }, el('span')));
        ui.panel({ icono: 'chat', etiqueta: `Conversación · ${i + 1} de ${RONDAS.length}${intento > 1 ? ' · intento 2 de 2' : ''}`, titulo: 'Responda rápido', texto: `Don Carlos tiene poco tiempo: elija en <b>${SEGUNDOS} segundos</b> lo que usted le diría para conseguir el espacio para <b>${marca.nombre}</b>.`, extra: el('div', {}, reloj, cont), leer: false });
        ui.tarea('Elija qué le responde a don Carlos antes de que se acabe el tiempo', 'reloj');
        ui.ayuda(() => ui.aviso('info', 'Pista', ' La mejor respuesta es cordial, usa datos y ofrece algo bueno para la tienda.', 6000));
        const eleccion = await new Promise<Opcion | null>((resolver) => {
          const lista = el('div', { class: 'opciones' });
          const t0 = performance.now();
          const tic = setInterval(() => {
            const resta = Math.max(0, SEGUNDOS - (performance.now() - t0) / 1000);
            (reloj.firstChild as HTMLElement).textContent = `${Math.ceil(resta)} s`;
            (reloj.querySelector('.reloj-resp__barra span') as HTMLElement).style.transform = `scaleX(${resta / SEGUNDOS})`;
            reloj.classList.toggle('reloj-resp--urgente', resta <= 6);
            if (resta <= 0) { clearInterval(tic); lista.querySelectorAll('button').forEach((x) => ((x as HTMLButtonElement).disabled = true)); resolver(null); }
          }, 100);
          ro.opciones.forEach((o, j) => {
            const b = el('button', { class: 'opcion', type: 'button' }, el('span', { class: 'letra' }, String.fromCharCode(65 + j)), el('span', {}, o.texto));
            b.onclick = () => { clearInterval(tic); lista.querySelectorAll('button').forEach((x) => ((x as HTMLButtonElement).disabled = true)); b.classList.add(o.puntos >= 20 ? 'correcta' : o.puntos < 0 ? 'incorrecta' : 'opcion'); resolver(o); };
            lista.append(b);
          });
          cont.append(lista);
        });
        ui.tarea(null);
        if (!eleccion) {
          ui.ocultarPanel();
          // primero se escucha «Se acabó el tiempo» y don Carlos se impacienta; luego, el letrero de Game over
          await ui.aviso('error', 'Se acabó el tiempo', ' Don Carlos se impacienta. Con un administrador ocupado hay que ser claro y rápido.', 5000);
          await decir(lineasAdmin(marca).impaciente, true);
          const quedan = INTENTOS - intento;
          await ui.gameOver(quedan > 0 ? 'Le queda un intento: la conversación vuelve a empezar.' : 'No quedan más intentos.', quedan > 0 ? 'Intentar de nuevo' : 'Continuar');
          if (quedan > 0) {
            // vuelve a empezar la conversación desde el saludo
            intento++;
            animo = 25; malas = 0; barra.style.width = `${animo}%`;
            i = -1;
            continue;
          }
          // sin intentos: la negociación termina sin acuerdo
          animo = Math.min(animo, 40); malas += RONDAS.length - i; barra.style.width = `${animo}%`;
          break;
        }
        animo = Math.max(0, Math.min(100, animo + eleccion.puntos));
        barra.style.width = `${animo}%`;
        if (eleccion.puntos < 20) malas++;
        const explicado = ui.aviso(eleccion.puntos >= 20 ? 'ok' : eleccion.puntos < 0 ? 'error' : 'info', eleccion.puntos >= 20 ? 'Buena respuesta' : eleccion.puntos < 0 ? 'Respuesta poco efectiva' : 'Respuesta aceptable', ' ' + eleccion.criterio, 6000);
        // don Carlos responde cuando la narradora termina de explicar (sin cortarla)
        await Promise.all([espera(1800), Promise.race([explicado, espera(9000)])]);
      }
      const logro = animo >= 70;
      ui.ocultarPanel();
      await decir(logro ? lineasAdmin(marca).acepta : lineasAdmin(marca).rechaza, true);
      await new Promise<void>((fin) => ui.panel({
        icono: logro ? 'trofeo' : 'chat',
        titulo: logro ? '¡Consiguió el espacio adicional!' : 'No logró el acuerdo esta vez',
        texto: logro ? `Fue <b>cordial</b>, usó <b>datos</b> y ofreció un <b>beneficio para la tienda</b>. Ahora cumpla lo prometido: arme el exhibidor de <b>${marca.nombre}</b>.` : 'Recuerde: salude con cortesía, use datos de participación y ofrezca algo que beneficie a la tienda. Puede repetir esta actividad: la conversación cambia cada vez.',
        acciones: [{ texto: logro ? 'Armar el exhibidor' : 'Continuar', icono: 'flecha', alHacer: () => fin() }],
      }));
      if (logro) {
        dialogo.remove(); quitarGlobo(); ui.ocultarPanel();
        boca.dispose();
        mundo.mostrar(NPC.administrador, false);
        armado = await armarExhibidor(ctx, marca);
      }
    } finally {
      boca.dispose();
      dialogo.remove(); quitarGlobo();
      ui.tarea(null);
      mundo.mostrar(NPC.administrador, false);
    }
    return { puntaje: animo - armado * 8, detalle: `${RONDAS.length - malas} de ${RONDAS.length} respuestas efectivas · ${marca.nombre}` };
  },
};
