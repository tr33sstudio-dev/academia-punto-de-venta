import type { Actividad, Contexto } from './tipos';
import { espera } from './tipos';
import { VISTAS, type P3 } from '../datos/tienda';
import { urlEtiqueta } from '../core/etiquetas';
import { el, boton, aNumero } from '../ui/ui';
import { Vector3, type Mesh } from '@babylonjs/core';

interface Ejercicio {
  titulo: string; enunciado: string; imagenes?: string[];
  /** Dónde se plantea el ejercicio (cada uno frente al estand que corresponde). */
  vista: [P3, P3]; lugar: string;
  tipo: 'numero' | 'opcion';
  respuesta?: number; tolerancia?: number; unidad?: string;
  opciones?: string[]; correcta?: number; explicaciones?: string[];
  solucion: string;
  despues?: (cont: HTMLElement) => void;
}

const termometro = (valor: number) => el('div', {},
  el('div', { class: 'termometro' }, el('div', { class: 'marca', style: `left:${Math.max(0, Math.min(100, 50 + valor * 2.5))}%` }, el('span', {}, `${valor.toFixed(1).replace('.', ',')}`))),
  el('div', { class: 'termometro__eje' }, el('span', {}, 'Más barato (−20)'), el('span', {}, 'Igual (0)'), el('span', {}, 'Más caro (+20)')));

const tag = (sku: string) => urlEtiqueta({ sku });

const EJERCICIOS: Ejercicio[] = [
  {
    titulo: 'Precio final de venta', vista: VISTAS.despensa, lugar: 'La despensa · lácteos',
    enunciado: 'El <b>yogur bebible La Colina de 1000 ml</b> cuesta <b>$8.250</b> y hoy tiene <b>15% de descuento</b>. ¿Cuánto paga el cliente en la caja? <span class="caja-formula">precio original − (precio original × descuento)</span>',
    imagenes: [tag('COLINA_Yogur1000')], tipo: 'numero', respuesta: 7012.5, tolerancia: 1, unidad: '$',
    solucion: '<b>Vía larga:</b> 8.250 × 0,15 = 1.237,5 → 8.250 − 1.237,5 = <b>$7.012,50</b><br><b>Vía corta:</b> 8.250 × 0,85 = <b>$7.012,50</b> (pagar el 85%).',
  },
  {
    titulo: 'Precio por unidad de medida (PUM)', vista: VISTAS.arroz, lugar: 'Abarrotes · arroz',
    enunciado: 'El <b>arroz Diana de 500 g</b> cuesta <b>$2.800</b>. ¿Cuánto cuesta <b>cada gramo</b>? Divida el precio entre los gramos.',
    imagenes: [tag('DIANA_Arroz500')], tipo: 'numero', respuesta: 2800 / 500, tolerancia: 0.06, unidad: '$ por gramo',
    solucion: '2.800 ÷ 500 = <b>$5,60 por gramo</b>.',
  },
  {
    titulo: '¿Cuál es más económico?', vista: VISTAS.arroz, lugar: 'Abarrotes · arroz',
    enunciado: 'Compare el PUM de las dos presentaciones de arroz Diana. ¿Cuál le sale <b>más barata por gramo</b> al cliente?',
    imagenes: [tag('DIANA_Arroz500'), tag('DIANA_Arroz1000')], tipo: 'opcion',
    opciones: ['La de 500 g ($2.800)', 'La de 1000 g ($5.200)', 'Cuestan lo mismo por gramo'], correcta: 1,
    explicaciones: ['Esa presentación cuesta $5,60 por gramo.', 'Cuesta $5,20 por gramo: es más barata aunque el precio total sea mayor.', 'No: una cuesta $5,60 y la otra $5,20 por gramo.'],
    solucion: '500 g: $5,60/g · 1000 g: $5,20/g. Por eso <b>se compara el PUM y no solo el precio</b>.',
  },
  {
    titulo: 'Index de precio frente a la competencia', vista: VISTAS.arroz, lugar: 'Abarrotes · arroz',
    enunciado: 'Su producto, el <b>arroz Roa de 1000 g</b>, cuesta <b>$5.800</b>. La competencia, <b>Florhuila 1000 g</b>, cuesta <b>$5.200</b>. Calcule el índice: <span class="caja-formula">(mi precio ÷ precio competencia × 100) − 100</span>',
    imagenes: [tag('ROA_Arroz1000'), tag('FLORHUILA_Arroz1000')], tipo: 'numero', respuesta: (5800 / 5200) * 100 - 100, tolerancia: 0.6, unidad: 'puntos',
    solucion: '(5.800 ÷ 5.200 × 100) − 100 = <b>+11,5 puntos</b>. El signo positivo indica que su producto está <b>por encima</b> (más caro) que la competencia. En 0 estaría en <b>parity</b> (mismo precio). Si los gramajes fueran distintos, primero se compara el PUM.',
    despues: (c) => c.append(termometro((5800 / 5200) * 100 - 100)),
  },
  {
    titulo: 'Participación en el lineal (Share of Shelf)', vista: VISTAS.neveras, lugar: 'Nevera de bebidas y helados',
    enunciado: 'En esta nevera, la categoría de gaseosas tiene <b>40 caras</b> en total. Su marca tiene <b>10 caras</b>. ¿Qué porcentaje del espacio ocupa su marca? <span class="caja-formula">caras de mi marca ÷ caras totales de la categoría × 100</span>',
    tipo: 'numero', respuesta: 25, tolerancia: 0.4, unidad: '%',
    solucion: '10 ÷ 40 × 100 = <b>25%</b> del lineal. También se puede medir en centímetros de exhibición.',
  },
  {
    titulo: 'Descuento percibido', vista: VISTAS.whisky, lugar: 'Estand de whisky',
    enunciado: 'Una promoción dice: «Lleve este whisky de <b>$34.000</b> y reciba un obsequio de <b>$15.000</b>». ¿Qué porcentaje de descuento percibe el cliente? <span class="caja-formula">valor del obsequio ÷ valor de la compra regular × 100</span>',
    tipo: 'numero', respuesta: (15000 / 34000) * 100, tolerancia: 0.6, unidad: '%',
    solucion: '15.000 ÷ 34.000 × 100 = <b>44,12%</b> de descuento percibido.',
  },
  {
    titulo: 'Atención: ¿se puede comparar?', vista: VISTAS.aceites, lugar: 'Abarrotes · aceites',
    enunciado: 'Le piden comparar el precio del <b>aceite de canola de 1000 ml</b> con el <b>aceite de oliva extra virgen de 1000 ml</b>. ¿Es una comparación correcta para el índice de precio?',
    imagenes: [tag('CANOLA_Aceite1000'), tag('BUGA_Aceite1000')], tipo: 'opcion',
    opciones: ['Sí, los dos son aceite de 1000 ml', 'No, porque no son productos equivalentes: compiten en segmentos distintos'], correcta: 1,
    explicaciones: ['Tienen la misma medida, pero el aceite de oliva extra virgen es otro tipo de producto, con otro precio y otro cliente.', 'Solo se comparan productos equivalentes de la misma categoría, con la misma unidad de medida.'],
    solucion: 'El índice de precio se calcula contra el <b>competidor directo</b>: productos <b>equivalentes</b>, con la <b>misma unidad</b>.',
  },
];

