import '@fontsource-variable/manrope';
import './estilos.css';
import { Mundo, ES_PC } from './core/mundo';
import { Progreso } from './core/progreso';
import { UI, el, espera } from './ui/ui';
import { ICONO } from './ui/iconos';
import { voz } from './ui/voz';
import { sonido } from './ui/sonido';
import { GLOSARIO } from './datos/conceptos';
import { MARCA } from './datos/marca';
import { NPC, VISTAS, type P3 } from './datos/tienda';
import { activarDiagnostico } from './core/diag';
import type { Actividad, Contexto } from './actividades/tipos';
import { induccion, recorrido } from './actividades/induccion';
import { vocabulario } from './actividades/vocabulario';
import { planograma } from './actividades/planograma';
import { diferencias } from './actividades/diferencias';
import { matematicas } from './actividades/matematicas';
import { agotados } from './actividades/agotados';
import { distribucion } from './actividades/distribucion';
import { negociacion } from './actividades/negociacion';

/** Ruta lineal de la experiencia. El orden de esta lista es el orden de los pasos. */
const RUTA: Actividad[] = [induccion, recorrido, vocabulario, planograma, diferencias, matematicas, agotados, distribucion, negociacion];
const TOTAL = RUTA.length + 1; // + certificado
const APROBACION = 70;

const ui = new UI(document.getElementById('ui')!);
const progreso = new Progreso();

function listaPasos(actual: number) {
  const ol = el('ol', { class: 'lista-pasos' });
  RUTA.forEach((a, i) => {
    const r = progreso.estado.resultados[a.id];
    const cls = i < actual ? 'hecho' : i === actual ? 'actual' : '';
    const num = el('span', { class: 'num' });
    num.innerHTML = i < actual ? ICONO.ok : String(i + 1);
    ol.append(el('li', { class: cls }, num, el('span', {}, a.titulo),
      el('span', { class: 'resultado' }, r && !a.sinPuntaje ? `${r.puntaje}/100` : i === actual ? 'Ahora' : '')));
  });
  ol.append(el('li', { class: actual >= RUTA.length ? 'actual' : '' }, el('span', { class: 'num' }, String(TOTAL)), el('span', {}, 'Resultados y certificado')));
  return ol;
}

const promedio = () => {
  const ps = RUTA.filter((a) => !a.sinPuntaje).map((a) => progreso.estado.resultados[a.id]?.puntaje ?? 0);
  return Math.round(ps.reduce((x, y) => x + y, 0) / ps.length);
};

// ---------------------------------------------------------------------------
// Intro cinematográfica: conceptos básicos de mercadeo y ejecución en el punto de venta.
// Estructura de video de capacitación de marca: título → cita → cada concepto con una toma de la
// tienda, tipografía en movimiento y un apoyo visual (diagrama, fichas o fórmula). Se puede saltar.
// ---------------------------------------------------------------------------
const ic = (n: keyof typeof ICONO) => ICONO[n];
const cadena = (pasos: [keyof typeof ICONO, string][]) => `<div class="cadena">${pasos.map(([i, t], k) =>
  `${k ? `<span class="cadena__flecha" style="animation-delay:${0.5 + k * 0.45 - 0.2}s"></span>` : ''}<div class="cadena__paso ${k === pasos.length - 1 ? 'cadena__paso--fin' : ''}" style="animation-delay:${0.5 + k * 0.45}s"><i>${ic(i)}</i>${t}</div>`).join('')}</div>`;
const fichas = (lista: [string, string, boolean?][]) => `<div class="fichas">${lista.map(([b, t, m], k) => `<div class="ficha ${m ? 'ficha--marca' : ''}" style="animation-delay:${0.6 + k * 0.12}s"><b>${b}</b>${t}</div>`).join('')}</div>`;
const versus = (a: [string, string], b: [string, string]) => `<div class="versus"><div><b>${a[0]}</b>${a[1]}</div><span>→</span><div><b>${b[0]}</b>${b[1]}</div></div>`;
const formula = (f: string, nota = '') => `<span class="formula">${f}${nota ? `<small>${nota}</small>` : ''}</span>`;

