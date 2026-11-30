import type { Actividad } from './tipos';
import { esperarToque, espera } from './tipos';
import { VISTAS, type P3 } from '../datos/tienda';
import { el, boton, aNumero } from '../ui/ui';
import { guiaPasos } from '../ui/pasos';
import type { Mesh } from '@babylonjs/core';

const TIEMPO = 90;
/** Reporte de la tienda: 20 referencias de las neveras de carne. */
const REFERENCIAS = [
  'Bistec de res', 'Costilla de res', 'Pechuga de pollo', 'Chorizo santarrosano', 'Carne molida de res',
  'Chuleta de cerdo', 'Pierna pernil de pollo', 'Carne molida mixta', 'Lomo de res', 'Muslo de pollo',
  'Costilla de cerdo', 'Alas de pollo', 'Morrillo de res', 'Tocineta', 'Salchicha ranchera',
  'Carne para asar', 'Pollo entero', 'Lomo de cerdo', 'Hígado de res', 'Chorizo antioqueño',
];
/** Referencia que corresponde a cada hueco de la nevera (en el orden de escena.json). */
const HUECO_A_REF = [4, 1, 6, 3, 9];

/** Paso 7: Cacería de agotados (OSA / OOS). Lugar: neveras de carne. */
export const agotados: Actividad = {
  id: 'agotados',
  titulo: 'Cacería de agotados',
  lugar: 'Neveras de carne',
  icono: 'reloj',
  aprendera: ['Encontrar espacios vacíos (agotados, en inglés out of stock) en la exhibición.', 'Entender que si el producto no está exhibido, para el cliente no existe.', 'Calcular la disponibilidad en el anaquel (OSA) con el reporte de referencias.'],
  minutos: 5,
  clave: 'Disponibilidad en el anaquel (OSA) = referencias con producto ÷ referencias revisadas × 100. Si está en bodega pero no exhibido, el cliente no lo puede comprar.',
  async ejecutar({ mundo, ui }) {
    const zonas: Mesh[] = [];
    (mundo.huecos.agotados ?? []).slice(0, HUECO_A_REF.length).forEach((_, i) => {
      const h = mundo.hueco('agotados', i);
      if (!h) return;
      // la zona cubre el hueco y un poco hacia el pasillo, para que sea fácil de tocar
      zonas.push(mundo.zonaTocable(`agotado_${i}`, [h.centro[0] - 0.05, h.centro[1], h.centro[2] + 0.06], [h.tam[0] + 0.14, h.tam[1] + 0.05, 0.22], { hueco: zonas.length }));
    });

    // Reporte de referencias (al costado, en el panel): se va marcando lo que no está exhibido
    const estado: ('?' | 'sin' | 'ok' | 'perdida')[] = REFERENCIAS.map(() => '?');
    const reporte = el('ol', { class: 'reporte' });
    const pintarReporte = () => reporte.replaceChildren(...REFERENCIAS.map((r, i) => el('li', { class: `reporte__item reporte__item--${estado[i]}` },
      el('span', { class: 'reporte__n' }, String(i + 1)), el('span', { class: 'reporte__nombre' }, r),
      el('span', { class: 'reporte__estado' }, estado[i] === 'sin' ? 'Sin exhibir' : estado[i] === 'perdida' ? 'Sin exhibir' : estado[i] === 'ok' ? 'Exhibida' : 'Revisar'))));
    pintarReporte();
    const cajaReporte = () => el('div', { class: 'reporte-caja' }, el('p', { class: 'referencia__titulo' }, 'Reporte · 20 referencias revisadas'), reporte);

    await mundo.ver(VISTAS.carnes, 1800, { curva: 'grua' });
    let restante = TIEMPO, pistas = 0;
    const encontrados = new Set<number>();
    const marcas: { dispose(): void }[] = [];
    ui.panel({
      icono: 'reloj',
      titulo: 'Revise el reporte en la nevera',
      texto: 'Este es el <b>reporte de la tienda</b>: 20 referencias de carne que deben estar exhibidas. Algunas <b>no tienen producto</b> en la nevera. Busque los <b>espacios vacíos</b> y <b>tóquelos</b>: en el reporte se marca qué referencia falta.',
      extra: cajaReporte(),
    });
    ui.tarea('Toque los espacios vacíos de la nevera. Use «Ver» para revisar cada puerta', 'reloj');
    const v = (y: number) => ({ ojo: [-7.2, y, 1.45] as P3, obj: [-5.8, y, 1.35] as P3, fov: 1.08 });
    const quitarSecciones = ui.secciones([
      { nombre: 'Toda la nevera', ir: () => mundo.ver(VISTAS.carnes, 1100, { curva: 'arco' }) },
      { nombre: 'Puerta 1', ir: () => mundo.ver(v(58.32), 1100, { curva: 'arco' }) },
      { nombre: 'Puerta 2', ir: () => mundo.ver(v(57.26), 1100, { curva: 'arco' }) },
      { nombre: 'Puerta 3', ir: () => mundo.ver(v(56.2), 1100, { curva: 'arco' }) },
      { nombre: 'Puerta 4', ir: () => mundo.ver(v(55.13), 1100, { curva: 'arco' }) },
    ]);
    const actualizar = () => ui.estado(`Tiempo: ${Math.floor(restante / 60)}:${String(restante % 60).padStart(2, '0')}`, `${encontrados.size} sin exhibir`);
    actualizar();
    let finTiempo: () => void = () => {};
    const porTiempo = new Promise<'tiempo'>((r) => (finTiempo = () => r('tiempo')));
    // el tiempo corre cuando la narradora termina de explicar (la primera vez)
    await ui.listo();
    const reloj = setInterval(() => { restante = Math.max(0, restante - 1); actualizar(); if (restante === 0) finTiempo(); }, 1000);
    ui.ayuda(() => {
      const i = zonas.findIndex((_, j) => !encontrados.has(j)); if (i < 0) return;
      pistas++; const m = mundo.resaltar([zonas[i]], 'guia', 'Mire aquí'); setTimeout(() => m.dispose(), 3500);
    });
    while (encontrados.size < zonas.length) {
      const t = await Promise.race([esperarToque({ mundo }), porTiempo]);
      if (t === 'tiempo') break;
      if (!t) continue;
      const h = t.dato.hueco as number | undefined;
      if (h !== undefined && !encontrados.has(h)) {
        encontrados.add(h);
        zonas[h].isPickable = false;
        const ref = HUECO_A_REF[h];
        estado[ref] = 'sin'; pintarReporte();
        reporte.children[ref]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        marcas.push(mundo.resaltar([zonas[h]], 'ok', REFERENCIAS[ref]));
        ui.aviso('ok', 'Referencia sin exhibir', ` ${REFERENCIAS[ref]}: quedó marcada en el reporte.`, 2600, ['Referencia sin exhibir.', REFERENCIAS[ref]]);
        actualizar();
      }
    }
    clearInterval(reloj);
    quitarSecciones();
    mundo.alTocar = null;
    ui.tarea(null);
    const hallados = encontrados.size;
    // el resto del reporte: las que no encontró quedan marcadas; las demás sí están exhibidas
    zonas.forEach((z, j) => { if (!encontrados.has(j)) { estado[HUECO_A_REF[j]] = 'perdida'; marcas.push(mundo.resaltar([z], 'error')); } });
    REFERENCIAS.forEach((_, i) => { if (estado[i] === '?') estado[i] = 'ok'; });
    pintarReporte();
    if (hallados < zonas.length) ui.aviso('info', 'Se acabó el tiempo', ` Encontró ${hallados} de ${zonas.length}. Las que faltaban están en rojo.`, 6000, ['Se acabó el tiempo.', 'Las que faltaban están en rojo.']);
    else ui.aviso('ok', '¡Revisó todo el reporte!', ` Le sobraron ${restante} segundos.`, 3500, ['¡Revisó todo el reporte!']);
    await espera(1400);
    await mundo.ver(VISTAS.carnes, 1200, { curva: 'arco' });

    // Pregunta 1: bodega
    const cont = el('div', {});
    ui.panel({
      icono: 'reloj', etiqueta: 'Pregunta 1 de 2', titulo: '¿Está disponible para el cliente?',
      texto: 'La bodega informa que <b>2 de estos productos sí tienen unidades guardadas</b>, pero no están exhibidos. Para el cliente, ¿están disponibles?',
      extra: cont,
    });
    const r1 = await ui.opciones(cont, ['Sí, porque hay unidades en la bodega', 'No: si no está exhibido, el cliente no lo puede comprar (es un agotado u OOS)'], 1,
      ['El cliente no entra a la bodega: si no lo ve, no lo compra.', 'Por eso el mercaderista debe surtir desde la bodega de inmediato.']);

    // Pregunta 2: disponibilidad con los datos del reporte
    const intentos = await new Promise<number>((resolver) => {
      let n = 0;
      const input = el('input', { type: 'text', inputmode: 'decimal', 'aria-label': 'Su respuesta', placeholder: 'Su respuesta' }) as HTMLInputElement;
      const cont2 = el('div', {},
        cajaReporte(),
        guiaPasos(['Cuente en el reporte las referencias <b>sin exhibir</b> (en rojo): son <b>5</b>.', 'Referencias con producto: <b>20 − 5</b>.', 'Divida las referencias con producto entre las revisadas y multiplique por 100: <b>15 ÷ 20 × 100</b>.']),
        el('div', { class: 'respuesta' }, input, boton({ texto: 'Calculadora', tipo: 'secundario', icono: 'calc', alHacer: () => ui.calculadora((x) => { input.value = x; input.focus(); }) })),
        el('p', { class: 'nota' }, 'Respuesta en %.'));
      const comprobar = () => {
        const x = aNumero(input.value);
        if (Number.isNaN(x)) { ui.aviso('info', 'Escriba un número', ' Puede usar la calculadora.'); return; }
        n++;
        if (Math.abs(x - 75) <= 0.3) { ui.aviso('ok', '¡Correcto!', ' 15 ÷ 20 × 100 = 75% de disponibilidad.'); fin(); }
        else if (Math.abs(x - 25) <= 0.3) ui.aviso('error', 'Ese es el porcentaje de agotados', ' 25% es lo que NO está exhibido (OOS). Calcule las que sí tienen producto.');
        else if (n < 2) ui.aviso('error', 'Revise su cálculo', ' Primero reste las 5 sin exhibir de las 20 revisadas.');
        else { ui.aviso('info', 'Veamos la solución', ' 20 − 5 = 15 con producto. 15 ÷ 20 × 100 = 75%.'); fin(); }
      };
      const fin = () => { ui.cerrarCalculadora(); resolver(n); };
      input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') comprobar(); });
      ui.panel({
        icono: 'porcentaje', etiqueta: 'Pregunta 2 de 2', titulo: 'Calcule la disponibilidad (OSA)',
        texto: 'Según su reporte, se revisaron <b>20 referencias</b> y <b>5 no tenían producto exhibido</b>. ¿Cuál es la disponibilidad en el anaquel? <span class="caja-formula">referencias con producto ÷ referencias revisadas × 100</span>',
        extra: cont2,
        acciones: [{ texto: 'Comprobar respuesta', icono: 'ok', alHacer: comprobar }],
      });
      ui.tarea('Calcule la disponibilidad con el reporte y toque «Comprobar»', 'calc');
    });
    ui.tarea(null);
    marcas.forEach((m) => m.dispose()); zonas.forEach((z) => z.dispose());
    const puntaje = (hallados / Math.max(1, zonas.length)) * 60 + (r1.errores === 0 ? 20 : 8) + (intentos === 1 ? 20 : intentos === 2 ? 12 : 5) - pistas * 4;
    return { puntaje, detalle: `${hallados} de ${zonas.length} referencias sin exhibir encontradas` };
  },
};
