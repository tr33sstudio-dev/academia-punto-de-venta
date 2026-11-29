// Share of Shelf en la nevera de bebidas: el ejercicio usa las gaseosas reales del entrepaño de abajo
// (botellas de 1,5 L) y después la persona reacomoda el entrepaño para que su marca llegue a lo acordado.
// Los productos de la nevera se exportan sueltos (NP_*) con su marca en los extras del glTF.
import type { Contexto } from './tipos';
import { esperarToque, espera } from './tipos';
import type { Vista } from '../core/mundo';
import { el } from '../ui/ui';
import { Vector3, TransformNode, InstancedMesh, type AbstractMesh, type Node, type Mesh } from '@babylonjs/core';

export const MI_MARCA = 'big_cola';
export const NOMBRE_MARCA: Record<string, string> = {
  colombiana: 'Colombiana', pepsi: 'Pepsi', coca_cola: 'Coca-Cola', big_cola: 'Big Cola', montain_dew: 'Mountain Dew',
  limon: 'Colombiana Limón', uva: 'Colombiana Uva', gatorade: 'Gatorade',
};
/** Lo que no es gaseosa no cuenta en la categoría. */
const NO_CUENTA = new Set(['gatorade']);
/** Caras que el administrador le asigna a la marca en el reacomodo. */
export const META = 6;
/** Vistas (Blender) del entrepaño de abajo. */
export const VISTA_ENTREPANO: Vista = { ojo: [-26.66, 50.6, 1.15], obj: [-26.66, 46.1, 0.7], fov: 0.9 };

interface Columna { x: number; nodos: TransformNode[]; marca: string; original: string; nuevos: TransformNode[]; tope: Vector3; zona?: Mesh }

const esRaiz = (n: Node) => /^NP_/.test(n.name) && !/_primitive\d+$/.test(n.name);
const marcaDe = (n: Node) => String((n.metadata as any)?.gltf?.extras?.marca ?? '').replace(/^gatorade.*/, 'gatorade');
const hijas = (n: Node): AbstractMesh[] => ('getTotalVertices' in n && (n as AbstractMesh).getTotalVertices() > 0 ? [n as AbstractMesh] : []).concat(n.getChildMeshes(false));

/** Columnas (frente + las de atrás) del entrepaño de gaseosas de 1,5 L, de izquierda a derecha vistas desde el pasillo. */
export function columnasEntrepano(ctx: Pick<Contexto, 'mundo'>): Columna[] {
  const { mundo } = ctx;
  const nodos = [...mundo.scene.transformNodes, ...mundo.scene.meshes].filter(esRaiz) as TransformNode[];
  const abajo = nodos.filter((n) => n.getAbsolutePosition().y < 0.8 && marcaDe(n));
  const cols: Columna[] = [];
  // vistas desde el pasillo, las x mayores quedan a la izquierda: se numeran de izquierda a derecha en pantalla
  for (const n of abajo.sort((a, b) => b.getAbsolutePosition().x - a.getAbsolutePosition().x)) {
    const x = n.getAbsolutePosition().x;
    let c = cols.find((k) => Math.abs(k.x - x) < 0.03);
    if (!c) { c = { x, nodos: [], marca: '', original: '', nuevos: [], tope: Vector3.Zero() }; cols.push(c); }
    c.nodos.push(n);
  }
  for (const c of cols) {
    // el frente es el más cercano al pasillo (z más negativo en la web)
    c.nodos.sort((a, b) => a.getAbsolutePosition().z - b.getAbsolutePosition().z);
    c.marca = c.original = marcaDe(c.nodos[0]);
    const caja = mundo.caja(hijas(c.nodos[0]));
    c.tope = new Vector3(caja.centro.x, caja.max.y, caja.min.z);
  }
  return cols;
}

export const cuentaGaseosas = (cols: Columna[]) => cols.filter((c) => !NO_CUENTA.has(c.marca)).length;
export const cuentaMarca = (cols: Columna[], m = MI_MARCA) => cols.filter((c) => c.marca === m).length;
const pct = (a: number, b: number) => (b ? (a / b) * 100 : 0).toFixed(1).replace('.', ',');

/** Números sobre cada cara del frente, para contar. Devuelve cómo quitarlos y cómo repintarlos. */
function marcasConteo(ctx: Pick<Contexto, 'mundo'>, cols: Columna[]) {
  const tags = cols.map((c) => {
    const d = el('div', { class: 'cara-num' });
    const quitar = ctx.mundo.anclar(el('div', { class: 'cara-ancla' }, d), c.tope.add(new Vector3(0, 0.02, 0)));
    return { d, quitar };
  });
  const pintar = () => {
    let n = 0;
    cols.forEach((c, i) => {
      const { d } = tags[i];
      const cuenta = !NO_CUENTA.has(c.marca);
      d.textContent = cuenta ? String(++n) : '·';
      d.className = `cara-num${c.marca === MI_MARCA ? ' cara-num--mia' : ''}${cuenta ? '' : ' cara-num--fuera'}`;
      d.title = NOMBRE_MARCA[c.marca] ?? c.marca;
    });
  };
  pintar();
  return { quitar: () => tags.forEach((t) => t.quitar()), pintar };
}

