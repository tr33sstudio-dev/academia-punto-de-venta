import type { Actividad } from './tipos';
import { esperarToque, espera } from './tipos';
import { VISTAS, ISLAS, RANURAS } from '../datos/tienda';
import { b2w } from '../core/mundo';
import { el } from '../ui/ui';
import { voz } from '../ui/voz';
import { ICONO } from '../ui/iconos';
import { Vector3, Matrix, MeshBuilder, StandardMaterial, Color3, type Mesh, type AbstractMesh, type TransformNode } from '@babylonjs/core';

type IdRanura = typeof RANURAS[number]['id'];
const R = Object.fromEntries(RANURAS.map((r) => [r.id, r])) as Record<IdRanura, typeof RANURAS[number]>;
const vecinas = (a: IdRanura, b: IdRanura) => {
  const x = R[a], y = R[b];
  return (x.col === y.col && Math.abs(x.fila - y.fila) === 1) || (x.fila === y.fila && x.col !== y.col);
};

interface Regla { titulo: string; por: string; pts: number; cumple: (en: Record<string, IdRanura>) => boolean; estands: string[] }
const REGLAS: Regla[] = [
  { titulo: 'La Huerta cerca de la entrada', por: 'Lo fresco y colorido al entrar da imagen de tienda fresca y despierta el apetito.', pts: 20, estands: ['huerta'],
    cumple: (en) => R[en.huerta].col === 0 },
  { titulo: 'Snacks junto a las cajas', por: 'Son compras por impulso: se venden más donde el cliente espera para pagar.', pts: 20, estands: ['snacks'],
    cumple: (en) => en.snacks === 'F1' },
  { titulo: 'Licores en la fila de adelante', por: 'Son productos de alto valor: deben estar a la vista del personal de cajas.', pts: 15, estands: ['licores'],
    cumple: (en) => R[en.licores].fila === 0 },
  { titulo: 'Mascotas al fondo', por: 'Es una categoría de destino: el cliente la busca y, en el camino, ve más productos.', pts: 15, estands: ['mascotas'],
    cumple: (en) => R[en.mascotas].fila === 2 },
  { titulo: 'Cuidado personal lejos de la Huerta', por: 'Los productos de aseo e higiene no se ponen junto a los alimentos frescos.', pts: 15, estands: ['cuidado', 'huerta'],
    cumple: (en) => !vecinas(en.cuidado, en.huerta) },
  { titulo: 'Abarrotes lejos de la entrada', por: 'Son productos básicos: si están al fondo, el cliente recorre toda la tienda.', pts: 15, estands: ['abarrotes'],
    cumple: (en) => R[en.abarrotes].col === 1 },
];
/** Arreglo inicial desordenado (puntaje bajo, para que haya mucho por mejorar). */
const INICIAL: Record<string, IdRanura> = { mascotas: 'F1', abarrotes: 'M1', snacks: 'B1', huerta: 'F2', licores: 'M2', cuidado: 'B2' };
/** Después de este número de intentos sin 100 puntos, se ofrece ver la solución (la tienda se organiza sola). */
const INTENTOS_SOLUCION = 3;
/** Única distribución que cumple todas las reglas (para la pista de «Ayuda»). */
const SOLUCION: Record<string, IdRanura> = { snacks: 'F1', licores: 'F2', huerta: 'M1', abarrotes: 'M2', mascotas: 'B1', cuidado: 'B2' };
/** Cómo está la tienda en Blender. */
const ORIGINAL: Record<string, IdRanura> = { snacks: 'F1', huerta: 'M1', licores: 'B1', mascotas: 'F2', cuidado: 'M2', abarrotes: 'B2' };

