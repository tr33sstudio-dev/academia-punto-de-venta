// Descuento percibido en el estand de whisky: tres etiquetas de promoción («habladores») sobre productos reales.
// La persona las busca y las lee, calcula el descuento de una y luego compara cuál conviene más.
import type { Contexto } from './tipos';
import type { Vista } from '../core/mundo';
import type { P3 } from '../datos/tienda';
import { el } from '../ui/ui';
import { guiaPasos } from '../ui/pasos';

interface Promo { id: string; nombre: string; precio: number; obsequio: string; valor: number; p: P3; x: number }
const pesos = (n: number) => '$' + n.toLocaleString('es-CO');
const pct = (p: Promo) => (p.valor / p.precio) * 100;

/** Promociones (x, y, z de Blender: borde de la repisa, debajo de las botellas). Vistas desde el pasillo, de izquierda a derecha. */
export const PROMOS: Promo[] = [
  { id: 'chivas', nombre: 'Chivas Regal 12 años', precio: 150000, obsequio: '2 vasos de vidrio', valor: 40000, p: [-20.4, 46.36, 0.44], x: -20.4 },
  { id: 'buchanans', nombre: "Buchanan's Deluxe 12 años", precio: 180000, obsequio: 'una hielera', valor: 54000, p: [-22.56, 46.36, 0.84], x: -22.56 },
  { id: 'grants', nombre: "Grant's", precio: 70000, obsequio: 'un termo', valor: 24500, p: [-23.64, 46.36, 0.84], x: -23.64 },
];
export const VISTA_WHISKY: Vista = { ojo: [-22.0, 50.5, 1.3], obj: [-22.0, 46.1, 1.0], fov: 0.92 };

const tarjeta = (p: Promo, grande = false) => {
  const d = el('div', { class: `promo${grande ? ' promo--grande' : ''}` });
  d.innerHTML = `<span class="promo__cinta">Promoción</span><b class="promo__nombre">${p.nombre}</b><span class="promo__precio">${pesos(p.precio)}</span><span class="promo__regalo">Reciba gratis ${p.obsequio}<br><small>valorado en ${pesos(p.valor)}</small></span>`;
  return d;
};

/**
 * Muestra las etiquetas en el estand y espera a que la persona las toque todas.
 * Devuelve cómo quitarlas y la pregunta de comparación (para después del cálculo).
 */
export async function prepararPromos(ctx: Contexto): Promise<{ quitar: () => void; comparar: () => Promise<number> }> {
  const { mundo, ui } = ctx;
  const vistas = new Set<string>();
  const revisadas = el('div', { class: 'promos-vistas' });
  let avisar: () => void = () => {};
  const quitarTags = PROMOS.map((p) => {
    const t = tarjeta(p);
    t.classList.add('promo--tocable');
    t.setAttribute('role', 'button'); t.tabIndex = 0;
    const tocar = () => {
      t.classList.add('promo--vista');
      if (!vistas.has(p.id)) { vistas.add(p.id); revisadas.append(tarjeta(p, true)); avisar(); }
      void mundo.ver({ ojo: [p.x, 47.55, p.p[2] + 0.35], obj: [p.x, 46.1, p.p[2] + 0.12], fov: 0.8 }, 800, { curva: 'recta' });
    };
    t.onclick = tocar; t.onkeydown = (e) => { if (e.key === 'Enter') tocar(); };
    return mundo.anclar(el('div', { class: 'promo-ancla' }, t), p.p);
  });
  const quitarSecciones = ui.secciones([
    { nombre: 'Todo el estand', ir: () => void mundo.ver(VISTA_WHISKY, 900, { curva: 'recta' }) },
    ...PROMOS.map((p) => ({ nombre: p.nombre.split(' ')[0], ir: () => void mundo.ver({ ojo: [p.x, 47.9, 1.25], obj: [p.x, 46.1, 1.05], fov: 0.9 }, 900, { curva: 'recta' }) })),
  ]);
  await new Promise<void>((fin) => {
    const pintar = () => ui.estado('Etiquetas revisadas', `${vistas.size} de ${PROMOS.length}`);
    avisar = () => {
      pintar();
      if (vistas.size === PROMOS.length) {
        ui.tarea(null);
        ui.acciones([{ texto: 'Ya las revisé, a calcular', icono: 'flecha', alHacer: () => fin() }]);
      }
    };
    ui.panel({
      icono: 'etiqueta', etiqueta: 'Estand de whisky · promociones', titulo: 'Busque las etiquetas de promoción',
      texto: 'Un cliente quiere comprar whisky y le pregunta qué promoción le conviene más. En el estand hay <b>3 etiquetas de promoción</b> con un obsequio. <b>Tóquelas</b> para leerlas de cerca: cada una dice el precio y cuánto vale el regalo.',
      extra: revisadas,
    });
    pintar();
    ui.tarea('Toque las 3 etiquetas amarillas de promoción en el estand', 'etiqueta');
    ui.ayuda(() => ui.aviso('info', 'Pista', ' Las etiquetas amarillas están en el borde de las repisas, debajo de las botellas. Use los botones «Ver» para acercarse.', 6000));
  });
  await mundo.ver(VISTA_WHISKY, 900, { curva: 'recta' });

  const comparar = async () => {
    const cont = el('div', {},
      guiaPasos(['Calcule el descuento percibido de cada etiqueta: <b>valor del obsequio ÷ precio × 100</b>.', "Chivas: <b>40.000 ÷ 150.000 × 100</b>. Buchanan's: ya lo calculó. Grant's: <b>24.500 ÷ 70.000 × 100</b>.", 'Gana el porcentaje más alto, aunque el regalo valga menos en pesos.']));
    ui.panel({
      icono: 'porcentaje', etiqueta: 'Estand de whisky · comparar', titulo: '¿Cuál promoción conviene más?',
      texto: 'Compare las <b>3 etiquetas</b>. ¿Cuál le da al cliente el <b>mayor descuento percibido</b>?',
      extra: cont,
    });
    ui.tarea('Compare las etiquetas y elija la promoción con mayor descuento', 'porcentaje');
    const opciones = PROMOS.map((p) => `${p.nombre}: obsequio de ${pesos(p.valor)}`);
    const correcta = PROMOS.reduce((m, p, i) => (pct(p) > pct(PROMOS[m]) ? i : m), 0);
    const r = await ui.opciones(cont, opciones, correcta, [
      'Es un 26,7%: el regalo vale bastante, pero el whisky es caro.',
      "Es un 30%: buen descuento, pero no el mayor.",
      "¡Sí! 24.500 ÷ 70.000 × 100 = 35%. Es el regalo más barato en pesos, pero el mayor descuento frente al precio.",
    ]);
    ui.tarea(null);
    await new Promise<void>((fin) => ui.panel({
      icono: 'trofeo', etiqueta: 'Estand de whisky · comparar', titulo: 'El porcentaje manda, no el precio del regalo',
      texto: "Chivas: <b>26,7%</b> · Buchanan's: <b>30%</b> · Grant's: <b>35%</b>. El regalo de Grant's vale menos en pesos, pero frente al precio del whisky es el mayor descuento. Así puede explicarle al cliente qué promoción le conviene.",
      acciones: [{ texto: 'Siguiente ejercicio', icono: 'flecha', alHacer: () => fin() }],
    }));
    return r.errores === 0 ? 1 : 0.5;
  };
  return { quitar: () => { quitarTags.forEach((q) => q()); quitarSecciones(); }, comparar };
}
