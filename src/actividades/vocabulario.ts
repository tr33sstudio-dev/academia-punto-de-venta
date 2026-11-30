import type { Actividad } from './tipos';
import { esperarToque, espera } from './tipos';
import { VISTAS, type P3, type Mueble } from '../datos/tienda';
import { Exhibidor } from '../core/exhibidor';
import { b2w } from '../core/mundo';
import { el, boton, aNumero } from '../ui/ui';
import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, type AbstractMesh, type Mesh } from '@babylonjs/core';

const NOMBRES: Record<string, string> = {
  gondola: 'el mueble (la góndola)', entrepano: 'un entrepaño', cara: 'una cara (un producto del frente)', bloque: 'el bloque de una marca',
  categoria: 'el letrero de categoría', precio: 'una etiqueta de precio', punta: 'la punta de góndola',
};

// Estand de cuidado personal, cara sur (mira hacia -y). Repisas y caras de la crema corporal Nivea.
const FRENTE = 52.5;
const NIVELES = [0.442, 0.917, 1.391, 1.865];
const NIVEA = { x0: -14.11, x1: -12.51 };
const carasNivea = (): P3[] => Array.from({ length: 18 }, (_, i) => [-14.05 + i * 0.0874, 52.555, 1.057] as P3).filter((p) => p[0] < NIVEA.x1);

/** Letrero colgante de categoría (se crea en la escena). */
function letreroCategoria(scene: import('@babylonjs/core').Scene, p: P3): Mesh {
  const m = MeshBuilder.CreatePlane('letrero_categoria', { width: 1.5, height: 0.34 }, scene);
  m.position = b2w(p);
  const t = new DynamicTexture('tex_letrero_categoria', { width: 1024, height: 232 }, scene, true);
  const c = t.getContext() as unknown as CanvasRenderingContext2D;
  c.fillStyle = '#1D1D22'; c.fillRect(0, 0, 1024, 232);
  c.fillStyle = '#FFE000'; c.fillRect(0, 0, 18, 232);
  c.fillStyle = '#FFFFFF'; c.font = 'bold 86px Arial, sans-serif'; c.textBaseline = 'middle'; c.fillText('CUIDADO PERSONAL', 52, 92);
  c.fillStyle = '#FFE000'; c.font = 'bold 44px Arial, sans-serif'; c.fillText('Cremas · belleza · uñas', 54, 176);
  t.update();
  const mat = new StandardMaterial('mat_letrero_categoria', scene);
  mat.diffuseTexture = t; mat.emissiveTexture = t; mat.emissiveColor = new Color3(0.55, 0.55, 0.55); mat.backFaceCulling = false;
  m.material = mat;
  // soporte
  const hilo = MeshBuilder.CreateBox('letrero_categoria_hilo', { width: 0.01, height: 0.5, depth: 0.01 }, scene);
  hilo.position = b2w([p[0], p[1], p[2] + 0.42]); hilo.parent = null;
  m.onDisposeObservable.add(() => { hilo.dispose(); mat.dispose(); t.dispose(); });
  return m;
}

