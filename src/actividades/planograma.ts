import type { Actividad, Contexto } from './tipos';
import { esperarToque, espera } from './tipos';
import { VISTAS, MUEBLE_PLANOGRAMA, type P3 } from '../datos/tienda';
import { CATALOGO, imagenProducto } from '../datos/catalogo';
import { Exhibidor, type Cara } from '../core/exhibidor';
import { b2w } from '../core/mundo';
import { texturaEtiqueta, pum, cantidad, unidad, type VarianteEtiqueta } from '../core/etiquetas';
import { el, pesos } from '../ui/ui';
import { sonido } from '../ui/sonido';
import { voz } from '../ui/voz';
import { Vector3, Quaternion, type Mesh, type AbstractMesh } from '@babylonjs/core';

/** Planograma del entrepaño: de izquierda a derecha, de menor a mayor contenido y por bloque de marca. */
const ORDEN = ['DIANA_Arroz500', 'DIANA_Arroz500', 'DIANA_Arroz500', 'DIANA_Arroz1000', 'DIANA_Arroz1000', 'DIANA_Arroz1000', 'ROA_Arroz1000', 'ROA_Arroz1000', 'ROA_Arroz1000'];
const SKUS = ['DIANA_Arroz500', 'DIANA_Arroz1000', 'ROA_Arroz1000'];
const ANCHO = 0.172;
const MARGEN = 0.026;
const ALZA = 0.12;
const centroRanura = (i: number) => MARGEN + i * ANCHO + ANCHO / 2;

