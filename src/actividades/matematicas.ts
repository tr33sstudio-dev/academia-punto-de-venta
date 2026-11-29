import type { Actividad, Contexto } from './tipos';
import { espera } from './tipos';
import { VISTAS, type P3 } from '../datos/tienda';
import { urlEtiqueta } from '../core/etiquetas';
import { el, boton, aNumero } from '../ui/ui';
import { guiaPasos } from '../ui/pasos';
import { Vector3, type Mesh } from '@babylonjs/core';
import type { Vista } from '../core/mundo';
import { VISTA_ENTREPANO, prepararConteo, reacomodar, seccionesNevera } from './shareNevera';
import { VISTA_WHISKY, prepararPromos } from './whiskyPromo';

interface Ejercicio {
  titulo: string; enunciado: string; imagenes?: string[];
  /** Dónde se plantea el ejercicio (cada uno frente al estand que corresponde). */
  vista: [P3, P3] | Vista; lugar: string;
  tipo: 'numero' | 'opcion';
  respuesta?: number; tolerancia?: number; unidad?: string;
  opciones?: string[]; correcta?: number; explicaciones?: string[];
  solucion: string;
  /** Cómo se resuelve, paso a paso (se muestra en el panel, sin dar el resultado). */
  pasos?: string[];
  /** Ejercicio en la nevera de bebidas: números de conteo y, al final, reacomodar el entrepaño. */
  nevera?: boolean;
  /** Ejercicio en el estand de whisky: etiquetas de promoción para leer y comparar. */
  whisky?: boolean;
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
    pasos: ['Pase el descuento a decimal: <b>15% = 0,15</b> (divida el porcentaje entre 100).', 'Calcule cuánto se descuenta: <b>8.250 × 0,15</b>.', 'Reste ese descuento al precio original: <b>8.250 − (lo que le dio)</b>.', 'Atajo: si descuentan el 15%, el cliente paga el 85%. Haga <b>8.250 × 0,85</b>.'],
    solucion: '<b>Vía larga:</b> 8.250 × 0,15 = 1.237,5 → 8.250 − 1.237,5 = <b>$7.012,50</b><br><b>Vía corta:</b> 8.250 × 0,85 = <b>$7.012,50</b> (pagar el 85%).',
  },
  {
    titulo: 'Precio por unidad de medida (PUM)', vista: VISTAS.arroz, lugar: 'Abarrotes · arroz',
    enunciado: 'El <b>arroz Diana de 500 g</b> cuesta <b>$2.800</b>. ¿Cuánto cuesta <b>cada gramo</b>? Divida el precio entre los gramos.',
    imagenes: [tag('DIANA_Arroz500')], tipo: 'numero', respuesta: 2800 / 500, tolerancia: 0.06, unidad: '$ por gramo',
    pasos: ['Fórmula: <b>PUM = precio ÷ cantidad</b> (gramos, mililitros o unidades).', 'Precio del empaque: <b>$2.800</b>. Cantidad: <b>500 g</b>.', 'En la calculadora: <b>2800 ÷ 500</b>. El resultado es lo que cuesta <b>cada gramo</b>.'],
    solucion: '2.800 ÷ 500 = <b>$5,60 por gramo</b>.',
  },
  {
    titulo: '¿Cuál es más económico?', vista: VISTAS.arroz, lugar: 'Abarrotes · arroz',
    enunciado: 'Compare el PUM de las dos presentaciones de arroz Diana. ¿Cuál le sale <b>más barata por gramo</b> al cliente?',
    imagenes: [tag('DIANA_Arroz500'), tag('DIANA_Arroz1000')], tipo: 'opcion',
    opciones: ['La de 500 g ($2.800)', 'La de 1000 g ($5.200)', 'Cuestan lo mismo por gramo'], correcta: 1,
    explicaciones: ['Esa presentación cuesta $5,60 por gramo.', 'Cuesta $5,20 por gramo: es más barata aunque el precio total sea mayor.', 'No: una cuesta $5,60 y la otra $5,20 por gramo.'],
    pasos: ['Calcule el PUM de cada presentación: <b>precio ÷ gramos</b>.', 'Arroz de 500 g: <b>2.800 ÷ 500</b>.', 'Arroz de 1000 g: <b>5.200 ÷ 1000</b>.', 'Es más económica la que tenga el <b>PUM más bajo</b>, aunque su precio total sea mayor.'],
    solucion: '500 g: $5,60/g · 1000 g: $5,20/g. Por eso <b>se compara el PUM y no solo el precio</b>.',
  },
  {
    titulo: 'Index de precio frente a la competencia', vista: VISTAS.arroz, lugar: 'Abarrotes · arroz',
    enunciado: 'Su producto, el <b>arroz Roa de 1000 g</b>, cuesta <b>$5.800</b>. La competencia, <b>Florhuila 1000 g</b>, cuesta <b>$5.200</b>. Calcule el índice: <span class="caja-formula">(mi precio ÷ precio competencia × 100) − 100</span>',
    imagenes: [tag('ROA_Arroz1000'), tag('FLORHUILA_Arroz1000')], tipo: 'numero', respuesta: (5800 / 5200) * 100 - 100, tolerancia: 0.6, unidad: 'puntos',
    pasos: ['Divida su precio entre el de la competencia: <b>5.800 ÷ 5.200</b>.', 'Multiplique ese resultado por <b>100</b>.', 'Réstele <b>100</b>. Si da positivo, su producto es más caro; si da negativo, más barato; si da 0, está en <b>parity</b>.'],
    solucion: '(5.800 ÷ 5.200 × 100) − 100 = <b>+11,5 puntos</b>. El signo positivo indica que su producto está <b>por encima</b> (más caro) que la competencia. En 0 estaría en <b>parity</b> (mismo precio). Si los gramajes fueran distintos, primero se compara el PUM.',
    despues: (c) => c.append(termometro((5800 / 5200) * 100 - 100)),
  },
  {
    titulo: 'Participación en el lineal (Share of Shelf)', vista: VISTA_ENTREPANO, lugar: 'Nevera de bebidas · gaseosas',
    enunciado: 'Su marca es <b>Big Cola</b>. Mire el entrepaño de abajo de la nevera (gaseosas de 1,5 L): los números le ayudan a contar las caras del frente. Hay <b>33 caras de gaseosas</b> (el Gatorade no cuenta: es bebida hidratante) y <b>2 son de Big Cola</b>. ¿Qué porcentaje del lineal tiene su marca? <span class="caja-formula">caras de mi marca ÷ caras totales de la categoría × 100</span>',
    tipo: 'numero', respuesta: (2 / 33) * 100, tolerancia: 0.1, unidad: '%',
    pasos: ['Cuente solo las caras <b>del frente</b>: las botellas de atrás son el surtido de la misma cara.', 'Cuente las caras de <b>su marca</b> (números en amarillo): <b>2</b>.', 'Cuente las caras de <b>toda la categoría</b>, solo gaseosas: <b>33</b>. El Gatorade (punto gris) es de otra categoría.', 'Divida y multiplique por 100: <b>2 ÷ 33 × 100</b>.'],
    solucion: '2 ÷ 33 × 100 = <b>6,1%</b> del lineal. Es muy poco espacio: ahora va a reacomodar el entrepaño para ganar más caras. (También se puede medir en centímetros de exhibición.)',
    nevera: true,
  },
  {
    titulo: 'Descuento percibido', vista: VISTA_WHISKY, lugar: 'Estand de whisky',
    enunciado: "Mire la etiqueta de <b>Buchanan's Deluxe 12 años</b>: cuesta <b>$180.000</b> y regala <b>una hielera valorada en $54.000</b>. ¿Qué porcentaje de descuento percibe el cliente? <span class=\"caja-formula\">valor del obsequio ÷ valor de la compra regular × 100</span>",
    tipo: 'numero', respuesta: 30, tolerancia: 0.3, unidad: '%',
    pasos: ["Busque en la etiqueta el <b>valor del obsequio</b>: $54.000.", "Busque el <b>precio del whisky</b>: $180.000.", 'Divida y multiplique por 100: <b>54.000 ÷ 180.000 × 100</b>.'],
    solucion: "54.000 ÷ 180.000 × 100 = <b>30%</b> de descuento percibido. Ahora compare las tres etiquetas del estand.",
    whisky: true,
  },
  {
    titulo: 'Atención: ¿se puede comparar?', vista: VISTAS.aceites, lugar: 'Abarrotes · aceites',
    enunciado: 'Le piden comparar el precio del <b>aceite de canola de 1000 ml</b> con el <b>aceite de oliva extra virgen de 1000 ml</b>. ¿Es una comparación correcta para el índice de precio?',
    imagenes: [tag('CANOLA_Aceite1000'), tag('BUGA_Aceite1000')], tipo: 'opcion',
    opciones: ['Sí, los dos son aceite de 1000 ml', 'No, porque no son productos equivalentes: compiten en segmentos distintos'], correcta: 1,
    explicaciones: ['Tienen la misma medida, pero el aceite de oliva extra virgen es otro tipo de producto, con otro precio y otro cliente.', 'Solo se comparan productos equivalentes de la misma categoría, con la misma unidad de medida.'],
    pasos: ['Para el índice de precio, revise que los dos productos sean <b>del mismo tipo</b> (por ejemplo, aceite de canola contra aceite de canola).', 'Que tengan la <b>misma unidad de medida</b> (ml con ml, g con g). Si el tamaño cambia, compare el PUM.', 'Que compitan por <b>el mismo cliente</b>: ese es su competidor directo.'],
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
    if (e.pasos?.length) cont.append(guiaPasos(e.pasos));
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
    let vistaAnterior: [P3, P3] | Vista | null = null;
    // frente a la nevera y al whisky, la góndola de snacks y los clientes del pasillo tapan la vista: se ocultan mientras tanto
    const TAPAN = ['STAND_snacks', 'NPC_Cliente_Enojado', 'NPC_Cliente_Amable', 'NPC_Cliente_Hablador'];
    const antes = TAPAN.map((n) => ctx.mundo.nodo(n)?.isEnabled() ?? true);
    const despejar = (si: boolean) => TAPAN.forEach((n, k) => ctx.mundo.mostrar(n, si ? false : antes[k]));
    try {
      for (let i = 0; i < EJERCICIOS.length; i++) {
        const e = EJERCICIOS[i];
        despejar(!!(e.nevera || e.whisky));
        if (e.vista !== vistaAnterior) { ctx.ui.ocultarPanel(); await ctx.mundo.ver(e.vista, 1900, { curva: vistaAnterior ? 'grua' : 'arco' }); vistaAnterior = e.vista; }
        const quitar = e.imagenes ? await mostrarEtiquetas(ctx, e.imagenes) : null;
        const nevera = e.nevera ? await prepararConteo(ctx) : null;
        const quitarSecciones = e.nevera ? seccionesNevera(ctx) : null;
        const whisky = e.whisky ? await prepararPromos(ctx) : null;
        let p = await ejercicio(ctx, e, i + 1, EJERCICIOS.length);
        if (whisky) { p = (p + await whisky.comparar()) / 2; whisky.quitar(); }
        nevera?.quitar();
        // en la nevera, además del cálculo, se reacomoda el entrepaño (cuenta la mitad del puntaje)
        total += nevera ? (p + await reacomodar(ctx, nevera.cols)) / 2 : p;
        quitarSecciones?.();
        quitar?.();
        await espera(250);
      }
    } finally {
      despejar(false);
    }
    return { puntaje: (total / EJERCICIOS.length) * 100, detalle: `${EJERCICIOS.length} ejercicios` };
  },
};