/** Centro (x de Blender) de cada puerta de la nevera, de izquierda a derecha vistas desde el pasillo. */
const PUERTAS = [-25.0, -26.082, -27.165, -28.233];
/** Botones para moverse por la nevera: toda, o una puerta de cerca (en celular el zoom no deja ver los lados). */
export function seccionesNevera(ctx: Pick<Contexto, 'mundo' | 'ui'>): () => void {
  const { mundo, ui } = ctx;
  return ui.secciones([
    { nombre: 'Toda la nevera', ir: () => void mundo.ver(VISTA_ENTREPANO, 900, { curva: 'recta' }) },
    ...PUERTAS.map((x, i) => ({ nombre: `Puerta ${i + 1}`, ir: () => void mundo.ver({ ojo: [x, 48.15, 0.98], obj: [x, 46.1, 0.6], fov: 0.82 }, 900, { curva: 'recta' }) })),
  ]);
}

/** Prepara el ejercicio: números de conteo sobre cada cara del frente. */
export async function prepararConteo(ctx: Contexto): Promise<{ cols: Columna[]; quitar: () => void }> {
  const cols = columnasEntrepano(ctx);
  const m = marcasConteo(ctx, cols);
  return { cols, quitar: m.quitar };
}

/** Crea una copia (instancias) del producto de muestra en el lugar del nodo indicado. */
function copiarEn(muestra: TransformNode, destino: TransformNode): TransformNode {
  const raiz = new TransformNode(destino.name + '_cambio', destino.getScene());
  raiz.parent = destino.parent;
  raiz.position.copyFrom(destino.position);
  if (destino.rotationQuaternion) raiz.rotationQuaternion = destino.rotationQuaternion.clone(); else raiz.rotation.copyFrom(destino.rotation);
  raiz.scaling.copyFrom(destino.scaling);
  const fuentes = hijas(muestra);
  for (const f of fuentes) {
    const base = (f instanceof InstancedMesh ? f.sourceMesh : f) as Mesh;
    const inst = base.createInstance(f.name + '_c');
    inst.parent = raiz;
    if (f !== (muestra as unknown as AbstractMesh)) {
      inst.position.copyFrom(f.position);
      if (f.rotationQuaternion) inst.rotationQuaternion = f.rotationQuaternion.clone(); else inst.rotation.copyFrom(f.rotation);
      inst.scaling.copyFrom(f.scaling);
    }
    inst.isPickable = false;
  }
  return raiz;
}

/**
 * Segunda parte: reacomodar el entrepaño. Toca una cara de otra marca para cambiarla por la suya
 * (y una de la suya para devolverla). Debe quedar con META caras, todas juntas.
 * Devuelve el puntaje (0 a 1).
 */
