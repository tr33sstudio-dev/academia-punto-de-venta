import type { Actividad } from './tipos';
import { esperarToque, espera } from './tipos';
import { VISTAS, type P3 } from '../datos/tienda';
import { el } from '../ui/ui';
import type { Mesh } from '@babylonjs/core';

const TIEMPO = 75;
const NOMBRES = ['Carne molida de res', 'Costilla de res', 'Pierna pernil de pollo', 'Chorizo', 'Chorizo', 'Pierna pernil de pollo'];

/** Paso 7: Cacería de agotados (OSA / OOS). Lugar: neveras de carne. */
export const agotados: Actividad = {
  id: 'agotados',
  titulo: 'Cacería de agotados',
  lugar: 'Neveras de carne',
  icono: 'reloj',
  aprendera: ['Encontrar espacios vacíos (agotados, en inglés out of stock) en la exhibición.', 'Entender que si el producto no está exhibido, para el cliente no existe.', 'Calcular la disponibilidad en el anaquel (OSA).'],
  minutos: 4,
  clave: 'Disponibilidad en el anaquel (OSA) = referencias con producto ÷ referencias revisadas × 100. Si está en bodega pero no exhibido, el cliente no lo puede comprar.',
  async ejecutar({ mundo, ui }) {
    const zonas: Mesh[] = [];
    (mundo.huecos.agotados ?? []).forEach((_, i) => {
      const h = mundo.hueco('agotados', i);
      if (!h) return;
      // la zona cubre el hueco y un poco hacia el pasillo, para que sea fácil de tocar
      zonas.push(mundo.zonaTocable(`agotado_${i}`, [h.centro[0] - 0.05, h.centro[1], h.centro[2] + 0.06], [h.tam[0] + 0.14, h.tam[1] + 0.05, 0.22], { hueco: zonas.length }));
    });

    await mundo.ver(VISTAS.carnes, 1800, { curva: 'grua' });
    let restante = TIEMPO, fallos = 0, pistas = 0;
    const encontrados = new Set<number>();
    const marcas: { dispose(): void }[] = [];
    ui.panel({
      icono: 'reloj',
      titulo: `Encuentre los ${zonas.length} espacios vacíos`,
      texto: `Las <b>neveras de carne</b> son un producto de destino: el cliente viene a buscarlas… y hoy hay <b>${zonas.length} agotados</b>. Busque las bandejas que faltan en la fila del frente y <b>tóquelas</b> antes de que se acabe el tiempo.`,
    });
    ui.tarea('Toque los huecos donde falta una bandeja. Use «Ver» para revisar cada puerta', 'reloj');
    const v = (y: number) => ({ ojo: [-7.2, y, 1.45] as P3, obj: [-5.8, y, 1.35] as P3, fov: 1.08 });
    const quitarSecciones = ui.secciones([
      { nombre: 'Toda la nevera', ir: () => mundo.ver(VISTAS.carnes, 1100, { curva: 'arco' }) },
      { nombre: 'Puerta 1', ir: () => mundo.ver(v(58.32), 1100, { curva: 'arco' }) },
      { nombre: 'Puerta 2', ir: () => mundo.ver(v(57.26), 1100, { curva: 'arco' }) },
      { nombre: 'Puerta 3', ir: () => mundo.ver(v(56.2), 1100, { curva: 'arco' }) },
      { nombre: 'Puerta 4', ir: () => mundo.ver(v(55.13), 1100, { curva: 'arco' }) },
    ]);
    const actualizar = () => ui.estado(`Tiempo: ${Math.floor(restante / 60)}:${String(restante % 60).padStart(2, '0')}`, `${encontrados.size} de ${zonas.length}`);
    actualizar();
    let finTiempo: () => void = () => {};
    const porTiempo = new Promise<'tiempo'>((r) => (finTiempo = () => r('tiempo')));
    const reloj = setInterval(() => { restante = Math.max(0, restante - 1); actualizar(); if (restante === 0) finTiempo(); }, 1000);
    ui.ayuda(() => {
      const i = zonas.findIndex((_, j) => !encontrados.has(j)); if (i < 0) return;
      pistas++; const m = mundo.resaltar([zonas[i]], 'guia', 'Mire aquí'); setTimeout(() => m.dispose(), 3500);
    });
    while (encontrados.size < zonas.length) {
      const t = await Promise.race([esperarToque({ mundo }), porTiempo]);
      if (t === 'tiempo') break;
      if (!t) continue;
      if (t.dato.hueco !== undefined && !encontrados.has(t.dato.hueco)) {
        encontrados.add(t.dato.hueco);
        zonas[t.dato.hueco].isPickable = false;
        marcas.push(mundo.resaltar([zonas[t.dato.hueco]], 'ok'));
        ui.aviso('ok', 'Agotado encontrado', ` Falta: ${NOMBRES[t.dato.hueco] ?? 'producto'}.`, 2600);
        actualizar();
      }
    }
    clearInterval(reloj);
    quitarSecciones();
    mundo.alTocar = null;
    ui.tarea(null);
    const hallados = encontrados.size;
    if (hallados < zonas.length) {
      zonas.forEach((z, j) => { if (!encontrados.has(j)) marcas.push(mundo.resaltar([z], 'error')); });
      ui.aviso('info', 'Se acabó el tiempo', ` Encontró ${hallados} de ${zonas.length}. Los que faltaban están en rojo.`, 6000);
    } else ui.aviso('ok', '¡Encontró todos los agotados!', ` Le sobraron ${restante} segundos.`, 3500);
    await espera(1400);
    await mundo.ver(VISTAS.carnes, 1200, { curva: 'arco' });

    // Preguntas de cierre
    const cont = el('div', {});
    ui.panel({
      icono: 'reloj', etiqueta: 'Pregunta 1 de 2', titulo: '¿Está disponible para el cliente?',
      texto: 'La bodega informa que <b>2 de estos productos sí tienen unidades guardadas</b>, pero no están exhibidos. Para el cliente, ¿están disponibles?',
      extra: cont,
    });
    const r1 = await ui.opciones(cont, ['Sí, porque hay unidades en la bodega', 'No: si no está exhibido, el cliente no lo puede comprar (es un agotado u OOS)'], 1,
      ['El cliente no entra a la bodega: si no lo ve, no lo compra.', 'Por eso el mercaderista debe surtir desde la bodega de inmediato.']);
    const cont2 = el('div', {});
    ui.panel({
      icono: 'porcentaje', etiqueta: 'Pregunta 2 de 2', titulo: 'Calcule la disponibilidad (OSA)',
      texto: 'En el reporte de la tienda se revisaron <b>20 referencias</b> y <b>5 no tenían producto exhibido</b>. ¿Cuál es la disponibilidad en el anaquel?<span class="caja-formula">referencias con producto ÷ referencias revisadas × 100</span>',
      extra: cont2,
    });
    const r2 = await ui.opciones(cont2, ['25%', '75%', '80%'], 1,
      ['Ese es el porcentaje de agotados (OOS), no el de disponibilidad.', '20 − 5 = 15 con producto. 15 ÷ 20 × 100 = 75%.', 'Revise: con producto quedan 15 de 20.']);
    marcas.forEach((m) => m.dispose()); zonas.forEach((z) => z.dispose());
    const puntaje = (hallados / Math.max(1, zonas.length)) * 60 + (r1.errores === 0 ? 20 : 8) + (r2.errores === 0 ? 20 : 8) - fallos * 3 - pistas * 4;
    return { puntaje, detalle: `${hallados} de ${zonas.length} agotados encontrados` };
  },
};