/** Paso 4: Arme el planograma y ponga el precio correcto. Lugar: estand de abarrotes, bahía del arroz, entrepaño caliente. */
export const planograma: Actividad = {
  id: 'planograma',
  titulo: 'Arme el planograma',
  lugar: 'Estand de abarrotes · arroz',
  icono: 'caja',
  aprendera: ['Qué es un planograma y por qué se debe cumplir.', 'Ordenar por bloque de marca y de menor a mayor contenido (gramaje).', 'Elegir la etiqueta de precio correcta para cada producto.'],
  minutos: 5,
  clave: 'El planograma es el «mapa» de la góndola. Cumplirlo, con el precio correcto y visible, hace que el cliente encuentre y compre el producto.',
  async ejecutar(ctx) {
    const { mundo, ui } = ctx;
    // se retira el arroz de este entrepaño (lo arma la persona) y se pone una base para que el riel no lo tape
    const original = mundo.mallas('GRP_Planograma');
    original.forEach((m) => m.setEnabled(false));
    const ex = new Exhibidor(mundo, MUEBLE_PLANOGRAMA);
    ex.base(ALZA, 0.2);
    try {
      if (import.meta.env.DEV && location.search.includes('precios')) {
        await mundo.ver(VISTAS.planograma, 0);
        ORDEN.forEach((sku, i) => ex.agregarCara(centroRanura(i) - CATALOGO[sku].medida[0] / 2, sku));
        const e = await preciosCorrectos(ctx, ex);
        return { puntaje: 100 - e * 8, detalle: 'prueba de precios' };
      }
      await mundo.ver(VISTAS.planograma, 2000, { curva: 'arco' });

      const z = MUEBLE_PLANOGRAMA.z + ALZA;
      const ranuras: { i: number; malla: Mesh; cara: Cara | null }[] = [];
      for (let i = 0; i < ORDEN.length; i++) {
        const c = ex.punto(centroRanura(i), 0.1, z + 0.135);
        ranuras.push({ i, malla: mundo.espacio(`ranura_${i}`, c, [ANCHO - 0.02, 0.16, 0.27], { ranura: i }), cara: null });
      }

      const quedan: Record<string, number> = { DIANA_Arroz500: 3, DIANA_Arroz1000: 3, ROA_Arroz1000: 3 };
      let elegido: string | null = null;
      let revisiones = 0, pistas = 0;

      const referencia = el('div', {},
        el('p', { class: 'referencia__titulo' }, 'Planograma · de izquierda a derecha'),
        el('div', { class: 'referencia' }, ...SKUS.map((s) =>
          el('figure', {}, el('div', { class: 'grupo' }, ...[0, 1, 2].map(() => el('img', { src: imagenProducto(s), alt: '' }))), el('figcaption', {}, `${CATALOGO[s].marca} ${CATALOGO[s].contenido}`)))));
      const bandeja = el('div', { class: 'bandeja', role: 'group', 'aria-label': 'Productos para colocar' });
      const llenas = () => ranuras.filter((r) => r.cara).length;

      const colocar = (r: typeof ranuras[number], sku: string) => {
        if (r.cara || quedan[sku] === 0) return false;
        const c = ex.agregarCara(centroRanura(r.i) - CATALOGO[sku].medida[0] / 2, sku);
        c.unidades.forEach((u) => { u.isPickable = true; u.metadata = { ...u.metadata, tocable: true, enRanura: r.i }; });
        c.unidades.forEach((u) => { const y0 = u.position.y; u.position.y += 0.08; mundo.animar(320, (e) => (u.position.y = y0 + 0.08 * (1 - e)), 'rebote'); });
        r.cara = c; r.malla.isPickable = false; r.malla.visibility = 0;
        quedan[sku]--;
        if (quedan[sku] === 0 && elegido === sku) elegido = Object.keys(quedan).find((s) => quedan[s] > 0) ?? null;
        return true;
      };

      // ---- Arrastrar desde la bandeja hacia la repisa ----
      let fantasma: HTMLElement | null = null;
      let sobre: typeof ranuras[number] | null = null;
      const ranuraEn = (x: number, y: number) => {
        const rect = mundo.engine.getRenderingCanvasClientRect();
        if (!rect) return null;
        const pick = mundo.scene.pick(x - rect.left, y - rect.top, (m) => m.metadata?.ranura !== undefined && m.isPickable);
        return pick?.hit ? ranuras[pick.pickedMesh!.metadata.ranura] : null;
      };
      const marcarSobre = (r: typeof ranuras[number] | null) => {
        if (sobre) sobre.malla.metadata.sobre = false;
        sobre = r; if (r) r.malla.metadata.sobre = true;
      };
      const iniciarArrastre = (sku: string, e: PointerEvent, b: HTMLElement) => {
        if (quedan[sku] === 0) return;
        elegido = sku; pintarBandeja();
        const x0 = e.clientX, y0 = e.clientY;
        let activo = false;
        const mover = (ev: PointerEvent) => {
          if (!activo && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) {
            activo = true;
            fantasma = el('div', { class: 'fantasma-arrastre' }, el('img', { src: imagenProducto(sku), alt: '' }));
            document.body.append(fantasma);
          }
          if (!activo || !fantasma) return;
          fantasma.style.transform = `translate(${ev.clientX}px, ${ev.clientY}px) translate(-50%, -60%) rotate(-4deg)`;
          marcarSobre(ranuraEn(ev.clientX, ev.clientY));
        };
        const soltar = (ev: PointerEvent) => {
          window.removeEventListener('pointermove', mover); window.removeEventListener('pointerup', soltar);
          if (!activo) return;
          fantasma?.remove(); fantasma = null;
          const r = ranuraEn(ev.clientX, ev.clientY);
          marcarSobre(null);
          if (r && colocar(r, sku)) { pintarBandeja(); mostrarPanel(); avisarLleno(); }
          else ui.aviso('info', 'Suéltelo sobre un recuadro de luz', ' Arrastre el producto hasta un espacio libre de la repisa.');
        };
        window.addEventListener('pointermove', mover); window.addEventListener('pointerup', soltar);
        b.setPointerCapture?.(e.pointerId); b.releasePointerCapture?.(e.pointerId);
      };

      function pintarBandeja() {
        bandeja.replaceChildren(...Object.keys(quedan).map((s) => {
          const b = el('button', { type: 'button', class: elegido === s ? 'activo' : '', disabled: quedan[s] === 0, 'aria-pressed': elegido === s ? 'true' : 'false' },
            el('img', { src: imagenProducto(s), alt: '' }), el('span', {}, `${CATALOGO[s].marca} ${CATALOGO[s].contenido}`), el('span', { class: 'quedan' }, `Quedan ${quedan[s]}`));
          b.addEventListener('pointerdown', (e) => iniciarArrastre(s, e as PointerEvent, b));
          b.onclick = () => { if (quedan[s] > 0) { elegido = s; pintarBandeja(); ui.tarea('Ahora toque un recuadro de luz en la repisa'); ui.estado(`Elegido: ${CATALOGO[s].marca} ${CATALOGO[s].contenido}`, `${llenas()} de 9`); } };
          return b;
        }));
      }
      const extra = el('div', { class: 'extra-planograma' }, referencia, el('p', { class: 'referencia__titulo titulo-bandeja' }, 'Sus productos · arrástrelos o tóquelos'), bandeja);
      function mostrarPanel() {
        ui.panel({
          icono: 'caja',
          titulo: 'Acomode el arroz según el planograma',
          texto: 'El <b>planograma</b> dice dónde va cada producto. Aquí: primero <b>Diana 500 g</b>, luego <b>Diana 1000 g</b> (mismo bloque de marca, de menor a mayor gramaje) y al final <b>Roa</b>.<br><b>Arrastre</b> cada producto hasta un <b>recuadro de luz</b> de la repisa, o tóquelo y luego toque el recuadro.',
          extra,
          acciones: [{ texto: 'Revisar mi trabajo', icono: 'ok', desactivado: llenas() < 9, alHacer: () => revisar() }],
          leer: llenas() === 0,
        });
        ui.tarea(llenas() < 9 ? 'Lleve cada paquete a un recuadro de luz de la repisa' : 'Toque «Revisar mi trabajo»');
        ui.estado(elegido ? `Elegido: ${CATALOGO[elegido].marca} ${CATALOGO[elegido].contenido}` : 'Elija o arrastre un producto', `${llenas()} de 9`);
      }
      const avisarLleno = () => { if (llenas() === 9) ui.aviso('info', 'Todos los espacios están llenos', ' Toque «Revisar mi trabajo».'); };
      pintarBandeja(); mostrarPanel();

      let marcasError: { dispose(): void }[] = [];
      let terminado: () => void = () => {};
      const finPromesa = new Promise<'fin'>((r) => (terminado = () => r('fin')));
      const revisar = () => {
        marcasError.forEach((m) => m.dispose()); marcasError = [];
        const mal = ranuras.filter((r) => r.cara?.sku !== ORDEN[r.i]);
        revisiones++;
        if (mal.length === 0) { terminado(); return; }
        marcasError = mal.map((r) => mundo.resaltar([r.cara!.unidades[0]], 'error', `Espacio ${r.i + 1}`));
        sonido.fallo();
        const nom = (s: string) => `${CATALOGO[s].marca} ${CATALOGO[s].contenido}`;
        // razones fijas (así cada una tiene su audio ya generado)
        const RAZON = {
          bloqueRoa: 'Aquí empieza el bloque de <b>Roa</b>: los productos Diana deben quedar juntos, a la izquierda, para no partir el bloque de marca.',
          roaEntreDiana: '<b>Roa</b> es otra marca: va al final, en su propio bloque. Si queda entre los Diana, <b>rompe el bloque de marca</b> y el cliente no encuentra fácil su producto.',
          grandeAntes: 'El de <b>1000 gramos</b> va después del de 500: se ordena <b>de menor a mayor gramaje</b>, de izquierda a derecha.',
          chicoDespues: 'El de <b>500 gramos</b> va antes, a la izquierda: primero el <b>menor gramaje</b>.',
        };
        const porQue = (puesto: string, debe: string) => {
          const mP = CATALOGO[puesto].marca, mD = CATALOGO[debe].marca;
          if (mP !== mD && mD === 'Roa') return RAZON.bloqueRoa;
          if (mP !== mD) return RAZON.roaEntreDiana;
          return /1000/.test(puesto) ? RAZON.grandeAntes : RAZON.chicoDespues;
        };
        const razones = mal.map((r) => porQue(r.cara!.sku, ORDEN[r.i]));
        // Comparación visual: lo que puso y lo que dice el planograma, espacio por espacio (poco texto).
        const malos = new Set(mal.map((r) => r.i));
        const celda = (sku: string, i: number, tipo: 'puso' | 'debe') => el('figure', { class: `revision__celda${malos.has(i) ? (tipo === 'puso' ? ' revision__celda--mal' : ' revision__celda--debe') : ''}`, title: nom(sku) },
          el('img', { src: imagenProducto(sku), alt: nom(sku) }), el('figcaption', {}, el('b', {}, CATALOGO[sku].marca.replace(/^Grupo /, '')), CATALOGO[sku].contenido));
        // reglas que se rompieron (cortas; la voz lee la explicación completa)
        const CORTA: Record<string, string> = {
          [RAZON.bloqueRoa]: '<b>Roa</b> va al final, en su propio bloque: no se mezcla con Diana.',
          [RAZON.roaEntreDiana]: '<b>Roa</b> va al final, en su propio bloque: no se mezcla con Diana.',
          [RAZON.grandeAntes]: '<b>Diana</b> va de menor a mayor: primero <b>500 g</b>, luego <b>1000 g</b>.',
          [RAZON.chicoDespues]: '<b>Diana</b> va de menor a mayor: primero <b>500 g</b>, luego <b>1000 g</b>.',
        };
        const reglas = [...new Set(razones.map((t) => CORTA[t]))];
        const contenido = el('div', { class: 'revision' },
          el('p', { class: 'revision__rotulo' }, 'Usted puso'),
          el('div', { class: 'revision__fila' }, ...ranuras.map((r) => celda(r.cara!.sku, r.i, 'puso'))),
          el('p', { class: 'revision__rotulo' }, 'Planograma'),
          el('div', { class: 'revision__fila' }, ...ORDEN.map((s, i) => celda(s, i, 'debe'))),
          el('div', { class: 'revision__reglas' }, ...reglas.map((t) => el('p', { html: t }))),
          el('p', { class: 'nota' }, 'En la repisa están marcados en rojo: tóquelos para quitarlos.'));
        void ui.modal({
          icono: 'error', kicker: `Revisión ${revisiones}`, titulo: mal.length === 1 ? 'Hay un producto fuera de lugar' : `Hay ${mal.length} productos fuera de lugar`,
          contenido,
          acciones: [{ texto: 'Corregir', icono: 'flecha' }],
          leer: false,
        });
        void voz.leer(['Revise los productos marcados en rojo.', ...new Set(razones)]);
      };
      ui.ayuda(() => {
        pistas++;
        const r = ranuras.find((x) => x.cara?.sku !== ORDEN[x.i]);
        if (!r) return;
        const c = ex.punto(centroRanura(r.i), 0.1, z + 0.135);
        const m = mundo.luz(c, [ANCHO - 0.02, 0.16, 0.27], `Aquí va: ${CATALOGO[ORDEN[r.i]].marca} ${CATALOGO[ORDEN[r.i]].contenido}`);
        setTimeout(() => m.dispose(), 4500);
      });

      while (true) {
        const t = await Promise.race([esperarToque({ mundo }), finPromesa]);
        if (t === 'fin') break;
        if (!t) continue;
        if (t.dato.ranura !== undefined || t.dato.enRanura !== undefined) {
          const r = ranuras[t.dato.ranura ?? t.dato.enRanura];
          if (r.cara) {
            quedan[r.cara.sku]++; ex.quitar(r.cara); r.cara = null; r.malla.isPickable = true; r.malla.visibility = 1;
            marcasError.forEach((m) => m.dispose()); marcasError = [];
            ui.aviso('info', 'Producto retirado', ' Volvió a la lista.');
          } else if (!elegido) {
            ui.aviso('info', 'Primero elija un producto', ' Toque o arrastre uno de los productos de la lista.');
          } else colocar(r, elegido);
          pintarBandeja(); mostrarPanel(); avisarLleno();
        }
      }
      mundo.alTocar = null;
      ui.tarea(null);
      marcasError.forEach((m) => m.dispose());
      ranuras.forEach((r) => r.malla.dispose());
      for (const c of ex.caras) c.unidades.forEach((u) => { u.isPickable = false; u.metadata.tocable = false; });
      const brillo = mundo.resaltar(ex.caras.map((c) => c.unidades[0]), 'ok', '¡Planograma correcto!');
      ui.ocultarPanel();
      ui.aviso('ok', '¡Planograma correcto!', ' Bloques de marca juntos y de menor a mayor gramaje.');
      await espera(1600);
      brillo.dispose();

      const errPrecio = await preciosCorrectos(ctx, ex);
      return { puntaje: 100 - (revisiones - 1) * 12 - pistas * 5 - errPrecio * 8, detalle: `${revisiones} revisión(es), ${pistas} pista(s), ${errPrecio} etiqueta(s) equivocada(s)` };
    } finally {
      ui.tarea(null);
      ex.limpiar();
      original.forEach((m) => m.setEnabled(true));
    }
  },
};