export async function reacomodar(ctx: Contexto, cols: Columna[]): Promise<number> {
  const { mundo, ui } = ctx;
  const nodos = [...mundo.scene.transformNodes, ...mundo.scene.meshes].filter(esRaiz) as TransformNode[];
  const muestra = nodos.find((n) => marcaDe(n) === MI_MARCA && /^NP_bot15/.test(n.name)) ?? nodos.find((n) => marcaDe(n) === MI_MARCA)!;
  const conteo = marcasConteo(ctx, cols);
  const zonas = cols.map((c, i) => {
    const caja = mundo.caja(hijas(c.nodos[0]));
    const z = mundo.zonaTocable(`cara_${i}`, [c.x, -caja.centro.z, caja.centro.y], [0.085, 0.3, caja.max.y - caja.min.y + 0.02], { cara: i });
    c.zona = z; return z;
  });
  const total = cuentaGaseosas(cols);
  const estado = el('div', { class: 'sos-estado' });
  const pintarEstado = () => {
    const k = cuentaMarca(cols);
    estado.innerHTML = `<div class="sos-estado__fila"><span>${NOMBRE_MARCA[MI_MARCA]}</span><b>${k} de ${total} caras · ${pct(k, total)}%</b></div>`
      + `<div class="sos-estado__barra"><span style="width:${Math.min(100, (k / META) * 100)}%"></span></div>`
      + `<small>Meta: <b>${META} caras juntas</b> (${pct(META, total)}% del lineal)</small>`;
  };
  pintarEstado();
  const bloqueJunto = () => {
    const idx = cols.map((c, i) => (c.marca === MI_MARCA ? i : -1)).filter((i) => i >= 0);
    return idx.length > 0 && idx[idx.length - 1] - idx[0] === idx.length - 1;
  };
  const cambiar = async (c: Columna) => {
    if (c.marca === MI_MARCA && c.original !== MI_MARCA) {
      // devolver la cara a su marca original
      c.nuevos.forEach((n) => n.dispose()); c.nuevos = [];
      c.nodos.forEach((n) => n.setEnabled(true));
      c.marca = c.original;
      return;
    }
    if (c.marca === MI_MARCA) { ui.aviso('info', 'Esa ya es de su marca', ' Toque una cara de otra marca que esté junto a su bloque.'); return; }
    c.nodos.forEach((n) => n.setEnabled(false));
    c.nuevos = c.nodos.map((n) => copiarEn(muestra, n));
    c.marca = MI_MARCA;
    // entra desde el fondo del entrepaño
    const finales = c.nuevos.map((n) => n.position.clone());
    await mundo.animar(320, (e) => c.nuevos.forEach((n, j) => { n.scaling.y = 0.35 + 0.65 * e; n.position.copyFrom(finales[j]); }), 'salida');
  };

  ui.panel({
    icono: 'mano', etiqueta: 'Práctica · Nevera de bebidas',
    titulo: 'Reacomode el entrepaño',
    // (textos fijos, sin variables, para que tengan voz grabada: la marca es Big Cola y la meta 6 caras)
    texto: 'El administrador aceptó darle a <b>Big Cola</b> <b>6 caras</b> en este entrepaño. <b>Toque</b> las caras de otras marcas que va a cambiar por la suya. Las caras de una marca van <b>juntas, en un bloque</b>: elija las que están al lado de las que ya tiene.',
    extra: estado,
  });
  ui.tarea(`Toque caras junto a ${NOMBRE_MARCA[MI_MARCA]} hasta tener ${META} juntas`, 'mano');
  let ayudas = 0;
  ui.ayuda(() => {
    ayudas++;
    const idx = cols.map((c, i) => (c.marca === MI_MARCA ? i : -1)).filter((i) => i >= 0);
    const vecina = [idx[0] - 1, idx[idx.length - 1] + 1].find((i) => i >= 0 && i < cols.length && !NO_CUENTA.has(cols[i].marca));
    if (vecina === undefined) return;
    const luz = mundo.resaltar(hijas(cols[vecina].nodos[0]), 'guia', 'Cambie esta');
    setTimeout(() => luz.dispose(), 3500);
  });
  try {
    for (;;) {
      const t = await esperarToque({ mundo }, (d) => typeof d.cara === 'number');
      if (!t) continue;
      const c = cols[t.dato.cara as number];
      if (NO_CUENTA.has(c.marca)) { ui.aviso('info', 'Ese es Gatorade', ' Es bebida hidratante, de otra categoría: su espacio no se toca en este acuerdo.'); continue; }
      await cambiar(c);
      conteo.pintar(); pintarEstado();
      const k = cuentaMarca(cols);
      if (k > META) ui.aviso('error', `Son ${k} caras`, ` El acuerdo es de ${META}. Toque una de las suyas para devolverla.`, 4200, ['Son demasiadas caras.', 'El acuerdo es de 6. Toque una de las suyas para devolverla.']);
      else if (k === META && !bloqueJunto()) ui.aviso('info', 'Ya tiene las caras, pero separadas', ' Una marca se exhibe en bloque. Devuelva las sueltas y cambie las que están al lado del bloque.', 5200);
      else if (k === META) break;
    }
    ui.tarea(null);
    ui.aviso('ok', '¡Entrepaño reacomodado!', ` ${NOMBRE_MARCA[MI_MARCA]} quedó con ${META} caras juntas.`, 4000, ['¡Entrepaño reacomodado!', 'Big Cola quedó con 6 caras juntas.']);
    await espera(600);
    await new Promise<void>((fin) => ui.panel({
      icono: 'trofeo', etiqueta: 'Práctica · Nevera de bebidas', titulo: 'Así se gana espacio en el lineal',
      texto: 'Ahora Big Cola tiene <b>6 de 33 caras</b>: 6 ÷ 33 × 100 = <b>18,2%</b> del lineal. Pasó de 6,1% a 18,2%, con las caras <b>juntas</b> para que el cliente vea un bloque de marca.',
      acciones: [{ texto: 'Siguiente ejercicio', icono: 'flecha', alHacer: () => fin() }],
    }));
    return ayudas ? 0.7 : 1;
  } finally {
    mundo.alTocar = null;
    zonas.forEach((z) => z.dispose());
    conteo.quitar();
    // el entrepaño vuelve a como estaba
    for (const c of cols) { c.nuevos.forEach((n) => n.dispose()); c.nuevos = []; c.nodos.forEach((n) => n.setEnabled(true)); c.marca = c.original; }
  }
}
