import type { Actividad } from './tipos';
import { esperarToque, espera } from './tipos';
import { VISTAS, ZONAS } from '../datos/tienda';
import { ES_PC } from '../core/mundo';
import { voz } from '../ui/voz';
import type { Avatar } from '../ui/avatar';

/** Paso 1: aprender a usar la herramienta (tocar objetos, mover la cámara y usar los botones). Zona: cajas. */
export const induccion: Actividad = {
  id: 'induccion',
  titulo: 'Cómo usar esta herramienta',
  lugar: 'Zona de cajas',
  icono: 'mano',
  aprendera: ['Tocar objetos de la tienda con el dedo o con el mouse.', ES_PC ? 'Mirar alrededor arrastrando y acercarse con la rueda del mouse.' : 'Mirar alrededor deslizando el dedo.', 'Dónde encontrar la ayuda y la narración por voz.'],
  minutos: 2,
  sinPuntaje: true,
  clave: 'Siempre que tenga dudas, lea el panel: allí está lo que debe hacer. Si lo necesita, toque «Ayuda».',
  async ejecutar({ mundo, ui }) {
    await mundo.ver(VISTAS.cajas, 2200, { curva: 'grua' });
    const caja = mundo.mallas('Caja2_');
    mundo.tocables(caja, { parte: 'caja' });
    const marca = mundo.resaltar(mundo.mallas('Caja2_Cuerpo'), 'guia', 'Toque aquí');
    ui.panel({
      icono: 'mano',
      titulo: 'Toque la caja registradora',
      texto: 'Vamos a practicar. La caja registradora tiene un <b>contorno amarillo</b> y una flecha encima. Tóquela una vez con el dedo o haga clic con el mouse.',
    });
    ui.tarea('Toque la caja registradora (la que tiene la flecha amarilla)');
    ui.ayuda(() => ui.aviso('info', 'Pista', ' Busque la flecha amarilla que se mueve y toque el objeto que señala.'));
    while (true) {
      const t = await esperarToque({ mundo });
      if (t?.dato.parte === 'caja') break;
      ui.aviso('info', 'Casi', ' Toque justo sobre el objeto con contorno amarillo.');
    }
    ui.tarea(null);
    marca.dispose(); mundo.noTocables(caja);
    ui.aviso('ok', '¡Muy bien!', ' Así se tocan los objetos de la tienda.');
    await mundo.ver(VISTAS.cajasCerca, 1300, { curva: 'recta' });
    await espera(300);

    // Mirar alrededor
    await new Promise<void>((fin) => {
      let listo = false;
      const terminar = () => { if (listo) return; listo = true; clearInterval(vigia); fin(); };
      ui.panel({
        icono: 'ojo',
        etiqueta: 'Mire alrededor',
        titulo: ES_PC ? 'Mueva la cámara' : 'Mire alrededor',
        texto: ES_PC
          ? 'Mantenga presionado el botón del mouse y <b>arrastre</b> para mirar hacia los lados. Gire la <b>rueda del mouse</b> para acercarse o alejarse.<br>Si se pierde, haga doble clic o toque «Volver a la vista».'
          : 'Deslice el dedo sobre la tienda para <b>mirar hacia los lados</b>. Con dos dedos puede <b>acercarse</b>.',
        acciones: [{ texto: 'Ya lo probé, continuar', icono: 'flecha', alHacer: terminar }],
      });
      ui.estado('Pruebe moverse', 'Opcional');
      ui.tarea(ES_PC ? 'Arrastre con el mouse para mirar y use la rueda para acercarse' : 'Deslice el dedo para mirar alrededor', 'ojo');
      const vigia = setInterval(() => {
        if (mundo.desviado) { ui.estado('¡Eso es! Ya sabe mover la cámara', 'Listo'); }
      }, 300);
    });
    mundo.recentrar();
    ui.tarea(null);

    // Los botones de la barra: un cursor señala cada botón real mientras se explica
    const botones: { txt: RegExp; titulo: string; texto: string }[] = [
      { txt: /Explorar/, titulo: 'Explorar', texto: 'Le deja <b>caminar libremente</b> por la tienda cuando quiera. Al salir, vuelve a la actividad donde estaba.' },
      { txt: /Voz/, titulo: 'Voz', texto: 'Activa o apaga la <b>narración</b>: una voz le lee cada instrucción.' },
      { txt: /música/i, titulo: 'Música', texto: 'Enciende o apaga la <b>música de ambiente</b>.' },
      { txt: /Efectos/, titulo: 'Efectos', texto: 'Los <b>sonidos</b> de acierto y error.' },
      { txt: /Tamaño de letra/, titulo: 'Letra', texto: 'Agranda el <b>texto</b> si le cuesta leerlo.' },
      { txt: /Alto contraste/, titulo: 'Alto contraste', texto: 'Pone fondos sólidos y colores más fuertes para <b>ver mejor</b> los textos y los botones.' },
      { txt: /Conceptos/, titulo: 'Conceptos', texto: 'El <b>glosario</b> con todas las definiciones de la capacitación, para estudiar.' },
      { txt: /Mi progreso/, titulo: 'Mi progreso', texto: 'Muestra en qué <b>paso</b> va y sus resultados.' },
      { txt: /Ayuda/, titulo: 'Ayuda', texto: 'Le da una <b>pista</b> y le señala en la tienda dónde tocar.' },
    ];
    const chips = [...document.querySelectorAll('.barra .chip-btn')];
    for (let i = 0; i < botones.length; i++) {
      const b = botones[i];
      const objetivo = chips.find((c) => b.txt.test(c.textContent ?? '') || b.txt.test(c.getAttribute('title') ?? ''));
      // en celular, los botones secundarios están dentro de «Más»: se señala ese botón
      const visible = objetivo && objetivo.getBoundingClientRect().width > 0;
      const mas = document.querySelector('.barra .chip-btn--mas');
      const destino = visible ? objetivo : mas;
      const nota = visible ? '' : ' (está dentro del botón «Más»)';
      const quitar = destino ? ui.señalar(destino, `<b>${b.titulo}</b>${nota}: ${b.texto.replace(/<\/?b>/g, '')}`) : () => {};
      await new Promise<void>((fin) => ui.panel({
        icono: 'ayuda', etiqueta: `Sus herramientas · ${i + 1} de ${botones.length}`,
        titulo: `El botón «${b.titulo}»`, texto: b.texto + ' Mire el cursor amarillo arriba: le señala dónde está.',
        voz: [b.texto, 'Mire el cursor amarillo arriba: le señala dónde está.'],
        acciones: [{ texto: i < botones.length - 1 ? 'Siguiente botón' : 'Entendido, continuar', icono: 'flecha', alHacer: () => fin() }],
      }));
      quitar();
    }
    await new Promise<void>((fin) => ui.panel({
      icono: 'mano', etiqueta: 'Por último', titulo: 'Su tarea, siempre arriba',
      texto: 'Arriba, en el centro, siempre verá un <b>recuadro de luz</b> con lo que debe hacer en ese momento. Y en la tienda, los <b>recuadros iluminados</b> le muestran dónde va algo.',
      acciones: [{ texto: 'Entendido, continuar', icono: 'flecha', alHacer: () => fin() }],
    }));
    ui.tarea('Así se ve su tarea del momento');
    await espera(1800);
    ui.tarea(null);
    return { puntaje: 100, detalle: 'Completado' };
  },
};