/** Etiquetas en 3D que vuelan hasta quedar frente a la cámara, en el espacio libre junto al panel. */
async function mostrarEtiquetas(ctx: Contexto, urls: string[]): Promise<() => void> {
  const { mundo } = ctx;
  const q = mundo.mirandoCamara();
  const tarjetas: Mesh[] = [];
  // con la lente descentrada, el eje de la cámara ya cae en el centro del espacio libre
  const x = 0;
  urls.forEach((u, i) => {
    const t = mundo.tarjeta(`etq_mat_${i}`, u, 0.25, 0.125);
    t.rotationQuaternion = q.clone();
    const y = urls.length === 1 ? 0.06 : 0.15 - i * 0.145;
    const fin = mundo.delanteCamara(0.75, x, y);
    t.position = fin.add(mundo.cam.getDirection(Vector3.Up()).scale(-0.7));
    t.scaling.setAll(0.6);
    tarjetas.push(t);
    mundo.mover(t, { p: fin, esc: 1 }, 800 + i * 160, 'salida');
  });
  await espera(500);
  return () => tarjetas.forEach((t) => mundo.mover(t, { p: t.position.add(mundo.cam.getDirection(Vector3.Up()).scale(0.7)), esc: 0.5 }, 450, 'entrada').then(() => t.dispose()));
}

