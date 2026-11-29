import type { Actividad } from './tipos';
import { esperarToque, espera } from './tipos';
import { VISTAS, type P3 } from '../datos/tienda';
import { CATALOGO } from '../datos/catalogo';
import type { AbstractMesh, InstancedMesh, Mesh } from '@babylonjs/core';
import { el } from '../ui/ui';
import { voz } from '../ui/voz';
import { sonido } from '../ui/sonido';

interface Falla { id: string; titulo: string; explica: string; zona: Mesh; corregir: () => void; hallado: boolean }

/** Paso 5: Encuentre los errores de exhibición. Lugar: estand de frescos, congelados y empacados al vacío. */
export const diferencias: Actividad = {
  id: 'diferencias',
  titulo: 'Encuentre los errores',
  lugar: 'Frescos, congelados y empacados al vacío',
  icono: 'lupa',
  aprendera: ['Detectar productos fuera de su categoría, empaques al revés o de lado y precios equivocados.', 'Entender por qué cada error le cuesta ventas a la marca.'],
  minutos: 4,
  clave: 'Revisar la exhibición con ojo crítico es parte de su rutina: un error pequeño hace que el cliente no encuentre o no compre el producto.',
  async ejecutar({ mundo, ui }) {
    const creados: { dispose(): void }[] = [];
    const ubicar = (sku: string, i: number): { u: InstancedMesh; c: P3; t: [number, number, number] } | null => {
      const h = mundo.hueco('errores', i);
      if (!h) return null;
      const base: P3 = [h.centro[0], h.centro[1], h.centro[2] - h.tam[2] / 2];
      const u = mundo.producto(sku, base, 0);
      creados.push(u);
      return { u, c: h.centro, t: h.tam };
    };
    // E1: un detergente entre las carnes (fuera de su categoría)
    const e1 = ubicar('BRINSA_Det1000', 0);
    // E2: chorizo con el empaque al revés
    const e2 = ubicar('FR_Chorizo', 1);
    if (e2) { e2.u.rotation.z = Math.PI; e2.u.position.y += CATALOGO.FR_Chorizo.medida[2]; }
    // E3: nuggets de lado (el cliente no ve la marca)
    const e3 = ubicar('FR_Nuggets', 2);
    if (e3) e3.u.rotation.y = Math.PI / 2;
    // E4: etiqueta de precio de otro producto (dice "Nuggets" debajo de las papas)
    const pTag: P3 = [-20.962, 59.362, 1.012];
    const tag = mundo.etiqueta('FR_Nuggets', [pTag[0], pTag[1], pTag[2] + 0.025], 0);
    creados.push(tag);

    const zona = (n: string, c: P3, t: [number, number, number], id: string) => { const z = mundo.zonaTocable(n, c, t, { error: id }); creados.push(z); return z; };
    const fallas: Falla[] = [];
    if (e1) fallas.push({ id: 'categoria', titulo: 'Producto fuera de su categoría', hallado: false, zona: zona('err_cat', [e1.c[0], e1.c[1], e1.c[2] + 0.03], [0.22, 0.12, 0.32], 'categoria'),
      explica: 'Un detergente entre las carnes: está fuera de su categoría (y rompe la cadena de frío de otro producto). Cada producto va en su espacio natural.',
      corregir: () => e1.u.setEnabled(false) });
    if (e2) fallas.push({ id: 'reves', titulo: 'Empaque al revés', hallado: false, zona: zona('err_reves', e2.c, [0.22, 0.12, 0.28], 'reves'),
      explica: 'El chorizo estaba al revés. La marca y el producto siempre deben verse de frente y derechos.',
      corregir: () => { e2.u.rotation.z = 0; e2.u.position.y -= CATALOGO.FR_Chorizo.medida[2]; } });
    if (e3) fallas.push({ id: 'lado', titulo: 'Producto de lado', hallado: false, zona: zona('err_lado', e3.c, [0.2, 0.2, 0.28], 'lado'),
      explica: 'Esto no debería estar así: una caja de nuggets quedó de lado y, además, en la fila de las papas congeladas. El cliente no ve la marca ni el nombre. El frente del empaque siempre mira al pasillo y cada producto va en su bloque.',
      corregir: () => { e3.u.rotation.y = 0; } });
    fallas.push({ id: 'precio', titulo: 'Precio de otro producto', hallado: false, zona: zona('err_precio', pTag, [0.24, 0.1, 0.16], 'precio'),
      explica: 'Debajo de las papas había una etiqueta de nuggets. El chequeo de precios verifica que cada producto tenga SU precio, correcto y visible.',
      corregir: () => { tag.setEnabled(false); const ok = mundo.etiqueta('FR_Papas', [pTag[0], pTag[1], pTag[2] + 0.025], 0); creados.push(ok); } });

    // el resto del estand: tocar allí es "todo bien"
    const estand = mundo.estand('refrigerados');
    mundo.tocables(estand, { error: null });

    // Barrido de cámara a lo largo del refrigerador (como un mercaderista que revisa)
    await mundo.ver(VISTAS.frescos, 2000, { curva: 'grua', alto: 1.4 });
    await mundo.ver(VISTAS.frescosCarnes, 1600, { curva: 'barrido', lado: 0.25 });
    await mundo.ver(VISTAS.frescosCongelados, 2200, { curva: 'barrido', lado: -0.25 });
    await mundo.ver({ ojo: VISTAS.frescos[0], obj: VISTAS.frescos[1], fov: 1.22 }, 1400, { curva: 'arco' });
    const lista = el('ul', { class: 'lista-razones' });
    const mostrarPanel = (leer: boolean) => ui.panel({
      icono: 'lupa',
      titulo: `Encuentre los ${fallas.length} errores de este refrigerador`,
      texto: `Este estand tiene <b>${fallas.length} errores</b> de exhibición: un producto fuera de su categoría, un empaque al revés, uno de lado y un precio que no corresponde. <b>Toque cada error</b> para corregirlo. Acérquese con la rueda del mouse o con dos dedos.`,
      extra: lista.children.length ? el('div', {}, el('p', { class: 'referencia__titulo' }, 'Lo que ya encontró'), lista) : null,
      leer,
      voz: ['Encuentre los errores de este refrigerador.', 'Este estand tiene errores de exhibición: un producto fuera de su categoría, un empaque al revés, uno de lado y un precio que no corresponde. <b>Toque cada error</b> para corregirlo. Acérquese con la rueda del mouse o con dos dedos.'],
    });
    mostrarPanel(true);
    ui.tarea('Busque y toque los errores. Use los botones «Ver» para revisar cada parte', 'lupa');
    // la cámara queda delante de los clientes del pasillo para que no tapen la vista
    const v = (x: number) => ({ ojo: [x, 58.45, 1.62] as P3, obj: [x, 59.5, 1.3] as P3, fov: 1.2 });
    const quitarSecciones = ui.secciones([
      { nombre: 'Todo', ir: () => mundo.ver({ ojo: VISTAS.frescos[0], obj: VISTAS.frescos[1], fov: 1.22 }, 1100, { curva: 'arco' }) },
      { nombre: 'Carnes y embutidos', ir: () => mundo.ver(v(-25.45), 1100, { curva: 'arco' }) },
      { nombre: 'Quesos y jamón', ir: () => mundo.ver(v(-23.3), 1100, { curva: 'arco' }) },
      { nombre: 'Congelados', ir: () => mundo.ver(v(-21.15), 1100, { curva: 'arco' }) },
    ]);
    creados.push({ dispose: quitarSecciones });
    const hallados = () => fallas.filter((e) => e.hallado).length;
    ui.estado('Errores encontrados', `0 de ${fallas.length}`);
    let fallos = 0, pistas = 0;
    let marca = null as { dispose(): void } | null;
    ui.ayuda(() => {
      const e = fallas.find((x) => !x.hallado); if (!e) return;
      pistas++; marca?.dispose();
      const bb = e.zona.getBoundingInfo().boundingBox;
      void bb;
      marca = mundo.resaltar([e.zona], 'guia', 'Mire aquí');
      ui.aviso('info', 'Pista', ` En la zona señalada hay un «${e.titulo.toLowerCase()}».`, 4200, ['Mire la zona señalada: ahí hay un error de exhibición.']);
    });
    while (hallados() < fallas.length) {
      const t = await esperarToque({ mundo });
      if (!t) continue;
      const e = fallas.find((x) => x.id === t.dato.error && !x.hallado);
      if (!e) {
        fallos++;
        const frases = [
          'Esos productos están en su categoría, de frente, derechos y con su precio.',
          'Ahí la exhibición está bien: el empaque mira al pasillo y la etiqueta corresponde.',
          'Eso está correcto. Busque algo que no encaje: otra categoría, un empaque al revés o de lado, o una etiqueta de otro producto.',
        ];
        ui.aviso('error', 'Aquí está todo bien', ' ' + frases[fallos % frases.length], 4200, false);
        void voz.leer(['Aquí está todo bien.', frases[fallos % frases.length]]);
        continue;
      }
      e.hallado = true; marca?.dispose(); marca = null;
      const ok = mundo.resaltar([e.zona as AbstractMesh], 'ok', 'Encontrado');
      sonido.acierto();
      ui.estado('Errores encontrados', `${hallados()} de ${fallas.length}`);
      await ui.modal({
        icono: 'ok', kicker: `Error ${hallados()} de ${fallas.length}`, titulo: e.titulo,
        html: e.explica, acciones: [{ texto: 'Corregirlo', icono: 'ok' }], leer: true,
      });
      ok.dispose();
      e.corregir();
      lista.append(el('li', {}, el('b', {}, e.titulo + ': '), e.explica));
      mostrarPanel(false);
      ui.estado('Errores encontrados', `${hallados()} de ${fallas.length}`);
    }
    mundo.alTocar = null;
    ui.tarea(null);
    mundo.noTocables(estand);
    await espera(1200);
    creados.forEach((c) => c.dispose());
    return { puntaje: 100 - fallos * 7 - pistas * 8, detalle: `${fallos} toque(s) equivocado(s), ${pistas} pista(s)` };
  },
};