/** Paso 3: Las partes de la góndola, en el estand de cuidado personal y su punta. */
export const vocabulario: Actividad = {
  id: 'vocabulario',
  titulo: 'Las partes de la góndola',
  lugar: 'Estand de cuidado personal',
  icono: 'lupa',
  aprendera: ['Qué es góndola, entrepaño, entrepaño caliente, cara, bloque de marca, categoría, etiqueta de precio y punta de góndola.', 'Cómo contar las caras de un producto.'],
  minutos: 5,
  clave: 'Hablar el mismo idioma que el personal de la tienda le ayuda a recibir y dar instrucciones claras.',
  async ejecutar({ mundo, ui }) {
    let errores = 0, pistas = 0;
    const creados: { dispose(): void }[] = [];
    const zona = (nombre: string, c: P3, tam: [number, number, number], dato: Record<string, unknown>) => { const z = mundo.zonaTocable(nombre, c, tam, dato); creados.push(z); return z; };

    // Mueble completo
    const estand = mundo.estand('cuidado');
    mundo.tocables(estand, { parte: 'gondola' });
    // Entrepaños: franja del borde de cada repisa
    // franja amplia (borde de la repisa + riel): fácil de tocar. Solo se activa en los pasos de entrepaño.
    const repisas = NIVELES.map((z, i) => zona(`repisa_${i}`, [-12.49, FRENTE - 0.01, z + 0.06], [6.5, 0.1, 0.24], { parte: 'entrepano', nivel: z }));
    // Bloque de marca Nivea (todo el módulo) y sus caras
    // detrás de las caras (si no, tapa los toques sobre los frascos)
    const bloque = zona('bloque_nivea', [(NIVEA.x0 + NIVEA.x1) / 2, FRENTE + 0.2, 1.35], [NIVEA.x1 - NIVEA.x0, 0.16, 1.75], { parte: 'bloque', marca: 'nivea' });
    const caras = carasNivea().map((p, i) => zona(`cara_${i}`, [p[0], p[1] - 0.014, p[2] + 0.096], [0.084, 0.074, 0.196], { parte: 'cara', marca: 'nivea' }));
    // Precios en el riel del módulo Nivea
    const precios: AbstractMesh[] = [];
    for (const z of [0.917, 0.442]) {
      const m: Mueble = { frente: FRENTE, normal: [0, -1], izquierda: NIVEA.x0, ancho: NIVEA.x1 - NIVEA.x0, z, riel: 0.191, fondo: 0.46 };
      const ex = new Exhibidor(mundo, m);
      for (const s of [0.25, 0.8, 1.35]) { const e = ex.etiqueta('NIVEA_Crema500', s); e.malla.isPickable = true; e.malla.metadata = { ...e.malla.metadata, tocable: true, parte: 'precio' }; precios.push(e.malla); }
      creados.push({ dispose: () => ex.limpiar() });
    }
    // Letrero de categoría
    const letrero = letreroCategoria(mundo.scene, [-10.1, 51.75, 2.5]);
    letrero.isPickable = true; letrero.metadata = { tocable: true, parte: 'categoria' };
    creados.push(letrero);
    // Punta de góndola (extremo este, mira a +x)
    const punta = zona('punta_cuidado', [-8.7, 52.99, 1.3], [0.12, 1.3, 1.8], { parte: 'punta' });

    const pasos: { parte: string; acepta: (d: Record<string, any>) => boolean; titulo: string; tarea: string; texto: string; explica: string; objetivo: () => AbstractMesh[]; camara: () => Promise<void> }[] = [
      { parte: 'gondola', acepta: (d) => ['gondola', 'entrepano', 'categoria', 'bloque', 'cara'].includes(d.parte), titulo: 'Toque la GÓNDOLA', tarea: 'Toque cualquier parte del mueble',
        texto: 'La <b>góndola</b> (o percha) es el mueble completo donde se exhiben los productos para que el cliente los vea y los compre. Toque cualquier parte del mueble que tiene enfrente.',
        explica: 'La góndola es la estantería de exhibición. Tiene varios niveles, dos caras y puntas en los extremos.', objetivo: () => estand,
        camara: () => mundo.ver(VISTAS.cuidado, 1900, { curva: 'arco' }) },
      { parte: 'entrepano', acepta: (d) => d.parte === 'entrepano', titulo: 'Toque un ENTREPAÑO', tarea: 'Toque el borde de una repisa',
        texto: 'El <b>entrepaño</b> es cada división horizontal de la góndola: la repisa donde se apoyan los productos. Toque el borde de una de las repisas.',
        explica: 'Cada repisa es un entrepaño. Se cuentan de abajo hacia arriba.', objetivo: () => [repisas[1]],
        camara: () => mundo.ver(VISTAS.cuidado, 900, { curva: 'recta' }) },
      { parte: 'caliente', acepta: (d) => d.parte === 'entrepano' && d.nivel === 1.391, titulo: 'Toque el ENTREPAÑO CALIENTE', tarea: 'Toque la repisa que queda a la altura de los ojos',
        texto: 'El <b>entrepaño caliente</b> está a la altura de los ojos, entre <b>1,60 y 1,75 metros</b>. Es el que más ve el cliente y el que más vende. ¿Cuál es? Toque su borde.',
        explica: 'Ese es el entrepaño caliente: allí todas las marcas quieren estar. Arriba y abajo se ve menos.', objetivo: () => [repisas[2]],
        camara: () => mundo.ver(VISTAS.cuidado, 900, { curva: 'recta' }) },
      { parte: 'cara', acepta: (d) => d.parte === 'cara', titulo: 'Toque una CARA', tarea: 'Toque un frasco de la primera fila',
        texto: 'Una <b>cara</b> (en inglés, <b>facing</b>) es el espacio frontal que ocupa un producto, mostrando su marca. Toque un frasco de crema corporal de la primera fila.',
        explica: 'Cada producto visible al frente es una cara. Cada referencia distinta (tamaño, sabor, presentación) es un SKU.', objetivo: () => [caras[5]],
        camara: () => mundo.ver(VISTAS.cuidadoNivea, 1500, { curva: 'arco' }) },
      { parte: 'bloque', acepta: (d) => d.marca === 'nivea', titulo: 'Toque el BLOQUE DE MARCA de Nivea', tarea: 'Toque el módulo donde están juntos los productos Nivea',
        texto: 'Un <b>bloque de marca</b> agrupa todos los productos de una misma marca, para que el cliente la encuentre fácil. Toque el bloque de <b>Nivea</b> (azul).',
        explica: 'Los productos de Nivea están juntos en un solo bloque, de arriba abajo: es una exhibición vertical por marca.', objetivo: () => [bloque],
        camara: () => mundo.ver(VISTAS.cuidado, 1400, { curva: 'arco' }) },
      { parte: 'categoria', acepta: (d) => d.parte === 'categoria', titulo: 'Toque el letrero de CATEGORÍA', tarea: 'Toque el letrero colgante',
        texto: 'La <b>categoría</b> es la familia de productos que cumplen la misma necesidad. Su nombre está en el letrero que cuelga sobre el pasillo. Tóquelo.',
        explica: '«Cuidado personal» es la categoría. Todas las marcas que compiten en ella forman el universo de la categoría.', objetivo: () => [letrero],
        camara: () => mundo.ver([[-10.1, 50.25, 2.2], [-10.1, 51.75, 2.45]], 1500, { curva: 'arco' }) },
      { parte: 'precio', acepta: (d) => d.parte === 'precio', titulo: 'Toque una ETIQUETA DE PRECIO', tarea: 'Toque una ficha de precio en el borde de una repisa',
        texto: 'Las <b>etiquetas de precio</b> son las fichas blancas y amarillas en el riel de cada entrepaño. Toque una.',
        explica: 'Cada producto debe tener su precio visible y correcto. La etiqueta también muestra el PUM (precio por unidad de medida).', objetivo: () => [precios[1]],
        camara: () => mundo.ver(VISTAS.cuidadoNivea, 1400, { curva: 'arco' }) },
      { parte: 'punta', acepta: (d) => d.parte === 'punta', titulo: 'Toque la PUNTA DE GÓNDOLA', tarea: 'Toque el mueble del extremo',
        texto: 'La <b>punta de góndola</b> es el mueble del extremo, de cara al pasillo. Es un espacio muy visible que se usa para <b>exhibiciones adicionales</b>. Tóquela.',
        explica: 'La punta de góndola es un espacio adicional: se negocia con la tienda y vende más porque todos pasan por allí.', objetivo: () => [punta],
        camara: () => mundo.ver(VISTAS.cuidadoPunta, 2200, { curva: 'barrido' }) },
    ];

    const iluminar = (parte: string): { dispose(): void }[] => {
      switch (parte) {
        case 'gondola': return [mundo.resaltar(estand, 'ok', 'Góndola')];
        case 'entrepano': return repisas.map((r, k) => mundo.resaltar([r], 'ok', `Entrepaño ${k + 1}`));
        case 'caliente': return [mundo.resaltar([repisas[2]], 'ok', 'Entrepaño caliente · altura de los ojos'), ...[0, 1, 3].map((k) => mundo.resaltar([repisas[k]], 'guia'))];
        case 'cara': return [mundo.resaltar(caras, 'ok', `${caras.length} caras de Nivea`)];
        case 'bloque': return [mundo.resaltar([bloque], 'ok', 'Bloque de marca Nivea')];
        case 'categoria': return [mundo.resaltar([letrero], 'ok', 'Categoría: cuidado personal')];
        case 'precio': return [mundo.resaltar(precios, 'ok', 'Etiquetas de precio')];
        case 'punta': return [mundo.resaltar([punta], 'ok', 'Punta de góndola')];
        default: return [];
      }
    };
    for (let i = 0; i < pasos.length; i++) {
      const p = pasos[i];
      ui.ocultarPanel();
      await p.camara();
      repisas.forEach((r) => (r.isPickable = p.parte === 'entrepano' || p.parte === 'caliente'));
      repisas.forEach((r) => (r.isPickable = p.parte === 'entrepano' || p.parte === 'caliente'));
      ui.panel({ icono: 'lupa', etiqueta: `Concepto ${i + 1} de ${pasos.length}`, titulo: p.titulo, texto: p.texto });
      ui.tarea(p.tarea);
      ui.estado('Toque el objeto en la tienda', `${i} de ${pasos.length}`);
      let marca: { dispose(): void } | null = null;
      const señalar = () => { marca?.dispose(); marca = mundo.resaltar(p.objetivo(), 'guia', 'Aquí'); };
      ui.ayuda(() => { pistas++; señalar(); ui.aviso('info', 'Pista', ' Le señalamos dónde está.'); });
      let t: Awaited<ReturnType<typeof esperarToque>>;
      let fallosPaso = 0;
      while (true) {
        t = await esperarToque({ mundo });
        if (!t) { ui.aviso('info', 'Toque un objeto del estand', ' Toque directamente sobre el mueble o los productos.'); continue; }
        if (p.acepta(t.dato)) break;
        errores++; fallosPaso++;
        ui.aviso('error', 'Ese no es', ` Usted tocó ${NOMBRES[t.dato.parte] ?? 'otro objeto'}. ${p.tarea}.`, 4200, ['Ese no es.', p.tarea]);
        if (fallosPaso === 2) { señalar(); ui.aviso('info', 'Le ayudamos', ' Mire el recuadro iluminado.'); }
      }
      (marca as { dispose(): void } | null)?.dispose();
      ui.tarea(null);
      // se ilumina TODO lo que corresponde al concepto, con su nombre, para que quede claro de qué se habla
      const luces = iluminar(p.parte);
      ui.aviso('ok', '¡Correcto!', ' ' + p.explica, 5600);
      // pasa al siguiente concepto cuando termina la explicación (la primera vez)
      await Promise.all([espera(2800), ui.trasLaVoz()]);
      luces.forEach((l) => l.dispose());
    }

    // Contar caras: un grupo resaltado de crema corporal Nivea
    await mundo.ver(VISTAS.cuidadoNivea, 1400, { curva: 'arco' });
    const grupo = caras.slice(3, 9);
    const marca = mundo.resaltar(grupo, 'guia');
    ui.tarea('Cuente los frascos dentro de los recuadros amarillos');
    let intentos = 0;
    await new Promise<void>((fin) => {
      const input = el('input', { type: 'text', inputmode: 'numeric', 'aria-label': 'Número de caras', placeholder: 'Escriba el número' }) as HTMLInputElement;
      const comprobar = () => {
        const n = aNumero(input.value);
        if (Number.isNaN(n)) { ui.aviso('info', 'Escriba un número', ' Por ejemplo: 5'); return; }
        intentos++;
        if (n === grupo.length) { ui.aviso('ok', '¡Correcto!', ` Son ${grupo.length} caras de crema corporal Nivea en ese tramo.`, 4200, ['¡Correcto!', 'Contó bien las caras de crema corporal Nivea en ese tramo.']); fin(); }
        else { errores++; ui.aviso('error', 'Revise de nuevo', intentos >= 2 ? ` Son ${grupo.length}: cuente solo los recuadros amarillos de la primera fila.` : ' Cuente uno por uno los recuadros amarillos, solo los del frente.', 4200, ['Revise de nuevo.', 'Cuente uno por uno los recuadros amarillos, solo los del frente.']); if (intentos >= 2) input.value = String(grupo.length); }
      };
      ui.panel({
        icono: 'lupa', etiqueta: 'Último ejercicio', titulo: 'Cuente las caras',
        texto: '¿Cuántas <b>caras de crema corporal Nivea</b> hay dentro de los recuadros amarillos? Cuente solo la primera fila.',
        extra: el('div', { class: 'respuesta' }, input, boton({ texto: 'Comprobar', icono: 'ok', alHacer: comprobar })),
      });
      ui.tarea('Cuente los frascos dentro de los recuadros amarillos');
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') comprobar(); });
    });
    marca.dispose();
    ui.tarea(null);
    mundo.noTocables(estand);
    creados.forEach((c) => c.dispose());
    return { puntaje: 100 - errores * 6 - pistas * 5, detalle: `${errores} error(es), ${pistas} pista(s)` };
  },
};