/** Corte de cámara: aparece un poco más atrás y se acerca despacio (evita cruzar muebles en saltos largos). */
const corte = (mundo: Mundo, v: [P3, P3], ms = 4200, fov?: number) => {
  const [o, b] = v; const k = 0.28;
  const atras: P3 = [o[0] + (o[0] - b[0]) * k, o[1] + (o[1] - b[1]) * k, o[2] + (o[2] - b[2]) * k + 0.15];
  return mundo.ver({ ojo: atras, obj: b, fov }, 0).then(() => mundo.ver({ ojo: o, obj: b, fov }, ms, { curva: 'recta', ease: 'cine' }));
};

interface Escena { kicker: string; titulo: string; texto: string; visual?: string; lado?: 'izq' | 'der'; toma: () => Promise<unknown>; marcar?: () => { dispose(): void } }

async function intro(mundo: Mundo) {
  let saltado = false;
  const limpiar: (() => void)[] = [];
  let resolverSalto: () => void = () => {};
  const saltoP = new Promise<void>((r) => (resolverSalto = r));
  // la primera vez la intro se ve completa (con su narración); después se puede saltar
  ui.libre = progreso.hecho('intro');
  const quitarBoton = ui.libre ? ui.botonSaltar(() => { saltado = true; mundo.cortarToma(); voz.callar(); resolverSalto(); }) : () => {};
  const esperar = (ms: number) => new Promise<void>((r) => { const t0 = performance.now(); const f = () => (saltado || performance.now() - t0 >= ms ? r() : requestAnimationFrame(f)); f(); });
  const paso = async (fn: () => Promise<unknown> | void) => { if (!saltado) await fn(); };

  ui.cine(true); ui.barraVisible(false); mundo.hayPanel(false); mundo.miradaLibre = false;
  await mundo.ver(VISTAS.exterior, 0);

  // Voz sincronizada: el audio se descarga antes de mostrar el texto, arranca justo con él
  // y la escena espera a que termine de leer (o un tiempo de lectura si la voz está apagada).
  const narrar = async (partes: string[], minimo: number) => {
    await voz.preparar(partes);
    const fin = voz.leer(partes);
    const lectura = voz.activa ? 1200 : Math.max(minimo, 1800 + partes.join(' ').replace(/<[^>]+>/g, '').length * 52);
    return Promise.all([fin, esperar(lectura)]);
  };

  await paso(async () => {
    // desde la calle, frente a la fachada con el logo, la cámara cruza la puerta de entrada
    await voz.preparar([MARCA.programa, 'Conceptos básicos de mercadeo y ejecución en el punto de venta']);
    const quitar = ui.tituloCine(`${MARCA.empresa} · ${MARCA.subtitulo}`, MARCA.programa, 'Conceptos básicos de mercadeo y ejecución en el punto de venta');
    limpiar.push(quitar);
    const dicho = narrar([MARCA.programa, 'Conceptos básicos de mercadeo y ejecución en el punto de venta'], 5200);
    await Promise.race([Promise.all([mundo.ver({ ojo: [-30.0, 64.5, 2.0], obj: [-30.0, 59.0, 1.75] }, 5600, { curva: 'recta', ease: 'cine' }), dicho]), esperar(60000)]);
    quitar();
  });
  await paso(async () => {
    const cita = 'La mayoría de las decisiones de compra se toman frente a la góndola.';
    await voz.preparar([cita]);
    const quitarCita = ui.cita(cita, 'Principio del trade marketing', 'der', 'Siguiente');
    limpiar.push(quitarCita);
    voz.leer([cita]);
    await Promise.race([Promise.all([mundo.recorrido([
      { ojo: [-30.0, 61.4, 1.72], obj: [-30.0, 57.0, 1.6] },
      { ojo: [-30.0, 58.2, 1.7], obj: [-27.0, 54.5, 1.4] },
      { ojo: [-28.4, 54.6, 1.66], obj: [-23.0, 51.6, 1.3] },
      { ojo: [-25.0, 51.25, 1.65], obj: [-18.0, 51.6, 1.3], fov: 0.95 },
      { ojo: [-19.5, 51.2, 1.62], obj: [-12.0, 51.4, 1.2] },
    ], 8200, 'suave'), quitarCita.siguiente]), saltoP]);
    quitarCita();
  });

  const escenas: Escena[] = [
    { kicker: 'Concepto 1 · Mercadeo', titulo: 'Marketing y mercadeo', lado: 'izq',
      texto: 'El <b>marketing</b> crea la comunicación, el concepto y la estrategia de una marca. El <b>mercadeo</b> la lleva a la realidad, en el punto de venta. Ese es su trabajo.',
      visual: versus(['Marketing', 'Crea el mensaje y la estrategia'], ['Mercadeo', 'Lo hace realidad en la tienda']),
      toma: () => mundo.ver(VISTAS.panoramica, 4200, { curva: 'grua', ease: 'cine' }) },
    { kicker: 'Concepto 2 · Distribución', titulo: 'La cadena de distribución', lado: 'der',
      texto: 'Es el recorrido del producto desde el <b>fabricante</b> hasta el <b>consumidor</b>: almacenamiento, transporte, mayoristas y minoristas.',
      visual: cadena([['fabrica', 'Fabricante'], ['camion', 'Mayorista'], ['tienda', 'Minorista'], ['persona', 'Consumidor']]),
      toma: () => corte(mundo, VISTAS.cajas) },
    { kicker: 'Concepto 3 · Canales', titulo: 'Canales de distribución', lado: 'izq',
      texto: 'Son los puntos por donde el producto llega al cliente. Usted está en el <b>canal moderno</b>: muchas categorías bajo un mismo techo.',
      visual: fichas([['Moderno', 'Grandes superficies: Éxito, Jumbo, Olímpica', true], ['Tradicional', 'Tiendas de barrio (TAT)'], ['Mayorista y Cash & Carry', 'Grandes volúmenes'], ['Hard discounter', 'Precio bajo, marcas propias'], ['Especializadas', 'Una sola categoría'], ['Farmacias y conveniencia', 'Compras rápidas']]),
      toma: async () => { await mundo.ver(VISTAS.panoramica, 1200, { curva: 'arco' }); mundo.verTecho(false); await mundo.ver(VISTAS.aerea, 3200, { curva: 'grua', fov: 0.85, ease: 'cine' }); } },
    { kicker: 'Concepto 4 · Trade marketing', titulo: 'Trade marketing', lado: 'der',
      texto: 'Fortalece la venta en los canales: <b>negocia espacios</b>, exhibiciones y condiciones de presencia en el punto de venta, como esta <b>punta de góndola</b>.',
      visual: fichas([['Espacios', 'Más y mejores lugares'], ['Exhibiciones', 'Adicionales y visibles'], ['Presencia', 'Precio, POP y orden']]),
      toma: async () => { mundo.verTecho(true); await corte(mundo, VISTAS.cuidadoPunta); },
      marcar: () => mundo.luz([-8.7, 52.99, 1.3], [0.12, 1.3, 1.8], 'Punta de góndola') },
    { kicker: 'Concepto 5 · Exhibición', titulo: 'La góndola por dentro', lado: 'izq',
      texto: 'La <b>góndola</b> tiene <b>entrepaños</b>; cada producto al frente es una <b>cara</b>; cada referencia es un <b>SKU</b>; y la familia de productos es la <b>categoría</b>.',
      visual: fichas([['Entrepaño caliente', 'A la altura de los ojos: 1,60 a 1,75 m', true], ['Cara (facing)', 'El frente de cada producto'], ['SKU', 'El código de cada referencia'], ['Categoría', 'Productos de la misma necesidad']]),
      toma: () => corte(mundo, VISTAS.cuidado),
      marcar: () => mundo.luz([-12.49, 52.6, 1.5], [6.4, 0.2, 0.24], 'Entrepaño caliente') },
    { kicker: 'Concepto 6 · Espacios', titulo: 'Espacio natural y espacio adicional', lado: 'der',
      texto: 'El <b>espacio natural</b> es el lugar habitual de la categoría. Un <b>espacio adicional</b> es un lugar extra, como este exhibidor junto a la caja: más visibilidad, más ventas (<b>reventa</b>).',
      visual: versus(['Espacio natural', 'Su góndola de siempre'], ['Espacio adicional', 'Punta, caja, exhibidor']),
      toma: () => corte(mundo, VISTAS.exhibidorCaja),
      marcar: () => mundo.luz([-29.57, 49.34, 0.86], [0.3, 0.92, 1.05], 'Exhibición adicional') },
    { kicker: 'Concepto 7 · Orden', titulo: 'Planograma y bloques de marca', lado: 'izq',
      texto: 'El <b>planograma</b> es el mapa de la góndola: dice qué va, dónde y cuántas caras. Los <b>bloques de marca</b> agrupan cada marca para que el cliente la encuentre.',
      visual: formula('Bloque de marca + gramaje de menor a mayor', 'La planometría planifica ubicación, cantidad y orden'),
      toma: () => corte(mundo, VISTAS.planograma) },
    { kicker: 'Concepto 8 · Disponibilidad', titulo: 'OSA y agotados (OOS)', lado: 'der',
      texto: 'Si no está exhibido, el cliente no lo puede comprar. El <b>OSA</b> mide la disponibilidad en el anaquel; un hueco es un <b>out of stock</b>: una venta perdida.',
      visual: formula('OSA = referencias con producto ÷ referencias revisadas × 100'),
      toma: () => corte(mundo, VISTAS.carnes) },
    { kicker: 'Concepto 9 · Participación', titulo: 'Share of Shelf', lado: 'izq',
      texto: 'Es la participación del espacio de una marca dentro de su categoría. Se cuentan las caras (o los centímetros) de la marca frente a todo el <b>universo de la categoría</b>.',
      visual: formula('Caras de mi marca ÷ caras totales de la categoría × 100', 'Market share: participación en ventas · SOV: en conversaciones'),
      toma: () => corte(mundo, VISTAS.neveras) },
    { kicker: 'Concepto 10 · Precio', titulo: 'PUM, index y parity', lado: 'der',
      texto: 'El <b>PUM</b> compara productos de distinto tamaño. El <b>index de precio</b> dice si está por encima o por debajo de la competencia; en <b>parity</b>, al mismo nivel.',
      visual: formula('Index = (mi precio ÷ precio competencia × 100) − 100', 'Descuento percibido = obsequio ÷ compra regular × 100'),
      toma: () => corte(mundo, VISTAS.arroz) },
  ];
  for (const e of escenas) {
    await paso(async () => {
      const tomar = e.toma();
      // el audio se descarga mientras la cámara se mueve; la tarjeta y la voz arrancan juntas
      await Promise.all([esperar(500), voz.preparar([e.titulo, e.texto])]);
      if (saltado) return;
      const quitar = ui.concepto({ kicker: e.kicker, titulo: e.titulo, texto: e.texto, visual: e.visual, lado: e.lado, boton: e === escenas[escenas.length - 1] ? 'Terminar intro' : 'Siguiente concepto' });
      limpiar.push(quitar);
      const m = e.marcar?.();
      // la persona avanza cuando termina de leer (o de escuchar): no pasa solo
      voz.leer([e.titulo, e.texto]);
      await Promise.race([Promise.all([tomar, quitar.siguiente]), saltoP]);
      await esperar(500);
      quitar(); m?.dispose();
      await esperar(450);
    });
  }
  await paso(async () => {
    await voz.preparar(['Ahora le toca a usted. Aprenda practicando, estand por estand.']);
    const quitar = ui.tituloCine('Ahora le toca a usted', 'Aprenda practicando', 'Recorra la tienda estand por estand');
    limpiar.push(quitar);
    mundo.verTecho(true);
    await Promise.all([corte(mundo, VISTAS.entrada, 3400), narrar(['Ahora le toca a usted. Aprenda practicando, estand por estand.'], 4000)]);
    quitar();
  });
  limpiar.forEach((f) => f());
  mundo.quitarRotulos();
  mundo.verTecho(true);
  voz.callar();
  quitarBoton();
  ui.cine(false); ui.barraVisible(true); mundo.miradaLibre = true;
  if (saltado) await mundo.ver(VISTAS.entrada, 1400, { curva: 'grua' });
  progreso.estado.vioIntro = true; progreso.guardar();
  if (!saltado) progreso.marcarHecho('intro');
}
/** Borra el avance y recarga: la ruta empieza desde cero, con la intro y como la primera vez (cada parte espera a la narradora). */
function empezarDeNuevo() { progreso.reiniciar(); progreso.olvidarHecho(); voz.callar(); location.href = location.pathname; }
/** Pregunta antes de borrar el avance. */
async function confirmarEmpezarDeNuevo() {
  const s = await ui.modal({ icono: 'info', titulo: '¿Empezar de nuevo?', html: '<p>Se borrarán sus resultados de este navegador y la ruta empezará desde el principio.</p>', acciones: [{ id: 'si', texto: 'Sí, empezar de nuevo', icono: 'repetir' }, { id: 'no', texto: 'No, volver', tipo: 'secundario' }], esperarVoz: false });
  if (s === 'si') empezarDeNuevo();
  return s === 'si';
}
async function bienvenida(): Promise<void> {
  if (progreso.hayAvance && progreso.estado.paso < RUTA.length) {
    const r = await ui.modal({
      icono: 'info', kicker: 'Su avance está guardado', titulo: `Hola de nuevo${progreso.estado.nombre ? ', ' + progreso.estado.nombre.split(' ')[0] : ''}`,
      html: `<p>Usted va en el <b>paso ${progreso.estado.paso + 1} de ${TOTAL}</b>: «${RUTA[progreso.estado.paso].titulo}».</p><p>¿Desea continuar donde quedó?</p>`,
      acciones: [{ id: 'seguir', texto: 'Sí, continuar', icono: 'flecha' }, { id: 'nuevo', texto: 'Empezar de nuevo', tipo: 'secundario', icono: 'repetir' }],
      voz: ['Hola de nuevo. Su avance está guardado.', '¿Desea continuar donde quedó?'],
      esperarVoz: false,
    });
    if (r === 'seguir') return;
    // empezar de nuevo: toda la ruta desde cero, con la intro
    empezarDeNuevo();
    return new Promise<void>(() => {});
  }
  if (progreso.estado.paso >= RUTA.length) return;
  const input = el('input', { id: 'nombre', type: 'text', autocomplete: 'name', placeholder: 'Ejemplo: Ana María Pérez', value: progreso.estado.nombre }) as HTMLInputElement;
  const contenido = el('div', {},
    el('p', {}, 'Usted será un ', el('b', {}, 'mercaderista'), ' que visita la tienda para que sus marcas se vean, estén disponibles y tengan el precio correcto. Aprenderá practicando en una tienda virtual, en un estand distinto en cada paso.'),
    el('p', { class: 'nota' }, `Duración aproximada: ${RUTA.reduce((s, a) => s + a.minutos, 0)} minutos. Su avance se guarda solo.`),
    listaPasos(0),
    el('div', { class: 'campo' }, el('label', { for: 'nombre' }, 'Escriba su nombre completo'), input, el('span', { class: 'nota' }, 'Aparecerá en su certificado.')));
  for (;;) {
    await ui.modal({ icono: 'tienda', kicker: MARCA.empresa, titulo: `Bienvenido(a) a la ${MARCA.programa}`, contenido, acciones: [{ texto: 'Comenzar', icono: 'flecha' }], ancho: 'ancho', leer: false });
    const n = input.value.trim();
    if (n.length >= 3) { progreso.estado.nombre = n; progreso.guardar(); return; }
    await ui.modal({ icono: 'info', titulo: 'Falta su nombre', html: '<p>Por favor escriba su nombre completo para continuar.</p>', acciones: [{ texto: 'Escribir mi nombre', icono: 'flecha' }] });
  }
}