/** Paso 8: Distribuya la tienda desde una vista cenital. */
export const distribucion: Actividad = {
  id: 'distribucion',
  titulo: 'Distribuya la tienda',
  lugar: 'Vista cenital de toda la tienda',
  icono: 'mapa',
  aprendera: ['Cómo la ubicación de cada estand cambia lo que el cliente compra.', 'Categorías de impulso, de destino y de alto valor.', 'Qué productos no deben ir juntos.'],
  minutos: 5,
  clave: 'La distribución guía el recorrido del cliente: frescos al entrar, impulso junto a las cajas, destino al fondo y alto valor a la vista.',
  async ejecutar({ mundo, ui }) {
    const estands: Record<string, { raiz: TransformNode | AbstractMesh; mallas: AbstractMesh[]; etiqueta: ReturnType<typeof mundo.anclar>; div: HTMLElement }> = {};
    for (const isla of ISLAS) {
      const mallas = mundo.estand(isla.id);
      const raiz = (mundo.nodo('STAND_' + isla.id) as TransformNode | null) ?? mallas[0];
      if (!raiz || !mallas.length) continue;
      mallas.forEach((m) => { m.unfreezeWorldMatrix(); m.isPickable = true; m.metadata = { ...(m.metadata ?? {}), tocable: true, isla: isla.id }; });
      raiz.unfreezeWorldMatrix?.();
      const div = el('div', { class: 'etiqueta-estand' });
      div.innerHTML = `<div><i style="background:${isla.color}22;color:${isla.color}">${isla.icono}</i>${isla.nombre}</div>`;
      const c = mundo.caja(mallas).centro;
      estands[isla.id] = { raiz, mallas, etiqueta: mundo.anclar(div, new Vector3(c.x, 2.6, c.z)), div };
    }
    const en: Record<string, IdRanura> = { ...ORIGINAL };

    const centroEstand = (id: string) => mundo.caja(estands[id].mallas).centro;
    /** Mueve el estand para que su centro quede en el punto (mundo), opcionalmente elevado. */
    const ubicar = (id: string, destino: Vector3, alto = 0) => {
      const e = estands[id];
      const actual = centroEstand(id);
      const delta = new Vector3(destino.x - actual.x, 0, destino.z - actual.z);
      const padre = e.raiz.parent as TransformNode | null;
      const local = padre ? Vector3.TransformNormal(delta, Matrix.Invert(padre.getWorldMatrix())) : delta;
      e.raiz.position.addInPlace(local);
      const yBase = (e.raiz.metadata?.yBase ?? e.raiz.position.y) as number;
      e.raiz.metadata = { ...(e.raiz.metadata ?? {}), yBase };
      const altoLocal = padre ? Vector3.TransformNormal(new Vector3(0, alto, 0), Matrix.Invert(padre.getWorldMatrix())).y : alto;
      e.raiz.position.y = yBase + altoLocal;
      e.raiz.computeWorldMatrix(true); e.mallas.forEach((m) => m.computeWorldMatrix(true));
      e.etiqueta.punto.set(destino.x, 2.6 + alto, destino.z);
    };
    const enRanura = (r: IdRanura) => b2w([R[r].c[0], R[r].c[1], 0]);
    const animarA = (id: string, r: IdRanura, ms = 700) => {
      const desde = centroEstand(id), hasta = enRanura(r);
      return mundo.animar(ms, (e) => ubicar(id, Vector3.Lerp(desde, hasta, e), Math.sin(e * Math.PI) * 0.9), 'suave');
    };

    // 1) Toma: grúa hasta la vista cenital
    ui.ocultarPanel();
    mundo.miradaLibre = false;
    await mundo.ver(VISTAS.panoramica, 1600, { curva: 'grua' });
    mundo.verTecho(false);
    await mundo.ver({ ojo: VISTAS.cenital[0], obj: VISTAS.cenital[1], fov: 0.5 }, 2600, { curva: 'grua', alto: 6, ease: 'cine' });
    // alfombras luminosas bajo cada ranura (neutras al acomodar; verde/rojo al evaluar)
    const alfombras: Record<IdRanura, { malla: Mesh; mat: StandardMaterial }> = {} as any;
    for (const r of RANURAS) {
      const malla = MeshBuilder.CreateGround('alfombra_' + r.id, { width: 8.6, height: 2.3 }, mundo.scene);
      malla.position = b2w([r.c[0], r.c[1], 0.1]); malla.isPickable = false;
      const mat = new StandardMaterial('mat_alfombra_' + r.id, mundo.scene);
      mat.disableLighting = true; mat.emissiveColor = new Color3(1, 0.88, 0); mat.alpha = 0.1;
      malla.material = mat;
      alfombras[r.id] = { malla, mat };
    }
    const pintarAlfombras = (estado: 'neutro' | 'resultado') => {
      for (const r of RANURAS) {
        const { mat } = alfombras[r.id];
        if (estado === 'neutro') { mat.emissiveColor = new Color3(1, 0.88, 0); mat.alpha = 0.1; continue; }
        const id = Object.keys(en).find((k) => en[k] === r.id)!;
        const ok = REGLAS.filter((x) => x.estands.includes(id)).every((x) => x.cumple(en));
        mat.emissiveColor = ok ? new Color3(0.24, 0.86, 0.59) : new Color3(1, 0.36, 0.3); mat.alpha = 0.6;
      }
    };
    const marcas = [
      mundo.anclar(Object.assign(el('div', { class: 'marca-mapa' }), { innerHTML: '<div>← Entrada</div>' }), b2w([-30.2, 51.4, 0])),
      mundo.anclar(Object.assign(el('div', { class: 'marca-mapa' }), { innerHTML: '<div>Cajas</div>' }), b2w([-28.0, 47.6, 0])),
      mundo.anclar(Object.assign(el('div', { class: 'marca-mapa' }), { innerHTML: '<div>Fondo de la tienda</div>' }), b2w([-18.0, 61.0, 0])),
    ];
    // 2) "Así está hoy": desordenar con animación
    await espera(400);
    ui.aviso('info', 'Vamos a reorganizar', ' Revolvimos los estands. Su tarea es ubicarlos donde más venden.', 3500);
    await Promise.all(ISLAS.map((isla, i) => espera(i * 140).then(() => animarA(isla.id, INICIAL[isla.id], 900))));
    Object.assign(en, INICIAL);

    let elegido: string | null = null;
    /** Estands que quedaron bien en la última evaluación (solo se marcan en verde: se pueden seguir moviendo,
     *  porque a veces un estand «bien» ocupa el único lugar posible de otro y hay que cambiarlo). */
    const bienAntes = new Set<string>();
    const nombre = (id: string) => ISLAS.find((i) => i.id === id)?.nombre ?? id;
    const bienUbicado = (id: string) => REGLAS.filter((r) => r.estands.includes(id) && r.estands[0] === id).every((r) => r.cumple(en))
      && REGLAS.some((r) => r.estands[0] === id);
    const pintar = () => { for (const [id, e] of Object.entries(estands)) { e.div.classList.toggle('elegido', id === elegido); e.div.classList.toggle('fijo', bienAntes.has(id)); } };
    /** Al dejar un estand en un buen lugar, la voz explica por qué va ahí. */
    const explicar = (antes: Record<string, boolean>, movidos: string[]) => {
      const nuevo = movidos.find((id) => !antes[id] && bienUbicado(id));
      if (!nuevo) return;
      const r = REGLAS.find((x) => x.estands[0] === nuevo)!;
      ui.aviso('ok', `¡Buen lugar para ${nombre(nuevo)}!`, ' ' + r.por, 5200, false);
      void voz.leer(['Buen lugar para este estand.', r.titulo, r.por]);
    };
    const intercambiar = async (a: string, destino: IdRanura) => {
      const b = Object.keys(en).find((k) => en[k] === destino)!;
      const origen = en[a];
      if (b === a) { await animarA(a, origen, 400); return; }
      const antes = Object.fromEntries(Object.keys(en).map((k) => [k, bienUbicado(k)]));
      en[a] = destino; en[b] = origen;
      await Promise.all([animarA(a, destino), animarA(b, origen)]);
      explicar(antes, [a, b]);
    };
    const puntaje = () => REGLAS.reduce((s, r) => s + (r.cumple(en) ? r.pts : 0), 0);

    // 3) arrastrar estands
    let arrastrado: string | null = null;
    mundo.arrastre = {
      alIniciar: (m) => {
        const id = m?.metadata?.isla as string | undefined;
        if (!id) return false;
        arrastrado = id; elegido = id; pintar();
        return true;
      },
      alMover: (x, y) => {
        if (!arrastrado) return;
        const p = mundo.pisoBajo(x, y);
        if (p) ubicar(arrastrado, p, 0.9);
      },
      alSoltar: async (x, y) => {
        const id = arrastrado; arrastrado = null;
        if (!id) return;
        const p = mundo.pisoBajo(x, y);
        let mejor: IdRanura = en[id], dMin = Infinity;
        if (p) for (const r of RANURAS) { const d = Vector3.Distance(p, enRanura(r.id)); if (d < dMin) { dMin = d; mejor = r.id; } }
        elegido = null; pintar();
        await intercambiar(id, dMin < 6 ? mejor : en[id]);
      },
    };

    const lista = el('div', { class: 'reglas' });
    const pintarReglas = (mostrarResultado: boolean) => {
      lista.replaceChildren(...REGLAS.map((r) => {
        const ok = r.cumple(en);
        const d = el('div', { class: `regla ${mostrarResultado ? (ok ? 'bien' : 'mal') : ''}` });
        d.innerHTML = `<i>${mostrarResultado ? (ok ? ICONO.ok : ICONO.no) : ICONO.info}</i><div><b>${r.titulo}</b>${mostrarResultado ? `<small>${r.por}</small>` : ''}</div><span class="pts">${mostrarResultado ? (ok ? '+' + r.pts : '0') : r.pts + ' pts'}</span>`;
        return d;
      }));
    };
    let revisiones = 0, mejor = 0;
    /** Organiza la tienda sola (la única distribución que cumple todas las reglas) y explica por qué. */
    const mostrarSolucion = async () => {
      ui.ocultarPanel();
      const ids = Object.keys(SOLUCION).filter((id) => estands[id]);
      await Promise.all(ids.map((id, k) => espera(k * 160).then(() => animarA(id, SOLUCION[id], 1000))));
      Object.assign(en, SOLUCION);
      pintarAlfombras('resultado');
      bienAntes.clear(); ids.forEach((id) => bienAntes.add(id)); pintar();
      for (const e of Object.values(estands)) { e.div.classList.add('bien'); e.div.classList.remove('mal'); }
      pintarReglas(true);
      await new Promise<void>((fin) => ui.panel({
        icono: 'trofeo', etiqueta: 'Así debe quedar', titulo: 'La distribución con todo en verde',
        texto: 'Mire cómo quedó: <b>Snacks</b> junto a las cajas, <b>Licores</b> adelante a la vista del personal, <b>La Huerta</b> cerca de la entrada, <b>Abarrotes</b> lejos de la entrada, <b>Mascotas</b> al fondo y <b>Cuidado personal</b> lejos de La Huerta.',
        extra: lista,
        acciones: [{ texto: 'Continuar', icono: 'flecha', alHacer: () => fin() }],
      }));
      pintarAlfombras('neutro');
      Object.values(estands).forEach((e) => { e.div.classList.remove('bien', 'mal'); });
    };
    /** Deja la tienda como estaba (las demás actividades usan la distribución original). */
    const restaurar = async () => {
      ui.ocultarPanel();
      await Promise.all(ISLAS.map((isla) => estands[isla.id] && animarA(isla.id, ORIGINAL[isla.id], 900)));
      Object.values(estands).forEach((e) => { e.etiqueta(); e.mallas.forEach((m) => { m.isPickable = false; m.metadata.tocable = false; }); });
      marcas.forEach((q) => q());
      Object.values(alfombras).forEach((a) => { a.mat.dispose(); a.malla.dispose(); });
      mundo.verTecho(true);
      mundo.miradaLibre = true;
      await mundo.ver(VISTAS.panoramica, 2200, { curva: 'grua' });
    };
    let terminado = false;
    try {
      for (;;) {
        pintarReglas(false);
        await new Promise<void>((fin) => {
          ui.panel({
            icono: 'mapa', etiqueta: revisiones ? `Intento ${revisiones + 1}` : 'Vista cenital',
            titulo: 'Ubique cada estand donde más vende',
            texto: '<b>Arrastre</b> un estand sobre otro para cambiarlos de lugar. También puede <b>tocar dos estands</b> para intercambiarlos. La entrada está a la izquierda y las cajas adelante.',
            extra: el('div', {}, el('p', { class: 'referencia__titulo' }, 'Lo que se evalúa'), lista),
            acciones: [{ texto: 'Evaluar mi distribución', icono: 'ok', alHacer: () => fin() }],
          });
          ui.ayuda(() => {
            const r = REGLAS.find((x) => !x.cumple(en));
            if (!r) { ui.aviso('ok', 'Va muy bien', ' Todas las reglas se cumplen. Toque «Evaluar».'); return; }
            // pista concreta: un estand fuera de su lugar y con cuál cambiarlo
            const a = r.estands.find((id) => en[id] !== SOLUCION[id]) ?? Object.keys(SOLUCION).find((id) => en[id] !== SOLUCION[id]);
            const b = a && Object.keys(en).find((k) => en[k] === SOLUCION[a]);
            const ids = a && b ? [a, b] : r.estands;
            const m = mundo.resaltar(ids.flatMap((id) => estands[id].mallas), 'guia', a && b ? `Cambie ${nombre(a)} por ${nombre(b)}` : r.titulo);
            if (a && b) ui.aviso('info', 'Pista', ` ${r.titulo}: cambie ${nombre(a)} por ${nombre(b)}.`, 5000, [r.titulo, 'Cambie los dos estands que le marcamos.']);
            setTimeout(() => m.dispose(), 4200);
          });
          // tocar dos estands para intercambiar
          (async () => {
            while (true) {
              const t = await esperarToque({ mundo });
              if (!t?.dato.isla) continue;
              const id = t.dato.isla as string;
              if (!elegido) { elegido = id; pintar(); continue; }
              if (elegido === id) { elegido = null; pintar(); continue; }
              const a = elegido; elegido = null; pintar();
              await intercambiar(a, en[id]);
            }
          })();
        });
        mundo.alTocar = null;
        revisiones++;
        const p = puntaje();
        mejor = Math.max(mejor, p);
        pintarAlfombras('resultado');
        for (const [id, e] of Object.entries(estands)) {
          const reglasDe = REGLAS.filter((r) => r.estands.includes(id));
          e.div.classList.toggle('bien', reglasDe.every((r) => r.cumple(en)));
          e.div.classList.toggle('mal', reglasDe.some((r) => !r.cumple(en)));
        }
        pintarReglas(true);
        // los bien ubicados se marcan en verde (sin bloquearlos)
        bienAntes.clear();
        for (const id of Object.keys(estands)) if (REGLAS.filter((r) => r.estands.includes(id)).every((r) => r.cumple(en))) bienAntes.add(id);
        pintar();
        const quedan = Object.keys(estands).filter((id) => !bienAntes.has(id)).map(nombre);
        // se acabaron los intentos y aún hay estands en rojo: la tienda se organiza sola, con su explicación
        const sinIntentos = p < 100 && revisiones >= INTENTOS_SOLUCION;
        const d = await new Promise<string>((fin) => { ui.panel({
          icono: p >= 85 ? 'trofeo' : 'mapa', etiqueta: `Resultado · intento ${revisiones}`,
          titulo: p === 100 ? '¡Distribución perfecta!' : p >= 70 ? 'Muy buena distribución' : 'Se puede mejorar',
          texto: `<span class="puntaje-grande"><b>${p}</b><span>/ 100 puntos</span></span>` + (sinIntentos ? 'Se acabaron los intentos. <b>Ahora verá cómo debe quedar la tienda</b>: los estands se acomodan solos en su lugar correcto.' : p < 100 ? `Revise: <b>${quedan.join(', ')}</b>. Puede cambiarlos con cualquier estand, también con los que están en <b>verde</b>: a veces el lugar correcto de uno lo ocupa otro que ya cumplía.` : ''),
          extra: lista,
          voz: sinIntentos ? ['Revise el resultado.', 'Se acabaron los intentos. Ahora verá cómo debe quedar la tienda.']
            : [p === 100 ? '¡Distribución perfecta!' : 'Revise el resultado.', p === 100 ? 'Todas las reglas se cumplen.' : 'Los estands en rojo no cumplen una regla. Puede cambiarlos con cualquier estand, también con los que están en verde.'],
          acciones: p === 100
            ? [{ id: 'seguir', texto: 'Continuar', icono: 'flecha', alHacer: () => fin('seguir') }]
            : sinIntentos
              ? []
              // terminar con estands en rojo: también se muestra cómo debía quedar
              : [{ id: 'mejorar', texto: 'Mover los que faltan', icono: 'repetir', alHacer: () => fin('mejorar') }, { id: 'seguir', texto: 'Terminar así', icono: 'flecha', tipo: 'secundario', alHacer: () => fin('solucion') }],
        });
        // sin intentos: cuando termina de leer el resultado (y deja verlo unos segundos), se organiza sola
        if (sinIntentos) void Promise.all([espera(4500), ui.trasLaVoz()]).then(() => fin('solucion'));
        });
        pintarAlfombras('neutro');
        Object.values(estands).forEach((e) => { e.div.classList.remove('bien', 'mal'); });
        if (d === 'solucion') { await mostrarSolucion(); break; }
        if (d === 'seguir') break;
      }
      terminado = true;
    } finally {
      mundo.arrastre = null; mundo.alTocar = null;
      Object.values(estands).forEach((e) => e.mallas.forEach((m) => { m.isPickable = false; }));
      // la vista cenital acompaña la narración hasta que termina; si algo falló, se restaura de una vez
      await ui.trasLaVoz();
      if (!terminado) await restaurar();
    }
    // la tienda organizada se queda en vista cenital durante «Actividad completada»; después vuelve a como estaba
    return { puntaje: Math.max(40, mejor - (revisiones - 1) * 4), detalle: `Mejor distribución: ${mejor}/100 en ${revisiones} intento(s)`, despues: restaurar };
  },
};