/** Paso 2: recorrido guiado por los estands y juego final: ¿dónde busca el cliente cada producto? */
export const recorrido: Actividad = {
  id: 'recorrido',
  titulo: 'Conozca la tienda',
  lugar: 'Toda la tienda',
  icono: 'tienda',
  aprendera: ['Cómo está organizada la tienda (layout) por zonas y categorías.', 'Qué es el espacio natural de cada categoría y qué son los productos de destino.', 'Ubicar rápido cada estand: neveras, frescos, carnes, despensa, panadería y góndolas.'],
  minutos: 4,
  sinPuntaje: true,
  clave: 'El layout de la tienda organiza el recorrido del cliente: cada categoría tiene su espacio natural, y los productos de destino van al fondo para que el cliente recorra la tienda.',
  async ejecutar({ mundo, ui }) {
    type Parada = { titulo: string; texto: string; ir: () => Promise<void>; estand?: string | string[]; rotulos?: typeof ZONAS; icono?: 'tienda' | 'mapa' | 'caja' | 'ojo' };
    const paradas: Parada[] = [
      { titulo: 'La entrada', icono: 'tienda', texto: 'Así ve la tienda un cliente cuando entra. Esto es el <b>canal moderno</b>: muchas categorías bajo un mismo techo. A la izquierda están las <b>cajas</b>: allí también se vende, con <b>exhibiciones adicionales</b> de impulso.',
        ir: () => mundo.ver(VISTAS.entrada, 2200, { curva: 'grua' }) },
      { titulo: 'El layout de la tienda', icono: 'mapa', texto: 'El <b>layout</b> es la distribución física: góndolas, pasillos, neveras y cajas. Cada <b>categoría</b> tiene su <b>espacio natural</b>, así el cliente encuentra rápido lo que busca.', rotulos: ZONAS,
        ir: async () => { await mundo.ver(VISTAS.panoramica, 1500, { curva: 'arco', fov: 1.0 }); mundo.verTecho(false); await mundo.ver(VISTAS.aerea, 2600, { curva: 'grua', fov: 0.85, ease: 'cine' }); } },
      { titulo: 'La Huerta', icono: 'ojo', estand: 'huerta', texto: 'Frutas y verduras: color y frescura. Suele estar <b>cerca de la entrada</b>: da una primera impresión de tienda fresca y mejora la <b>experiencia de compra</b>.',
        ir: async () => { await mundo.ver(VISTAS.huerta, 2000); await mundo.orbitar(mundo.centroEstand('huerta'), 4.6, 1.9, 0.18, 0.62, 4600, 1.0); } },
      { titulo: 'Bebidas y helados', icono: 'ojo', estand: 'neveras', texto: 'Las <b>neveras</b> mantienen la cadena de frío. Gaseosas, aguas y helados compiten por cada cara: aquí se mide muy bien la <b>participación en el lineal</b>.',
        ir: () => mundo.ver(VISTAS.neveras, 2200, { curva: 'arco' }) },
      { titulo: 'Whisky y licores', icono: 'ojo', estand: 'whisky', texto: 'Productos de <b>alto valor</b>: se exhiben donde el personal los puede ver y cuidar, con buena iluminación y bloques por marca.',
        ir: () => mundo.ver(VISTAS.whisky, 2200, { curva: 'arco' }) },
      { titulo: 'Papas y snacks', icono: 'ojo', estand: 'snacks', texto: 'Compras de <b>impulso</b>: el cliente no siempre los tenía en la lista. Por eso están en un pasillo de alto tráfico y también se ponen en <b>exhibiciones adicionales</b>, como junto a las cajas.',
        ir: () => mundo.ver(VISTAS.snacks, 2200, { curva: 'arco' }) },
      { titulo: 'Vinos, yogures y jugos', icono: 'ojo', estand: 'licores', texto: 'Una isla con dos caras: de un lado vinos y cervezas; del otro, yogures y jugos en caja. Cada cara es el <b>espacio natural</b> de su categoría.',
        ir: () => mundo.ver(VISTAS.vinosLacteos, 2200, { curva: 'arco' }) },
      { titulo: 'Frescos y congelados', icono: 'ojo', estand: 'refrigerados', texto: 'Carnes empacadas al vacío, quesos, embutidos y congelados. Cada producto debe estar <b>de frente, derecho y con su precio</b>: aquí hará la actividad de errores.',
        ir: () => mundo.ver(VISTAS.frescos, 2400, { curva: 'grua' }) },
      { titulo: 'Panadería', icono: 'ojo', estand: 'panaderia', texto: 'El pan y los lácteos son <b>productos de destino</b>: el cliente viene a buscarlos casi siempre. Por eso van <b>al fondo</b>: así recorre la tienda y ve más productos en el camino.',
        ir: () => mundo.ver(VISTAS.panaderia, 2200, { curva: 'barrido' }) },
      { titulo: 'Neveras de carne', icono: 'ojo', estand: 'carnes', texto: 'Otro producto de destino. Si una bandeja falta, es un <b>agotado</b> (out of stock): aquí hará la cacería de agotados.',
        ir: () => mundo.ver(VISTAS.carnes, 2600, { curva: 'grua' }) },
      { titulo: 'La despensa', icono: 'ojo', estand: 'lacteos', texto: 'Leches, yogures y quesos en nevera. Aquí practicará el <b>precio final</b> con descuento.',
        ir: () => mundo.ver(VISTAS.despensa, 2000, { curva: 'arco' }) },
      { titulo: 'Góndolas de abarrotes y cuidado personal', icono: 'caja', estand: ['abarrotes', 'cuidado'], texto: 'A la <b>izquierda</b>, cuidado personal (cremas, belleza y uñas); a la <b>derecha</b>, abarrotes (arroz, aceites, pastas y condimentos). Aquí aprenderá las <b>partes de la góndola</b> y armará un <b>planograma</b>.',
        ir: () => mundo.ver(VISTAS.pasilloAbarrotes, 2600, { curva: 'arco' }) },
    ];
    for (let i = 0; i < paradas.length; i++) {
      const p = paradas[i];
      mundo.quitarRotulos();
      ui.ocultarPanel();
      await p.ir();
      if (!p.rotulos) mundo.verTecho(true);   // el techo vuelve cuando la cámara ya bajó
      p.rotulos?.forEach((z) => mundo.rotulo(z.texto, z.p, z.sub));
      const marca = p.estand ? mundo.resaltar((Array.isArray(p.estand) ? p.estand : [p.estand]).flatMap((e) => mundo.estand(e)), 'guia') : null;
      await new Promise<void>((fin) => ui.panel({
        icono: p.icono,
        etiqueta: `Recorrido · ${i + 1} de ${paradas.length}`,
        titulo: p.titulo, texto: p.texto,
        acciones: [{ texto: i < paradas.length - 1 ? 'Siguiente lugar' : 'Ir al juego final', icono: 'flecha', alHacer: () => fin() }],
      }));
      marca?.dispose();
    }
    mundo.quitarRotulos();

    // ---- Juego: ¿dónde lo busca el cliente? (toque el estand correcto desde arriba) ----
    ui.ocultarPanel();
    mundo.verTecho(false);
    await mundo.ver({ ojo: VISTAS.mapa[0], obj: VISTAS.mapa[1], fov: 0.9 }, 2400, { curva: 'grua', ease: 'cine' });
    const ids = ['neveras', 'refrigerados', 'carnes', 'lacteos', 'panaderia', 'huerta', 'mascotas', 'cuidado', 'abarrotes', 'snacks', 'licores', 'whisky'];
    for (const id of ids) mundo.tocables(mundo.estand(id), { estand: id });
    ZONAS.forEach((z) => mundo.rotulo(z.texto, z.p, z.sub));
    const NOMBRE: Record<string, string> = {
      neveras: 'bebidas y helados', refrigerados: 'frescos y congelados', carnes: 'neveras de carne', lacteos: 'la despensa (lácteos)',
      panaderia: 'la panadería', huerta: 'la huerta', mascotas: 'mascotas', cuidado: 'cuidado personal', abarrotes: 'abarrotes',
      snacks: 'papas y snacks', licores: 'vinos, yogures y jugos', whisky: 'whisky y licores',
    };
    // Banco de clientes: cada vez salen 4 al azar, con frases distintas
    const banco: { quien: string; av: Avatar; dice: string; estand: string; por: string }[] = [
      { quien: 'Señora con su hija', av: { peinado: 'largo', pelo: '#5A3A22', ropa: '#E2533F' }, dice: '¡Buenas! La niña quiere un helado de chocolate, ¿dónde los encuentro?', estand: 'neveras', por: 'Los helados necesitan frío: están en las neveras de bebidas y helados.' },
      { quien: 'Don Jorge', av: { peinado: 'corto', pelo: '#6B6B6B', bigote: true, piel: '#C98E66', ropa: '#3D7A4F' }, dice: 'Vengo por una libra de carne molida para el almuerzo.', estand: 'carnes', por: 'La carne fresca va en las neveras de carne, al fondo: es un producto de destino.' },
      { quien: 'Estudiante apurado', av: { peinado: 'gorra', piel: '#D9A27B', ropa: '#2F6FDB' }, dice: 'Disculpe, ¿tiene papas a la francesa congeladas?', estand: 'refrigerados', por: 'Lo congelado está en el estand de frescos y congelados, no con los snacks.' },
      { quien: 'Señora Marta', av: { peinado: 'mono', pelo: '#D9D9D9', gafas: true, piel: '#EBC2A0', ropa: '#8E4FB8' }, dice: 'Necesito leche y un yogur para el desayuno.', estand: 'lacteos', por: 'Leches y yogures en nevera están en la despensa.' },
      { quien: 'Joven', av: { peinado: 'largo', pelo: '#1E1410', piel: '#B57A55', ropa: '#E58A2B' }, dice: 'Busco una crema para las manos, ¿por dónde queda?', estand: 'cuidado', por: 'Cremas, belleza y uñas son de cuidado personal, en la góndola de la izquierda.' },
      { quien: 'Señor con afán', av: { peinado: 'calvo', pelo: '#4A3428', barba: true, piel: '#D4A07A', ropa: '#1F8A8A' }, dice: 'Una bolsa de papas fritas para el partido, ¡rápido!', estand: 'snacks', por: 'Las papas de paquete son de impulso: están en el estand de papas y snacks.' },
      { quien: 'Cliente de celebración', av: { peinado: 'corto', pelo: '#2A1D16', piel: '#8D5A3B', ropa: '#C8102E' }, dice: 'Quiero una botella de whisky para regalar.', estand: 'whisky', por: 'El whisky es de alto valor: tiene su propio estand, donde el personal lo cuida.' },
      { quien: 'Abuelo', av: { peinado: 'calvo', pelo: '#E6E6E6', gafas: true, bigote: true, piel: '#E2B08A', ropa: '#7A6A4F' }, dice: 'Mijo, ¿dónde está el pan fresquito?', estand: 'panaderia', por: 'El pan es producto de destino: va al fondo, en la panadería.' },
      { quien: 'Señora con canasta', av: { peinado: 'mono', pelo: '#3B2A20', piel: '#C68B62', ropa: '#3FA36B' }, dice: 'Necesito tomates, cebolla y unos bananos.', estand: 'huerta', por: 'Frutas y verduras están en la huerta, cerca de la entrada.' },
      { quien: 'Muchacha', av: { peinado: 'largo', pelo: '#A0522D', piel: '#F0C8A8', ropa: '#D6457A' }, dice: '¿Dónde consigo arroz y aceite?', estand: 'abarrotes', por: 'Arroz, aceites y pastas son abarrotes: la góndola de la derecha.' },
      { quien: 'Pareja', av: { peinado: 'corto', pelo: '#3B2A20', piel: '#D9A27B', ropa: '#4B4B9E' }, dice: 'Buscamos un vino tinto para la cena.', estand: 'licores', por: 'Los vinos están en la isla de vinos, con yogures y jugos del otro lado.' },
      { quien: 'Señor con perro', av: { peinado: 'gorra', piel: '#C98E66', barba: true, pelo: '#3B2A20', ropa: '#5B7F2B' }, dice: 'Se me acabó la comida del perro, ¿dónde la tienen?', estand: 'mascotas', por: 'El alimento de mascotas tiene su propio espacio natural.' },
    ];
    const preguntas = banco.map((q) => ({ q, r: Math.random() })).sort((a, b) => a.r - b.r).slice(0, 4).map((x) => x.q);
    const animos = ['¡Correcto!', '¡Así es!', '¡Muy bien!', '¡Exacto!'];
    let aciertos = 0, racha = 0;
    for (let i = 0; i < preguntas.length; i++) {
      const q = preguntas[i];
      const quitarGlobo = ui.cliente(q.quien, `«${q.dice}»`, q.av);
      ui.panel({ icono: 'chat', etiqueta: `Cliente ${i + 1} de ${preguntas.length}${racha >= 2 ? ` · racha de ${racha}` : ''}`, titulo: `${q.quien} pregunta`, texto: '¿A qué estand lo envía? <b>Toque el estand</b> en la vista de arriba. Lea en el globo lo que pide el cliente.', leer: false });
      void voz.leer([q.dice]);
      void ui.esperarVoz();
      ui.tarea('Toque el estand al que debe ir el cliente', 'mapa');
      let intentos = 0;
      while (true) {
        const t = await esperarToque({ mundo });
        if (!t?.dato.estand) continue;
        intentos++;
        if (t.dato.estand === q.estand) {
          if (intentos === 1) { aciertos++; racha++; } else racha = 0;
          const ok = mundo.resaltar(mundo.estand(q.estand), 'ok', '¡Ahí es!');
          ui.aviso('ok', racha >= 2 ? `${animos[i % animos.length]} Racha de ${racha}` : animos[i % animos.length], ' ' + q.por, 3600, [animos[i % animos.length], q.por]);
          await espera(1500); ok.dispose();
          break;
        }
        racha = 0;
        const mal = mundo.resaltar(mundo.estand(t.dato.estand), 'error', 'No es aquí');
        const guia = mundo.resaltar(mundo.estand(q.estand), 'guia', 'Aquí');
        const explicacion = ui.modal({
          icono: 'error', kicker: 'Revisemos', titulo: `${NOMBRE[t.dato.estand] ?? 'Ese estand'} no es el lugar`,
          html: `Ahí no lo va a encontrar. ${q.por}<br><br>Le marcamos en amarillo dónde está: <b>${NOMBRE[q.estand]}</b>. Tóquelo para enviar al cliente.`,
          acciones: [{ texto: 'Entendido', icono: 'flecha' }],
          leer: false,
        });
        void voz.leer(['Ahí no lo va a encontrar.', q.por]);
        await explicacion;
        mal.dispose(); setTimeout(() => guia.dispose(), 2500);
      }
      quitarGlobo();
    }
    for (const id of ids) mundo.noTocables(mundo.estand(id));
    mundo.quitarRotulos();
    ui.tarea(null);
    await mundo.ver(VISTAS.entrada, 2600, { curva: 'grua', ease: 'cine' });
    mundo.verTecho(true);
    ui.aviso('ok', `Acertó ${aciertos} de ${preguntas.length} a la primera`, ' Ya conoce el layout de la tienda.', 4200, ['Ya conoce el layout de la tienda.']);
    return { puntaje: 100, detalle: `${aciertos} de ${preguntas.length} a la primera` };
  },
};