async function ejecutarPaso(ctx: Contexto, i: number): Promise<void> {
  const a = RUTA[i];
  // ya la completó antes: puede seguir sin esperar a la narración
  ui.libre = progreso.hecho(a.id);
  ui.pasos(i + 1, TOTAL, a.titulo);
  ui.ocultarPanel();
  const lista = el('ul', {}, ...a.aprendera.map((t) => el('li', {}, t)));
  await ui.modal({
    icono: a.icono, kicker: `Paso ${i + 1} de ${TOTAL} · ${a.lugar}`, titulo: a.titulo,
    contenido: el('div', {}, el('p', {}, el('b', {}, 'Lo que va a aprender')), lista, el('p', { class: 'nota' }, `Tiempo aproximado: ${a.minutos} minuto${a.minutos > 1 ? 's' : ''}.`)),
    acciones: [{ texto: 'Empezar', icono: 'flecha' }],
  });
  // personajes y nevera llegan después de la tienda: casi siempre ya están cuando la persona toca «Empezar»
  let extrasListos = false; void ctx.mundo.extras.then(() => (extrasListos = true));
  await Promise.race([ctx.mundo.extras, espera(300)]);
  if (!extrasListos) { void ui.aviso('info', 'Un momento', ' Terminando de cargar la tienda…', 6000, false); await ctx.mundo.extras; }
  for (;;) {
    ui.capitulo(String(i + 1), a.titulo, a.lugar, 2300);
    const r = await a.ejecutar(ctx);
    ctx.mundo.alTocar = null; ctx.mundo.arrastre = null; ui.ayuda(null); ui.cerrarCalculadora(); ctx.mundo.quitarRotulos(); ctx.mundo.recentrar();
    const puntaje = Math.round(Math.max(0, Math.min(100, r.puntaje)));
    progreso.registrar(a.id, puntaje, r.detalle);
    ui.ocultarPanel();
    const html = (a.sinPuntaje ? '' : `<div class="puntaje-grande"><b>${puntaje}</b><span>/ 100</span></div>`) +
      `<div class="caja-explica"><b>Para recordar:</b> ${a.clave}</div>`;
    const acciones = [{ id: 'seguir', texto: i < RUTA.length - 1 ? 'Siguiente paso' : 'Ver mis resultados', icono: 'flecha' as const }];
    if (!a.sinPuntaje) acciones.push({ id: 'repetir', texto: 'Repetir actividad', tipo: 'secundario', icono: 'repetir' } as any);
    const d = await ui.modal({ icono: a.sinPuntaje ? 'ok' : puntaje >= 80 ? 'trofeo' : 'ok', kicker: a.sinPuntaje ? 'Listo' : 'Actividad completada', titulo: a.sinPuntaje ? '¡Listo!' : a.titulo, html, acciones,
      // (el puntaje cambia: se lee un texto fijo para que tenga voz grabada)
      voz: [a.sinPuntaje ? '¡Listo!' : 'Actividad completada.', 'Para recordar:', a.clave] });
    progreso.marcarHecho(a.id);
    await r.despues?.();
    if (d !== 'repetir') break;
    ui.libre = true;
  }
  progreso.estado.paso = i + 1;
  progreso.guardar();
}