function ejercicio(ctx: Contexto, e: Ejercicio, n: number, total: number): Promise<number> {
  const { ui } = ctx;
  return new Promise((resolver) => {
    let intentos = 0;
    const cont = el('div', {});
    const terminar = (puntos: number) => {
      ui.cerrarCalculadora();
      ui.tarea('Lea la solución y toque «Siguiente»', 'flecha');
      const sol = el('div', { class: 'caja-explica', html: e.solucion });
      cont.replaceChildren(sol);
      e.despues?.(cont);
      ui.acciones([{ texto: n < total ? 'Siguiente ejercicio' : 'Terminar', icono: 'flecha', alHacer: () => resolver(puntos) }]);
    };
    const etiqueta = `Ejercicio ${n} de ${total} · ${e.lugar}`;
    if (e.tipo === 'numero') {
      const input = el('input', { type: 'text', inputmode: 'decimal', 'aria-label': 'Su respuesta', placeholder: 'Su respuesta' }) as HTMLInputElement;
      const comprobar = () => {
        const v = aNumero(input.value);
        if (Number.isNaN(v)) { ui.aviso('info', 'Escriba un número', ' Puede usar la calculadora.'); return; }
        intentos++;
        if (Math.abs(v - e.respuesta!) <= e.tolerancia!) { ui.aviso('ok', '¡Correcto!'); terminar(intentos === 1 ? 1 : 0.6); }
        else if (intentos < 2) ui.aviso('error', 'Revise su cálculo', ' Lea de nuevo el enunciado y use la calculadora. Tiene otro intento.');
        else { ui.aviso('info', 'Veamos la solución', ' Lea con calma cómo se resuelve.'); terminar(0.2); }
      };
      input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') comprobar(); });
      cont.append(
        el('div', { class: 'respuesta' }, input, boton({ texto: 'Calculadora', tipo: 'secundario', icono: 'calc', alHacer: () => ui.calculadora((v) => { input.value = v; input.focus(); }) })),
        el('p', { class: 'nota' }, `Respuesta en ${e.unidad}. Puede usar coma o punto para los decimales.`));
      ui.panel({ icono: 'calc', etiqueta, titulo: e.titulo, texto: e.enunciado, extra: cont, acciones: [{ texto: 'Comprobar respuesta', icono: 'ok', alHacer: comprobar }] });
      ui.tarea('Calcule, escriba su respuesta y toque «Comprobar»', 'calc');
    } else {
      ui.panel({ icono: 'calc', etiqueta, titulo: e.titulo, texto: e.enunciado, extra: cont });
      ui.tarea('Elija la respuesta correcta en el panel', 'calc');
      ui.opciones(cont, e.opciones!, e.correcta!, e.explicaciones).then(({ errores }) => terminar(errores === 0 ? 1 : 0.5));
    }
    ui.ayuda(() => ui.aviso('info', 'Pista', e.tipo === 'numero' ? ' Abra la calculadora, escriba la operación del recuadro y toque «=». Luego toque «Usar este resultado».' : ' Piense qué le conviene más al cliente y lea cada opción con calma.', 7000));
  });
}

/** Paso 6: Matemáticas en el punto de venta (despensa, arroz, nevera de bebidas, whisky y aceites). */
export const matematicas: Actividad = {
  id: 'matematicas',
  titulo: 'Matemáticas en el punto de venta',
  lugar: 'Despensa, abarrotes, neveras y whisky',
  icono: 'calc',
  aprendera: ['Calcular el precio final con descuento, el PUM y el index de precio (parity, por encima o por debajo).', 'Calcular la participación en el lineal (Share of Shelf) y el descuento percibido.', 'Saber cuándo dos productos se pueden comparar.'],
  minutos: 8,
  clave: 'Los números le ayudan a defender su marca: con datos claros, el administrador le escucha y el cliente decide mejor.',
  async ejecutar(ctx) {
    let total = 0;
    let vistaAnterior: [P3, P3] | null = null;
    for (let i = 0; i < EJERCICIOS.length; i++) {
      const e = EJERCICIOS[i];
      if (e.vista !== vistaAnterior) { ctx.ui.ocultarPanel(); await ctx.mundo.ver(e.vista, 1900, { curva: vistaAnterior ? 'grua' : 'arco' }); vistaAnterior = e.vista; }
      const quitar = e.imagenes ? await mostrarEtiquetas(ctx, e.imagenes) : null;
      total += await ejercicio(ctx, e, i + 1, EJERCICIOS.length);
      quitar?.();
      await espera(250);
    }
    return { puntaje: (total / EJERCICIOS.length) * 100, detalle: `${EJERCICIOS.length} ejercicios` };
  },
};