/** Elija la etiqueta correcta: aparecen tres en cámara, una sola está bien; la elegida vuela al riel. */
async function preciosCorrectos({ mundo, ui }: Contexto, ex: Exhibidor): Promise<number> {
  const bloques = [0, 3, 6].map((i) => ({ sku: ORDEN[i], s: centroRanura(i) }));
  const otros = ['DIANA_Arroz500', 'DIANA_Arroz1000', 'ROA_Arroz1000', 'FLORHUILA_Arroz1000'];
  let errores = 0;
  ui.ocultarPanel();
  await new Promise<void>((fin) => ui.panel({
    icono: 'etiqueta', etiqueta: 'Chequeo de precios',
    titulo: 'Ahora, el precio correcto',
    texto: 'Cada producto necesita su <b>etiqueta de precio</b> en el riel, justo debajo. Le mostraremos <b>tres etiquetas</b>: solo una está bien. Revise el <b>nombre</b>, el <b>precio</b> y el <b>PUM</b> (precio por unidad de medida).',
    acciones: [{ texto: 'Empezar', icono: 'flecha', alHacer: () => fin() }],
  }));

  for (let b = 0; b < bloques.length; b++) {
    const { sku, s } = bloques[b];
    const p = CATALOGO[sku];
    const destino: P3 = ex.puntoEtiqueta(s);
    ui.ocultarPanel();
    // la cámara baja hasta quedar frente al riel
    const ojo = ex.punto(s + 0.22, -1.05, destino[2] + 0.32);
    await mundo.toma(b2w(ojo), b2w([destino[0], destino[1], destino[2] + 0.06]), { ms: 1500, curva: 'arco', fov: 0.72 });
    const guia = mundo.luz(destino, [0.11, 0.03, 0.06], 'Aquí va la etiqueta');
    const malPrecio = Math.round((p.precio * (b === 1 ? 0.88 : 1.14)) / 50) * 50;
    const otro = otros.find((x) => x !== sku && CATALOGO[x].marca !== p.marca) ?? otros.find((x) => x !== sku)!;
    const malas: { v: VarianteEtiqueta; por: string; dicho: string }[] = [
      { v: { sku, precio: malPrecio }, por: `El precio no coincide con el del sistema (${pesos(p.precio)}). Un precio errado genera reclamos y pérdidas.`, dicho: 'El precio no coincide con el del sistema. Un precio errado genera reclamos y pérdidas.' },
      { v: { sku, pum: false }, por: 'Le falta el PUM (precio por unidad de medida). Es obligatorio: le permite al cliente comparar.', dicho: 'Le falta el PUM (precio por unidad de medida). Es obligatorio: le permite al cliente comparar.' },
      { v: { sku: otro }, por: `Esa etiqueta es de ${CATALOGO[otro].marca} ${CATALOGO[otro].contenido}, no de este producto.`, dicho: 'Esa etiqueta es de otro producto.' },
    ];
    const elegidas = [malas[b % 3], malas[(b + 1) % 3]];
    const opciones = [{ v: { sku } as VarianteEtiqueta, por: '', dicho: '' }, ...elegidas].sort(() => Math.random() - 0.5);
    const correcta = opciones.findIndex((o) => !o.por);

    const tarjetas: Mesh[] = [];
    const q = mundo.mirandoCamara();
    const xs = [-0.172, 0, 0.172];
    for (let i = 0; i < 3; i++) {
      const t = mundo.tarjeta(`tarjeta_${b}_${i}`, texturaEtiqueta(mundo.scene, `tex_${b}_${i}`, opciones[i].v), 0.156, 0.078);
      t.rotationQuaternion = q.clone();
      const fin = mundo.delanteCamara(0.7, xs[i], -0.01);
      t.position = mundo.delanteCamara(0.7, xs[i], -0.5);
      t.isPickable = true; t.metadata = { tocable: true, tarjeta: i };
      tarjetas.push(t);
      mundo.mover(t, { p: fin }, 650 + i * 120, 'salida');
    }
    // Consulta del sistema (como en el POS): con qué datos se compara cada etiqueta, y cómo se calcula el PUM.
    const fila = (nombre: string, valor: string) => el('div', { class: 'sistema__fila' }, el('span', {}, nombre), el('b', {}, valor), el('small', { class: 'sistema__nota' }));
    const filas = {
      producto: fila('Producto', `${p.marca} · ${p.nombre} ${p.contenido}`),
      precio: fila('Precio', pesos(p.precio)),
      pum: fila('PUM', pum(sku).replace('PUM: ', '')),
    };
    const sistema = el('div', { class: 'sistema' },
      el('p', { class: 'sistema__titulo' }, 'Consulta del sistema'),
      filas.producto, filas.precio, filas.pum,
      el('p', { class: 'sistema__formula', html: `<b>¿Cómo se revisa el PUM?</b> Precio ÷ contenido = ${pesos(p.precio)} ÷ ${cantidad(p.contenido)} ${unidad(p.contenido)} = <b>${pum(sku).replace('PUM: ', '')}</b>. La etiqueta debe decir lo mismo.` }));
    /** Marca en rojo el dato del sistema que no coincide con la etiqueta elegida. */
    const marcarDiferencia = (v: VarianteEtiqueta) => {
      const mal = (f: HTMLElement, nota: string) => { f.classList.remove('sistema__fila--mal'); void f.offsetWidth; f.classList.add('sistema__fila--mal'); (f.lastChild as HTMLElement).textContent = nota; };
      if (v.sku !== sku) mal(filas.producto, `La etiqueta dice: ${CATALOGO[v.sku].marca} ${CATALOGO[v.sku].contenido}`);
      if (v.precio !== undefined && v.precio !== p.precio) { mal(filas.precio, `La etiqueta dice: ${pesos(v.precio)}`); mal(filas.pum, `La etiqueta dice: ${pum(sku, v.precio).replace('PUM: ', '')}`); }
      if (v.pum === false) mal(filas.pum, 'La etiqueta no tiene PUM');
    };
    const lista = el('div', { class: 'opciones' });
    let resolverEleccion: (k: number) => void = () => {};
    opciones.forEach((_, i) => {
      const btn = el('button', { class: 'opcion', type: 'button' }, el('span', { class: 'letra' }, String.fromCharCode(65 + i)), el('span', {}, ['Etiqueta de la izquierda', 'Etiqueta del centro', 'Etiqueta de la derecha'][i]));
      btn.onclick = () => resolverEleccion(i);
      lista.append(btn);
    });
    ui.panel({
      icono: 'etiqueta', etiqueta: `Etiqueta ${b + 1} de ${bloques.length}`,
      titulo: `¿Cuál es la etiqueta de ${p.marca} ${p.contenido}?`,
      texto: `Precio en el sistema: <b>${pesos(p.precio)}</b>. Toque la etiqueta correcta en la pantalla o elíjala aquí.`,
      extra: el('div', {}, sistema, lista),
      voz: ['¿Cuál es la etiqueta correcta de este producto?', 'Compare el nombre, el precio en el sistema y el PUM. Toque la etiqueta correcta en la pantalla o elíjala aquí.'],
    });
    ui.tarea('Elija la etiqueta correcta (nombre, precio y PUM)', 'etiqueta');
    ui.ayuda(() => ui.aviso('info', 'Pista', ' Revise tres cosas: que el nombre sea el del producto, que el precio sea igual al del sistema y que tenga el PUM abajo.', 6500));
    let tocadas = 0;
    let malMarca: { dispose(): void } | null = null;
    while (true) {
      const k = await new Promise<number>((r) => {
        resolverEleccion = (i) => r(i);
        mundo.alTocar = (m) => { if (m?.metadata?.tarjeta !== undefined) r(m.metadata.tarjeta); };
      });
      malMarca?.dispose();
      const btn = lista.children[k] as HTMLButtonElement;
      if (k === correcta) { btn.classList.add('correcta'); break; }
      tocadas++; errores++;
      btn.classList.add('incorrecta'); btn.disabled = true; tarjetas[k].isPickable = false;
      malMarca = mundo.resaltar([tarjetas[k]], 'error');
      marcarDiferencia(opciones[k].v);
      const t = tarjetas[k], p0 = t.position.clone();
      mundo.animar(420, (e) => { t.position.copyFrom(p0.add(mundo.cam.getDirection(Vector3.Right()).scale(Math.sin(e * Math.PI * 6) * 0.012 * (1 - e)))); }, 'lineal');
      ui.aviso('error', 'Esa no es', ' ' + opciones[k].por, 6500, ['Esa no es.', opciones[k].dicho]);
      // con dos fallos ya no quedan opciones por probar: se muestra cuál era (sin decir «¡Correcto!»)
      if (tocadas >= 2) break;
    }
    malMarca?.dispose();
    mundo.alTocar = null;
    ui.tarea(null);
    const buena = tarjetas[correcta];
    const ok = mundo.resaltar([buena], 'ok');
    (lista.children[correcta] as HTMLElement).classList.add('correcta');
    if (tocadas >= 2) await ui.aviso('info', 'Esta es la etiqueta correcta', ' Nombre, precio y PUM coinciden con el producto.', 5200);
    else await ui.aviso('ok', '¡Correcto!', ' Nombre, precio y PUM coinciden.', 2800);
    await ui.trasLaVoz();
    tarjetas.forEach((t, i) => { if (i !== correcta) mundo.mover(t, { p: t.position.add(mundo.cam.getDirection(Vector3.Up()).scale(-0.6)), esc: 0.6 }, 500, 'entrada').then(() => t.dispose()); });
    await espera(700);
    ok.dispose(); guia.dispose();
    ui.ocultarPanel();
    const qRiel = Quaternion.FromEulerAngles(0, ex.giro, 0);
    await mundo.mover(buena, { p: b2w(destino), q: qRiel, esc: 0.6 }, 1100, 'cine');
    buena.dispose();
    const e = ex.etiqueta(sku, s);
    const flash = mundo.resaltar([e.malla as AbstractMesh], 'ok');
    await espera(650); flash.dispose();
  }
  await mundo.ver(VISTAS.planograma, 1500, { curva: 'arco' });
  ui.aviso('ok', '¡Excelente!', ' Cada producto tiene su precio correcto y visible.');
  await espera(1400);
  return errores;
}