async function certificado(ctx: Contexto) {
  ui.pasos(TOTAL, TOTAL, 'Resultados y certificado');
  ui.ocultarPanel();
  ctx.mundo.verTecho(false);
  await ctx.mundo.ver(VISTAS.aerea, 2800, { curva: 'grua', fov: 0.85, ease: 'cine' });
  const prom = promedio();
  const aprobado = prom >= APROBACION;
  const fecha = new Date().toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });
  const tabla = el('table', { class: 'tabla' }, el('thead', {}, el('tr', {}, el('th', {}, 'Actividad'), el('th', {}, 'Resultado'))),
    el('tbody', {}, ...RUTA.filter((a) => !a.sinPuntaje).map((a) => el('tr', {}, el('td', {}, a.titulo), el('td', {}, `${progreso.estado.resultados[a.id]?.puntaje ?? 0}/100`)))));
  const cert = el('div', { class: 'certificado' },
    el('div', { class: 'certificado__sello' }, aprobado ? 'APROBADO' : 'EN PROCESO'),
    el('h3', {}, `${MARCA.empresa} · ${MARCA.programa}`),
    el('p', {}, 'Se certifica que'),
    el('div', { class: 'nombre' }, progreso.estado.nombre || 'Participante'),
    el('p', {}, aprobado ? 'completó satisfactoriamente la ruta de formación para mercaderistas en el punto de venta.' : 'completó la ruta de formación para mercaderistas. Se recomienda repetir las actividades con menor resultado.'),
    tabla,
    el('p', { style: 'margin-top:14px' }, el('b', {}, `Promedio: ${prom}/100`), ` · ${fecha}`));
  for (;;) {
    const r = await ui.modal({
      icono: aprobado ? 'trofeo' : 'info', kicker: 'Resultados', titulo: aprobado ? '¡Felicitaciones!' : 'Completó la ruta',
      contenido: cert, ancho: 'ancho',
      acciones: [{ id: 'imprimir', texto: 'Imprimir o guardar en PDF', icono: 'imprimir' }, { id: 'reiniciar', texto: 'Hacer la ruta de nuevo', tipo: 'secundario', icono: 'repetir' }],
      esperarVoz: false,
    });
    if (r === 'imprimir') { window.print(); continue; }
    if (await confirmarEmpezarDeNuevo()) return;
  }
}

async function iniciar() {
  // la música de ambiente arranca con el primer toque (los navegadores no dejan sonar antes)
  window.addEventListener('pointerdown', () => sonido.iniciarMusica(), { once: true });
  const carga = ui.carga();
  const capaRotulos = el('div', { class: 'capa-rotulos', style: 'position:absolute;inset:0;pointer-events:none;overflow:hidden' });
  document.getElementById('app')!.insertBefore(capaRotulos, document.getElementById('ui'));
  let mundo: Mundo;
  try {
    mundo = new Mundo(document.getElementById('escena') as HTMLCanvasElement, capaRotulos);
    await mundo.cargar((p) => carga.progreso(p));
  } catch (e) {
    console.error(e);
    carga.mensaje('No fue posible cargar la tienda. Revise su conexión a internet y vuelva a intentarlo.');
    return;
  }
  if (import.meta.env.DEV) (window as any).__mundo = mundo;
  activarDiagnostico(mundo.scene);
  mundo.mostrar(NPC.administrador, false);
  mundo.mostrar(NPC.mercaderista, false);
  await mundo.ver(VISTAS.exterior, 0);
  carga.progreso(1);
  // esperar a que compilen los sombreadores antes de mostrar
  await mundo.scene.whenReadyAsync();
  // personajes y nevera: empiezan a bajar ahora, mientras la persona ve la intro o lee el primer panel
  void mundo.cargarDespues();
  await espera(300);

  const ctx: Contexto = { mundo, ui, progreso };
  ui.montar(
    () => ui.modal({ esperarVoz: false, icono: 'ayuda', kicker: 'Ayuda', titulo: '¿Cómo funciona?', html: ES_PC ? '<p>Lea el <b>panel</b>: allí siempre está lo que debe hacer ahora.</p><p>Toque los objetos de la tienda con el dedo o con el mouse. Arrastre para mirar alrededor y use la rueda para acercarse.</p>' : '<p>Lea el <b>panel</b>: allí siempre está lo que debe hacer ahora.</p><p>Toque los objetos de la tienda con el dedo o con el mouse.</p>', acciones: [{ texto: 'Entendido', icono: 'ok' }] }),
    // Mi progreso: también permite empezar toda la ruta de nuevo, en cualquier momento
    () => ui.modal({ esperarVoz: false, icono: 'lista', kicker: progreso.estado.nombre || 'Participante', titulo: 'Mi progreso', contenido: listaPasos(progreso.estado.paso), acciones: [{ id: 'cerrar', texto: 'Cerrar', icono: 'ok' }, { id: 'nuevo', texto: 'Empezar de nuevo', tipo: 'secundario', icono: 'repetir' }] })
      .then((r) => { if (r === 'nuevo') void confirmarEmpezarDeNuevo(); }),
    () => ui.glosario(GLOSARIO),
    () => {
      // caminar libremente por la tienda; al salir, todo vuelve a como estaba en la actividad
      if (mundo.explorando || document.body.classList.contains('modo-cine')) return;
      mundo.explorar(true);
      ui.explorar(() => mundo.explorar(false), (a, l) => mundo.moverExplorar(a, l));
    },
  );
  ui.alCambiarLado = (d) => mundo.ladoPanel(d);
  ui.alCambiarPanel = (v) => mundo.hayPanel(v);
  ui.alEscuchar = (b) => { mundo.toquesEnPausa = b; };
  ui.pasos(0, TOTAL, MARCA.programa);
  // pista de cámara (solo PC)
  if (ES_PC) setInterval(() => ui.pistaCamara({ visible: mundo.miradaLibre && !document.body.classList.contains('modo-cine') && !!document.querySelector('.panel:not([style*="none"])'), desviado: mundo.desviado, alRecentrar: () => mundo.recentrar() }), 250);

  ui.barraVisible(false);
  await carga.cerrar();
  // Menú de pruebas: tecla P → saltar a la intro, a cualquier paso o al certificado (recarga con ?paso=…)
  let menuAbierto = false;
  window.addEventListener('keydown', async (e) => {
    if (e.key.toLowerCase() !== 'p' || e.ctrlKey || e.metaKey || e.altKey || menuAbierto) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    menuAbierto = true;
    const lista = el('div', { class: 'menu-saltos' });
    let elegir: (v: string) => void = () => {};
    const elegido = new Promise<string>((r) => (elegir = r));
    const opcion = (v: string, num: string, txt: string) => { const b = el('button', { type: 'button', class: 'opcion' }, el('span', { class: 'letra' }, num), el('span', {}, txt)); b.onclick = () => elegir(v); lista.append(b); };
    opcion('intro', '▶', 'Intro (cinemática y conceptos)');
    RUTA.forEach((a, i) => opcion(String(i + 1), String(i + 1), a.titulo));
    opcion('certificado', '★', 'Certificado final');
    const cerrar = ui.modal({ icono: 'mapa', kicker: 'Menú de pruebas · tecla P', titulo: 'Ir a una sección', contenido: lista, acciones: [{ id: 'cancelar', texto: 'Cancelar', tipo: 'secundario' }], ancho: 'ancho' });
    const v = await Promise.race([elegido, cerrar]);
    menuAbierto = false;
    if (v === 'cancelar' || !v) return;
    const u = new URL(location.href); u.searchParams.delete('intro'); u.searchParams.set('paso', v);
    location.href = u.toString();
  });

  // ?paso=4 abre directamente esa actividad; ?paso=intro, la intro; ?paso=certificado, el certificado
  const paramPaso = new URLSearchParams(location.search).get('paso');
  if (paramPaso === 'certificado') { progreso.estado.nombre ||= 'Prueba'; ui.barraVisible(true); await certificado(ctx); return; }
  if (paramPaso === 'intro') {
    await intro(mundo);
    await bienvenida();
    for (let i = progreso.estado.paso; i < RUTA.length; i++) await ejecutarPaso(ctx, i);
    await certificado(ctx);
    return;
  }
  const pasoDev = Number(paramPaso);
  if (pasoDev > 0) {
    progreso.estado.paso = Math.min(RUTA.length, pasoDev - 1); progreso.estado.nombre ||= 'Prueba'; progreso.estado.vioIntro = true;
    ui.barraVisible(true);
    for (let i = progreso.estado.paso; i < RUTA.length; i++) await ejecutarPaso(ctx, i);
    await certificado(ctx);
    return;
  }
  const verIntro = !progreso.estado.vioIntro || new URLSearchParams(location.search).has('intro');
  if (verIntro && !progreso.hayAvance) await intro(mundo);
  else { ui.barraVisible(true); await mundo.ver(VISTAS.entrada, 2600, { curva: 'grua' }); }
  await bienvenida();
  for (let i = progreso.estado.paso; i < RUTA.length; i++) await ejecutarPaso(ctx, i);
  await certificado(ctx);
}

iniciar();
