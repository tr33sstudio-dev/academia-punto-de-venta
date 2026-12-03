import { ICONO, type NombreIcono } from './iconos';
import { MARCA } from '../datos/marca';
import { voz } from './voz';
import { sonido } from './sonido';
import { avatarSVG, type Avatar } from './avatar';

type TipoBoton = 'primario' | 'secundario' | 'fantasma';
export interface Accion { id?: string; texto: string; tipo?: TipoBoton; icono?: NombreIcono; alHacer?: () => void; desactivado?: boolean }

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, any> = {}, ...hijos: (Node | string | null | undefined)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const h of hijos) if (h !== null && h !== undefined) e.append(h);
  return e;
}

export function boton(a: Accion): HTMLButtonElement {
  const b = el('button', { class: `btn btn--${a.tipo ?? 'primario'}`, type: 'button', disabled: a.desactivado });
  b.innerHTML = `<span>${a.texto}</span>` + (a.icono ? `<i class="btn__ic">${ICONO[a.icono]}</i>` : '');
  b.addEventListener('click', () => sonido.clic());
  if (a.alHacer) b.addEventListener('click', a.alHacer);
  return b;
}

export const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Controlador de toda la interfaz 2D. */
export class UI {
  raiz: HTMLElement;
  private barra!: HTMLElement;
  private panelEl!: HTMLElement;
  private avisosEl!: HTMLElement;
  private camaraEl!: HTMLElement;
  private ayudaFn: (() => void) | null = null;
  private progresoFn: (() => void) | null = null;
  private textoActual: string | string[] = '';
  private calcEl: HTMLElement | null = null;
  /**
   * libre = la persona ya completó esta parte: los botones para seguir funcionan de una vez y cortan la voz.
   * Si no (la primera vez), con la voz encendida los botones para seguir esperan a que termine la narración.
   */
  libre = false;
  /** Botones «Siguiente», «Continuar»…: la primera vez esperan a la voz; ya completada la parte, cortan la voz y siguen. */
  private alRitmoDeLaVoz(botones: HTMLButtonElement[]) {
    for (const b of botones) b.addEventListener('click', () => { if (this.libre) voz.callar(); }, { capture: true });
    if (this.libre || !voz.activa) return;
    const esperan = botones.filter((b) => !b.disabled);
    for (const b of esperan) { b.disabled = true; b.classList.add('btn--escuchando'); b.title = 'Escuche la explicación completa'; }
    void voz.silencio().then(() => { for (const b of esperan) { b.disabled = false; b.classList.remove('btn--escuchando'); b.title = ''; } });
  }
  /**
   * Mientras la narradora explica (la primera vez), no se puede tocar la tienda ni lo que hay en el panel:
   * así lo que se escucha va al tiempo de lo que se ve. Al terminar, una luz verde avisa «Ya puede empezar».
   */
  escuchando = false;
  /** Avisa al mundo 3D que pause (true) o reanude (false) los toques. */
  alEscuchar: ((escuchando: boolean) => void) | null = null;
  private turnoEscucha = 0;
  private finEscucha: Promise<void> = Promise.resolve();
  esperarVoz(): Promise<void> {
    if (this.libre || !voz.activa) return Promise.resolve();
    const mio = ++this.turnoEscucha;
    this.ponerEscucha(true);
    this.finEscucha = voz.silencio().then(() => { if (mio === this.turnoEscucha) this.ponerEscucha(false); });
    return this.finEscucha;
  }
  /** Termina cuando ya se puede interactuar (al instante si no hay narración en curso). */
  async listo() { while (this.escuchando) await this.finEscucha; }
  /** La primera vez, espera a que termine todo lo que se está narrando (para pasar a lo siguiente al ritmo de la voz). */
  trasLaVoz(): Promise<void> { return this.libre || !voz.activa ? Promise.resolve() : voz.silencio(); }
  private chipEscucha: HTMLElement | null = null;
  private ponerEscucha(si: boolean) {
    const antes = this.escuchando;
    this.escuchando = si;
    document.body.classList.toggle('escuchando', si);
    this.alEscuchar?.(si);
    this.chipEscucha?.remove(); this.chipEscucha = null;
    if (si) {
      this.chipEscucha = el('div', { class: 'escucha', role: 'status' }, el('span', { class: 'escucha__ondas' }, el('i'), el('i'), el('i')), el('span', {}, 'Escuche la explicación…'));
      this.panelEl.append(this.chipEscucha);
    } else if (antes && this.panelEl.style.display !== 'none') {
      // luz verde: ya puede empezar
      const chip = (this.chipEscucha = el('div', { class: 'escucha escucha--listo', role: 'status' }, el('span', { class: 'escucha__luz' }), el('span', {}, '¡Ya puede empezar!')));
      this.panelEl.append(chip);
      this.panelEl.classList.remove('panel--listo'); void this.panelEl.offsetWidth; this.panelEl.classList.add('panel--listo');
      sonido.clic();
      setTimeout(() => { chip.classList.add('escucha--sale'); setTimeout(() => { chip.remove(); if (this.chipEscucha === chip) this.chipEscucha = null; }, 400); this.panelEl.classList.remove('panel--listo'); }, 3200);
    }
  }
  /** Si toca algo mientras se escucha la explicación, el aviso «Escuche la explicación…» se sacude. */
  private bloquearMientrasHabla() {
    const bloquear = (e: Event) => {
      if (!this.escuchando) return;
      const t = e.target as HTMLElement | null;
      if (!t?.closest || t.closest('.panel__plegar, .panel__vermas, .escucha')) return;
      if (!t.closest('.panel__extra, .panel__acciones, .capa-rotulos, .promo-ancla')) return;
      if (e instanceof KeyboardEvent && (e.key === 'Tab' || e.key === 'Escape')) return;
      e.preventDefault(); e.stopPropagation();
      if (e.type === 'pointerdown' || e.type === 'keydown') {
        const c = this.chipEscucha; if (c) { c.classList.remove('escucha--sacude'); void c.offsetWidth; c.classList.add('escucha--sacude'); }
      }
    };
    for (const tipo of ['pointerdown', 'mousedown', 'touchstart', 'click', 'keydown', 'beforeinput']) document.addEventListener(tipo, bloquear, { capture: true, passive: false });
  }
  /** Avisa al mundo 3D si hay panel (para correr el encuadre). */
  alCambiarPanel: ((visible: boolean) => void) | null = null;
  alCambiarLado: ((derecha: boolean) => void) | null = null;

  constructor(raiz: HTMLElement) {
    this.raiz = raiz;
    this.bloquearMientrasHabla();
    try { if (localStorage.getItem('pdv-texto') === 'grande') document.documentElement.dataset.texto = 'grande'; } catch { /* sin almacenamiento */ }
    // Alto contraste (baja visión): lo elegido por la persona; si nunca lo ha tocado, lo que pide su sistema
    try {
      const c = localStorage.getItem('pdv-contraste');
      const sistema = matchMedia('(prefers-contrast: more)').matches || matchMedia('(forced-colors: active)').matches;
      if (c === 'alto' || (c === null && sistema)) document.documentElement.dataset.contraste = 'alto';
    } catch { /* sin almacenamiento */ }
  }

  // ---------- Pantalla de carga ----------
  carga(): { progreso: (p: number) => void; mensaje: (t: string) => void; cerrar: () => Promise<void> } {
    const pct = el('span', { class: 'carga__pct' }, '0%');
    const barra = el('span');
    const msg = el('p', { class: 'carga__msg' }, 'Preparando la tienda');
    const c = el('div', { class: 'carga', role: 'status', 'aria-live': 'polite' },
      el('div', { class: 'carga__fondo' }),
      el('div', { class: 'carga__centro' },
        el('div', { class: 'carga__logo' }, el('img', { src: MARCA.logo, alt: '' })),
        el('p', { class: 'carga__kicker' }, MARCA.empresa + ' · ' + MARCA.subtitulo),
        el('h1', {}, MARCA.programa),
        el('div', { class: 'carga__barra' }, barra),
        el('div', { class: 'carga__pie' }, msg, pct)));
    this.raiz.append(c);
    return {
      progreso: (p) => { const v = Math.round(Math.max(0, Math.min(1, p)) * 100); barra.style.width = `${v}%`; pct.textContent = `${v}%`; },
      mensaje: (t) => { msg.textContent = t; c.classList.add('carga--error'); },
      cerrar: async () => { c.classList.add('carga--sale'); await espera(900); c.remove(); },
    };
  }

  // ---------- Estructura base ----------
  /**
   * Modo explorar: oculta el panel y la tarea (no se pierden) y muestra los controles para caminar.
   * alSalir vuelve a la actividad; mover recibe (adelante, lado) desde los botones en pantalla.
   */
  explorar(alSalir: () => void, mover: (adelante: number, lado: number) => void) {
    voz.callar();
    document.body.classList.add('modo-explorar');
    const flecha = (ic: NombreIcono, a: number, l: number, cls: string) => {
      const b = el('button', { type: 'button', class: `dpad__btn ${cls}`, 'aria-label': ic });
      b.innerHTML = ICONO[ic];
      const on = (e: Event) => { e.preventDefault(); mover(a, l); b.classList.add('activo'); };
      const off = () => { mover(0, 0); b.classList.remove('activo'); };
      b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
      return b;
    };
    const dpad = el('div', { class: 'dpad', 'aria-label': 'Caminar' },
      flecha('arriba', 1, 0, 'dpad__arriba'), flecha('izquierda', 0, -1, 'dpad__izq'), flecha('derecha', 0, 1, 'dpad__der'), flecha('abajo', -1, 0, 'dpad__abajo'));
    const salir = boton({ texto: 'Volver a la actividad', icono: 'flecha', alHacer: () => cerrar() });
    const info = el('div', { class: 'explorar vidrio' },
      el('div', { class: 'explorar__txt' },
        el('b', {}, 'Modo explorar'),
        el('span', { html: matchMedia('(pointer: coarse)').matches ? 'Use las flechas para caminar y deslice el dedo para mirar.' : '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> o flechas para caminar · arrastre para mirar · rueda para avanzar · <kbd>Shift</kbd> para ir más rápido' })),
      salir);
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar(); };
    window.addEventListener('keydown', tecla);
    this.raiz.append(info, dpad);
    const cerrar = () => {
      window.removeEventListener('keydown', tecla);
      info.remove(); dpad.remove(); mover(0, 0);
      document.body.classList.remove('modo-explorar');
      alSalir();
    };
  }

  montar(alAyuda: () => void, alProgreso: () => void, alGlosario?: () => void, alExplorar?: () => void) {
    this.progresoFn = alProgreso;
    const ic = (n: NombreIcono, t: string, clase = '') => {
      const b = el('button', { class: `chip-btn ${clase}`, type: 'button', title: t, 'aria-label': t });
      b.innerHTML = ICONO[n] + `<span class="txt">${t}</span>`;
      return b;
    };
    const btnVoz = ic(voz.activa ? 'audio' : 'silencio', voz.activa ? 'Voz activada' : 'Voz apagada', 'chip-btn--voz');
    const pintarVoz = (a: boolean) => { btnVoz.innerHTML = ICONO[a ? 'audio' : 'silencio'] + `<span class="txt">${a ? 'Voz activada' : 'Voz apagada'}</span>`; btnVoz.classList.toggle('activo', a); btnVoz.setAttribute('aria-pressed', String(a)); };
    pintarVoz(voz.activa);
    btnVoz.onclick = () => { const a = voz.alternar(); pintarVoz(a); if (a) voz.leer(this.textoActual); this.aviso('info', a ? 'Narración activada' : 'Narración apagada', a ? ' Escuchará cada instrucción en voz alta.' : ' Puede activarla cuando quiera.', 2600, false); };
    voz.alCambiar = pintarVoz;
    const btnTexto = ic('texto', 'Tamaño de letra');
    btnTexto.onclick = () => {
      const g = document.documentElement.dataset.texto === 'grande';
      document.documentElement.dataset.texto = g ? '' : 'grande';
      try { localStorage.setItem('pdv-texto', g ? '' : 'grande'); } catch { /* */ }
      window.dispatchEvent(new Event('resize'));
    };
    // Alto contraste: fondos opacos, texto blanco puro y bordes marcados (WCAG 2.2 · 1.4.6, 1.4.11, 1.4.12, 2.4.13)
    const btnContraste = ic('contraste', 'Alto contraste');
    const pintarContraste = () => { const a = document.documentElement.dataset.contraste === 'alto'; btnContraste.classList.toggle('activo', a); btnContraste.setAttribute('aria-pressed', String(a)); };
    pintarContraste();
    btnContraste.onclick = () => {
      const a = document.documentElement.dataset.contraste !== 'alto';
      if (a) document.documentElement.dataset.contraste = 'alto'; else delete document.documentElement.dataset.contraste;
      try { localStorage.setItem('pdv-contraste', a ? 'alto' : 'normal'); } catch { /* */ }
      pintarContraste();
      window.dispatchEvent(new CustomEvent('pdv-contraste', { detail: a }));
      void this.aviso('info', a ? 'Alto contraste activado' : 'Alto contraste apagado', a ? ' Colores más fuertes, fondos sólidos y letras más marcadas.' : ' Vuelve a los colores normales.', 2600, false);
    };
    const btnProg = ic('lista', 'Mi progreso');
    btnProg.onclick = () => this.progresoFn?.();
    const btnGlos = ic('libro', 'Conceptos');
    btnGlos.onclick = () => alGlosario?.();
    const btnMusica = ic(sonido.musicaActiva ? 'musica' : 'musicaNo', sonido.musicaActiva ? 'Música' : 'Sin música');
    btnMusica.classList.toggle('activo', sonido.musicaActiva);
    btnMusica.onclick = () => { const m = sonido.alternarMusica(); btnMusica.innerHTML = ICONO[m ? 'musica' : 'musicaNo'] + `<span class="txt">${m ? 'Música' : 'Sin música'}</span>`; btnMusica.classList.toggle('activo', m); };
    const btnSfx = ic(sonido.efectos ? 'campana' : 'campanaNo', sonido.efectos ? 'Efectos' : 'Sin efectos');
    btnSfx.onclick = () => { const e = sonido.alternarEfectos(); btnSfx.innerHTML = ICONO[e ? 'campana' : 'campanaNo'] + `<span class="txt">${e ? 'Efectos' : 'Sin efectos'}</span>`; if (e) sonido.acierto(); };
    const btnExpl = ic('caminar', 'Explorar');
    btnExpl.onclick = () => alExplorar?.();
    const btnAyuda = ic('ayuda', 'Ayuda', 'chip-btn--acento');
    btnAyuda.onclick = () => (this.ayudaFn ?? alAyuda)();

    // En celular, los botones secundarios se agrupan en «Más» (un menú desplegable) para que nada se solape.
    for (const b of [btnMusica, btnSfx, btnTexto, btnContraste, btnGlos, btnProg]) b.classList.add('chip-btn--sec');
    const btnMas = ic('lista', 'Más', 'chip-btn--mas');
    btnMas.setAttribute('aria-expanded', 'false');
    const acciones = el('div', { class: 'barra__acciones vidrio' }, btnExpl, btnVoz, btnMusica, btnSfx, btnTexto, btnContraste, btnGlos, btnProg, btnMas, btnAyuda);
    const cerrarMas = () => { acciones.classList.remove('abierta'); btnMas.setAttribute('aria-expanded', 'false'); };
    btnMas.onclick = (e) => { e.stopPropagation(); const a = acciones.classList.toggle('abierta'); btnMas.setAttribute('aria-expanded', String(a)); };
    for (const b of [btnMusica, btnSfx, btnTexto, btnContraste, btnGlos, btnProg]) b.addEventListener('click', () => setTimeout(cerrarMas, 150));
    document.addEventListener('pointerdown', (e) => { if (!acciones.contains(e.target as Node)) cerrarMas(); });
    this.barra = el('header', { class: 'barra' },
      el('div', { class: 'barra__marca vidrio' },
        el('div', { class: 'barra__logo' }, el('img', { src: MARCA.logo, alt: MARCA.empresa })),
        el('div', { class: 'barra__textos' }, el('span', { class: 'barra__programa' }, MARCA.programa), el('span', { class: 'barra__empresa' }, MARCA.subtitulo))),
      el('div', { class: 'barra__progreso vidrio' },
        el('div', { class: 'anillo', 'aria-hidden': 'true', html: '<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.5" class="pista"/><circle cx="18" cy="18" r="15.5" class="valor" pathLength="100"/></svg><span></span>' }),
        el('div', { class: 'barra__paso-cont' }, el('div', { class: 'barra__paso', 'aria-live': 'polite' }), el('div', { class: 'segmentos', 'aria-hidden': 'true' }))),
      acciones);
    this.panelEl = el('section', { class: 'panel vidrio', 'aria-live': 'polite' });
    this.panelEl.style.display = 'none';
    this.avisosEl = el('div', { class: 'avisos', 'aria-live': 'assertive' });
    this.camaraEl = el('div', { class: 'pista-camara vidrio', hidden: true });
    this.raiz.append(this.barra, this.panelEl, this.avisosEl, this.camaraEl);
    requestAnimationFrame(() => this.barra.classList.add('barra--lista'));
  }

  barraVisible(v: boolean) { this.barra?.classList.toggle('oculta', !v); }

  pasos(actual: number, total: number, titulo: string) {
    const p = this.barra.querySelector('.barra__paso')!;
    p.innerHTML = actual > 0 ? `<small>Paso ${actual} de ${total}</small><strong>${titulo}</strong>` : `<small>Bienvenida</small><strong>${titulo}</strong>`;
    const seg = this.barra.querySelector('.segmentos')!;
    seg.innerHTML = '';
    for (let i = 1; i <= total; i++) seg.append(el('span', { class: i < actual ? 'hecho' : i === actual ? 'actual' : '' }));
    const v = this.barra.querySelector('.anillo .valor') as SVGCircleElement | null;
    if (v) v.style.strokeDasharray = `${Math.round(((actual - 1) / total) * 100)} 100`;
    const n = this.barra.querySelector('.anillo span');
    if (n) n.textContent = actual > 0 ? String(actual) : '·';
  }

  ayuda(fn: (() => void) | null) { this.ayudaFn = fn; }

  // ---------- Pista de cámara (PC) ----------
  pistaCamara(o: { visible: boolean; desviado?: boolean; alRecentrar?: () => void }) {
    const c = this.camaraEl;
    if (!o.visible) { c.hidden = true; return; }
    c.hidden = false;
    if (!c.childElementCount) {
      c.innerHTML = `<span class="pista-camara__item">${ICONO.raton}<span><b>Arrastre</b> para mirar</span></span><span class="pista-camara__sep"></span><span class="pista-camara__item"><span class="tecla">Rueda</span><span>para acercar</span></span>`;
      const b = el('button', { type: 'button', class: 'pista-camara__btn' });
      b.innerHTML = ICONO.centrar + '<span>Volver a la vista</span>';
      b.onclick = () => o.alRecentrar?.();
      c.append(b);
    }
    c.classList.toggle('desviado', !!o.desviado);
  }

  // ---------- Panel "Lo que debe hacer ahora" ----------
  ladoPanel(lado: 'izquierda' | 'derecha') { this.panelEl.classList.toggle('panel--derecha', lado === 'derecha'); this.alCambiarLado?.(lado === 'derecha'); }

  /** voz: frases fijas que se leen en lugar del título y el texto (para textos con datos variables, que no tienen audio grabado). */
  panel(o: { titulo: string; texto: string; etiqueta?: string; icono?: NombreIcono; extra?: HTMLElement | null; acciones?: Accion[]; leer?: boolean; voz?: string[] }) {
    const kicker = el('div', { class: 'panel__etiqueta' });
    kicker.innerHTML = `<i class="tile">${ICONO[o.icono ?? 'mano']}</i><span>${o.etiqueta ?? 'Lo que debe hacer ahora'}</span>`;
    // En celular: botón para plegar el panel (deja ver la tienda) y texto largo recortado con «Ver más»
    const plegar = el('button', { type: 'button', class: 'panel__plegar', 'aria-label': 'Plegar o desplegar el panel' });
    plegar.innerHTML = ICONO.abajo;
    plegar.onclick = () => { const p = this.panelEl.classList.toggle('panel--plegado'); plegar.innerHTML = ICONO[p ? 'arriba' : 'abajo']; this.alCambiarPanel?.(!p); };
    kicker.append(plegar);
    const texto = el('p', { class: 'panel__texto', html: o.texto });
    const verMas = el('button', { type: 'button', class: 'panel__vermas' }, 'Ver más');
    verMas.onclick = () => { const a = texto.classList.toggle('abierto'); verMas.textContent = a ? 'Ver menos' : 'Ver más'; };
    const titulo = el('h2', { class: 'panel__titulo' }, o.titulo);
    titulo.onclick = () => { if (this.panelEl.classList.contains('panel--plegado')) plegar.click(); };
    const cuerpo = el('div', { class: 'panel__cuerpo' },
      kicker,
      titulo,
      texto, verMas,
      el('div', { class: 'panel__estado-cont' }),
      el('div', { class: 'panel__extra' }, o.extra ?? null));
    // al tocar un botón la voz NO se corta: lo siguiente espera a que termine (cola en src/ui/voz.ts)
    const acc = el('div', { class: 'panel__acciones' }, ...(o.acciones ?? []).map((a) => boton(a)));
    const nuevo = this.panelEl.style.display === 'none';
    this.panelEl.replaceChildren(cuerpo, acc);
    if (this.panelEl.classList.contains('panel--plegado')) { this.panelEl.classList.remove('panel--plegado'); if (!nuevo) this.alCambiarPanel?.(true); }
    this.panelEl.style.display = '';
    requestAnimationFrame(() => verMas.classList.toggle('visible', texto.scrollHeight > texto.clientHeight + 4));
    this.panelEl.classList.remove('panel--entra'); void this.panelEl.offsetWidth; this.panelEl.classList.add('panel--entra');
    if (nuevo) this.alCambiarPanel?.(true);
    this.textoActual = o.voz ?? [o.titulo, o.texto];
    if (o.leer !== false) { this.leer(this.textoActual); void this.esperarVoz(); }
    else if (this.escuchando) this.panelEl.append(this.chipEscucha!);
    this.alRitmoDeLaVoz([...acc.querySelectorAll('button')] as HTMLButtonElement[]);
  }
  ocultarPanel() { this.tarea(null); if (this.panelEl.style.display !== 'none') { this.panelEl.style.display = 'none'; this.alCambiarPanel?.(false); } }

  // ---------- Secciones: botones para mover la cámara por partes de un mueble largo ----------
  secciones(lista: { nombre: string; ir: () => void }[], inicial = 0): () => void {
    const barra = el('nav', { class: 'secciones vidrio', 'aria-label': 'Mover la cámara' }, el('span', { class: 'secciones__txt' }, 'Ver:'));
    const botones = lista.map((s, i) => {
      const b = el('button', { type: 'button', class: i === inicial ? 'activo' : '' }, s.nombre);
      b.onclick = () => { botones.forEach((x) => x.classList.remove('activo')); b.classList.add('activo'); s.ir(); };
      barra.append(b);
      return b;
    });
    this.raiz.append(barra);
    return () => barra.remove();
  }

  // ---------- Recuadro de tarea (luz tenue): lo que hay que hacer AHORA, siempre visible ----------
  private tareaEl: HTMLElement | null = null;
  tarea(texto: string | null, icono: NombreIcono = 'mano') {
    if (!texto) { if (this.tareaEl) { const t = this.tareaEl; this.tareaEl = null; t.classList.add('tarea--sale'); setTimeout(() => t.remove(), 400); } return; }
    if (!this.tareaEl) { this.tareaEl = el('div', { class: 'tarea', role: 'status', 'aria-live': 'polite' }); this.raiz.append(this.tareaEl); }
    this.tareaEl.innerHTML = `<span class="tarea__luz"></span><i class="tarea__ic">${ICONO[icono]}</i><span class="tarea__txt"><small>Su tarea ahora</small><b>${texto}</b></span>`;
    this.tareaEl.classList.remove('tarea--pulso'); void this.tareaEl.offsetWidth; this.tareaEl.classList.add('tarea--pulso');
  }
  estado(texto: string, contador?: string) {
    const c = this.panelEl.querySelector('.panel__estado-cont');
    if (!c) return;
    c.replaceChildren(el('div', { class: 'panel__estado' }, el('span', { class: 'punto' }), el('span', {}, texto), contador ? el('span', { class: 'contador' }, contador) : null));
  }
  extra(): HTMLElement | null { return this.panelEl.querySelector('.panel__extra'); }
  acciones(lista: Accion[]) {
    const acc = this.panelEl.querySelector('.panel__acciones');
    const bs = lista.map(boton);
    acc?.replaceChildren(...bs);
    this.alRitmoDeLaVoz(bs);
  }

  // ---------- Game over (se acabó el tiempo en un reto) ----------
  /** Letrero grande de «Game over». Lee el mensaje y espera a que la persona toque el botón. */
  gameOver(mensaje: string, boton: string): Promise<void> {
    return new Promise((fin) => {
      sonido.fallo();
      const b = boton ? el('button', { type: 'button', class: 'btn btn--primario' }, el('span', {}, boton)) : null;
      const capa = el('div', { class: 'game-over', role: 'alertdialog', 'aria-label': 'Game over' },
        el('div', { class: 'game-over__caja' }, el('p', { class: 'game-over__titulo' }, 'GAME OVER'), el('p', { class: 'game-over__texto' }, mensaje), b));
      this.raiz.append(capa);
      void voz.leer([mensaje]);
      if (b) { this.alRitmoDeLaVoz([b]); b.onclick = () => { capa.classList.add('game-over--sale'); setTimeout(() => capa.remove(), 350); fin(); }; }
    });
  }

  // ---------- Avisos (notificaciones de vidrio) ----------
  /**
   * Aviso de vidrio. También se lee en voz alta (título y texto), para que la persona no tenga que leerlo.
   * dicho: frases fijas a leer en su lugar (si el aviso tiene datos variables, que no tienen voz grabada),
   * o false para no leerlo (cuando la actividad ya lo narra por su cuenta). Devuelve cuándo termina de leer.
   */
  aviso(tipo: 'ok' | 'error' | 'info', titulo: string, texto = '', ms = 4200, dicho?: string[] | false): Promise<void> {
    if (tipo === 'ok') sonido.acierto(); else if (tipo === 'error') sonido.fallo();
    const ic = tipo === 'ok' ? ICONO.ok : tipo === 'error' ? ICONO.no : ICONO.info;
    const a = el('div', { class: `aviso aviso--${tipo} vidrio`, role: 'status' });
    a.innerHTML = `<i class="aviso__ic">${ic}</i><div class="aviso__txt"><strong>${titulo}</strong><span>${texto.trim()}</span></div>`;
    this.avisosEl.append(a);
    while (this.avisosEl.children.length > 2) this.avisosEl.firstElementChild?.remove();
    setTimeout(() => { a.classList.add('aviso--sale'); setTimeout(() => a.remove(), 350); }, ms);
    // solo frases (o exclamaciones como «¡Correcto!»): una palabra suelta como «Pista» no tiene audio grabado
    const partes = (dicho === false ? [] : dicho ?? [titulo, texto]).map((p) => p.trim()).filter((p) => /\s/.test(p) || /^¡.+!$/.test(p));
    const leido = partes.length ? voz.leer(partes) : Promise.resolve();
    // tras un error, se escucha la explicación completa antes de volver a intentar
    if (tipo === 'error') void this.esperarVoz();
    return leido;
  }

  // ---------- Ventanas ----------
  modal(o: { titulo: string; html?: string; contenido?: HTMLElement; icono?: 'ok' | 'info' | 'error' | NombreIcono; kicker?: string; acciones: Accion[]; leer?: boolean; ancho?: 'normal' | 'ancho'; voz?: string[];
    /** false: los botones funcionan de una vez, sin esperar a la voz (menús y decisiones como «Empezar de nuevo»). */
    esperarVoz?: boolean }): Promise<string> {
    return new Promise((resolver) => {
      this.avisosEl.replaceChildren();
      const cuerpo = el('div', { class: 'modal__cuerpo' });
      const cab = el('div', { class: 'modal__cab' });
      if (o.icono) {
        const nombre: NombreIcono = o.icono === 'error' ? 'no' : (o.icono as NombreIcono);
        const ic = el('div', { class: `modal__icono modal__icono--${o.icono === 'ok' || o.icono === 'error' ? o.icono : 'info'}` });
        ic.innerHTML = ICONO[nombre] ?? ICONO.info;
        cab.append(ic);
      }
      if (o.kicker) cab.append(el('span', { class: 'modal__kicker' }, o.kicker));
      if (cab.childElementCount) cuerpo.append(cab);
      cuerpo.append(el('h2', { id: 'modal-titulo' }, o.titulo));
      if (o.html) cuerpo.append(el('div', { class: 'modal__html', html: o.html }));
      if (o.contenido) cuerpo.append(o.contenido);
      const acc = el('div', { class: 'modal__acciones' });
      const caja = el('div', { class: `modal vidrio ${o.ancho === 'ancho' ? 'modal--ancho' : ''}` }, cuerpo, acc);
      const capa = el('div', { class: 'capa', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'modal-titulo' }, caja);
      o.acciones.forEach((a, i) => {
        const b = boton({
          ...a, alHacer: () => {
            if (a.alHacer) a.alHacer();
            capa.classList.add('capa--sale');
            setTimeout(() => capa.remove(), 220);
            resolver(a.id ?? String(i));
          },
        });
        acc.append(b);
      });
      this.raiz.append(capa);
      sonido.transicion();
      (acc.querySelector('.btn--primario') as HTMLElement | null)?.focus({ preventScroll: true });
      if (o.leer !== false) this.leer(o.voz ?? [o.titulo, o.html ?? '']);
      if (o.esperarVoz !== false) this.alRitmoDeLaVoz([...acc.querySelectorAll('button')] as HTMLButtonElement[]);
    });
  }

  // ---------- Cine: títulos de capítulo, citas y letreros ----------
  /** Título grande de capítulo (como en la referencia: "1. Price positioning"). */
  async capitulo(numero: string, titulo: string, sub = '', ms = 2600) {
    const c = el('div', { class: 'capitulo' },
      el('div', { class: 'capitulo__num' }, numero),
      el('div', { class: 'capitulo__txt' }, el('h3', {}, titulo), sub ? el('p', {}, sub) : null));
    this.raiz.append(c);
    await espera(ms);
    c.classList.add('capitulo--sale');
    await espera(500); c.remove();
  }
  /** Cita flotante sobre la escena. */
  cita(texto: string, autor = '', lado: 'izq' | 'der' = 'izq', boton?: string): (() => void) & { siguiente: Promise<void> } {
    const c = el('figure', { class: `cita cita--${lado} vidrio` }, el('blockquote', {}, texto), autor ? el('figcaption', {}, autor) : null);
    const siguiente = this.botonSiguiente(c, boton);
    this.raiz.append(c);
    return Object.assign(() => { c.classList.add('cita--sale'); setTimeout(() => c.remove(), 500); }, { siguiente });
  }
  /** Botón «Siguiente» dentro de una tarjeta de cine: la intro avanza solo cuando la persona quiere (para leer con calma). */
  private botonSiguiente(c: HTMLElement, texto?: string): Promise<void> {
    if (!texto) return Promise.resolve();
    return new Promise((ok) => {
      const b = boton({ texto, icono: 'flecha', alHacer: () => { b.disabled = true; ok(); } });
      b.classList.add('cine-siguiente');
      c.append(el('div', { class: 'cine-siguiente__cont' }, b));
      this.alRitmoDeLaVoz([b]);
      c.classList.add('con-boton');
      const tecla = (e: KeyboardEvent) => { if ((e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') && !b.disabled) { window.removeEventListener('keydown', tecla); b.click(); } };
      window.addEventListener('keydown', tecla);
    });
  }
  /** Franjas de cine y título principal. */
  cine(v: boolean) { document.body.classList.toggle('modo-cine', v); }
  tituloCine(kicker: string, titulo: string, sub: string): () => void {
    const c = el('div', { class: 'titulo-cine' },
      el('div', { class: 'titulo-cine__logo' }, el('img', { src: MARCA.logo, alt: '' })),
      el('p', { class: 'titulo-cine__kicker' }, kicker), el('h1', {}, titulo), el('p', { class: 'titulo-cine__sub' }, sub));
    this.raiz.append(c);
    return () => { c.classList.add('titulo-cine--sale'); setTimeout(() => c.remove(), 900); };
  }
  /**
   * Tarjeta de concepto (intro): kicker, término grande, definición corta y un apoyo visual animado.
   * Estilo de "tipografía en movimiento" sobre la escena, como en los videos de capacitación de marca.
   */
  concepto(o: { kicker: string; titulo: string; texto: string; visual?: string; lado?: 'izq' | 'der'; boton?: string }): (() => void) & { siguiente: Promise<void> } {
    const c = el('div', { class: `concepto concepto--${o.lado ?? 'izq'}` },
      el('div', { class: 'concepto__kicker' }, o.kicker),
      el('h2', { class: 'concepto__titulo' }, o.titulo),
      el('p', { class: 'concepto__texto', html: o.texto }),
      o.visual ? el('div', { class: 'concepto__visual', html: o.visual }) : null);
    const siguiente = this.botonSiguiente(c, o.boton);
    this.raiz.append(c);
    return Object.assign(() => { c.classList.add('concepto--sale'); setTimeout(() => c.remove(), 600); }, { siguiente });
  }

  /**
   * Cursor animado que señala un elemento real de la pantalla (por ejemplo, un botón de la barra),
   * con un aro de luz alrededor y un globo explicativo. Devuelve la función para quitarlo.
   */
  señalar(objetivo: Element, texto: string): () => void {
    const r = objetivo.getBoundingClientRect();
    const aro = el('div', { class: 'senal-aro' });
    Object.assign(aro.style, { left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
    const cursor = el('div', { class: 'senal-cursor', html: ICONO.puntero });
    Object.assign(cursor.style, { left: `${r.left + r.width / 2}px`, top: `${r.bottom + 4}px` });
    const globo = el('div', { class: 'senal-globo vidrio', html: texto });
    const izq = Math.max(12, Math.min(window.innerWidth - 332, r.left + r.width / 2 - 160));
    Object.assign(globo.style, { left: `${izq}px`, top: `${r.bottom + 46}px` });
    objetivo.classList.add('senalado');
    this.raiz.append(aro, cursor, globo);
    return () => { objetivo.classList.remove('senalado'); aro.remove(); cursor.remove(); globo.remove(); };
  }

  /** Globo de diálogo de un cliente (juego del recorrido). */
  cliente(nombre: string, texto: string, avatar?: Avatar): () => void {
    const cara = el('div', { class: 'cliente-globo__avatar' }); cara.innerHTML = avatarSVG(avatar);
    const c = el('div', { class: 'cliente-globo vidrio' }, cara,
      el('div', { class: 'cliente-globo__cuerpo' }, el('div', { class: 'cliente-globo__nombre' }, nombre), el('div', { class: 'cliente-globo__txt' }, texto)));
    this.raiz.append(c);
    return () => { c.classList.add('cliente-globo--sale'); setTimeout(() => c.remove(), 350); };
  }

  /** Glosario de conceptos (botón «Conceptos» de la barra). */
  glosario(categorias: { titulo: string; conceptos: { termino: string; definicion: string }[] }[]) {
    const buscar = el('input', { type: 'search', class: 'glosario__buscar', placeholder: 'Buscar un concepto (ej.: planograma, OSA, PUM)', 'aria-label': 'Buscar concepto' }) as HTMLInputElement;
    const lista = el('div', { class: 'glosario' });
    const pintar = () => {
      const q = buscar.value.trim().toLowerCase();
      lista.replaceChildren(...categorias.map((cat) => {
        const items = cat.conceptos.filter((c) => !q || (c.termino + ' ' + c.definicion).toLowerCase().includes(q));
        if (!items.length) return el('span');
        return el('details', { class: 'glosario__cat', open: q ? true : undefined },
          el('summary', {}, el('span', {}, cat.titulo), el('small', {}, `${items.length}`)),
          el('dl', {}, ...items.flatMap((c) => [el('dt', {}, c.termino), el('dd', {}, c.definicion)])));
      }));
    };
    buscar.addEventListener('input', pintar);
    pintar();
    return this.modal({ icono: 'libro', kicker: 'Para estudiar', titulo: 'Conceptos del punto de venta', contenido: el('div', {}, buscar, lista), acciones: [{ texto: 'Cerrar', icono: 'ok' }], ancho: 'ancho', leer: false });
  }

  botonSaltar(alSaltar: () => void): () => void {
    const b = el('button', { class: 'saltar vidrio', type: 'button' });
    b.innerHTML = '<span>Saltar intro</span>' + ICONO.saltar;
    b.onclick = () => { b.remove(); alSaltar(); };
    this.raiz.append(b);
    return () => b.remove();
  }

  // ---------- Voz (opcional) ----------
  leer(texto: string | string[]) { voz.leer(texto); }
  callar() { voz.callar(); }

  // ---------- Calculadora ----------
  calculadora(alUsar?: (valor: string) => void) {
    if (this.calcEl) { this.calcEl.remove(); this.calcEl = null; return; }
    let expr = '';
    let ultimo = '';
    const op = el('div', { class: 'calc__op' });
    const val = el('div', { class: 'calc__valor' }, '0');
    const fmt = (n: number) => Number.isFinite(n) ? (Math.round(n * 10000) / 10000).toString().replace('.', ',') : 'Error';
    const mostrar = () => { val.textContent = (expr || '0').replace(/\./g, ','); op.textContent = ultimo; };
    const tecla = (t: string) => {
      if (t === 'C') { expr = ''; ultimo = ''; }
      else if (t === '⌫') expr = expr.slice(0, -1);
      else if (t === '=') {
        try {
          const limpio = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
          if (!/^[0-9+\-*/.() ]+$/.test(limpio)) throw new Error();
          const r = Function(`"use strict";return (${limpio})`)() as number;
          ultimo = expr.replace(/\./g, ',') + ' =';
          expr = String(Math.round(r * 10000) / 10000);
          val.textContent = fmt(r); op.textContent = ultimo; return;
        } catch { ultimo = 'Revise la operación'; }
      } else expr += t === ',' ? '.' : t;
      mostrar();
    };
    const teclas = ['C', '⌫', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', ',', '(', '='];
    const grid = el('div', { class: 'calc__teclas' });
    for (const t of teclas) {
      const cls = t === '=' ? 'igual' : t === 'C' || t === '⌫' ? 'borrar' : ['÷', '×', '−', '+', '%'].includes(t) ? 'op' : '';
      const b = el('button', { type: 'button', class: cls, 'aria-label': t === '⌫' ? 'Borrar' : t }, t);
      b.onclick = () => t === '%' ? (expr += '/100', mostrar()) : tecla(t === '(' ? (expr.split('(').length > expr.split(')').length ? ')' : '(') : t);
      grid.append(b);
    }
    const cerrar = el('button', { type: 'button', class: 'calc__cerrar', 'aria-label': 'Cerrar calculadora' });
    cerrar.innerHTML = ICONO.cerrar;
    cerrar.onclick = () => this.calculadora();
    const c = el('div', { class: 'calc vidrio', role: 'dialog', 'aria-label': 'Calculadora' },
      el('div', { class: 'calc__cab' }, el('span', {}, 'Calculadora'), cerrar),
      el('div', { class: 'calc__pantalla' }, op, val), grid);
    if (alUsar) {
      const u = boton({ texto: 'Usar este resultado', tipo: 'primario', icono: 'ok', alHacer: () => { alUsar(val.textContent ?? ''); this.calculadora(); } });
      u.classList.add('btn--ancho', 'calc__usar');
      c.append(u);
    }
    this.calcEl = c;
    this.raiz.append(c);
  }
  cerrarCalculadora() { if (this.calcEl) { this.calcEl.remove(); this.calcEl = null; } }

  // ---------- Preguntas reutilizables ----------
  /** Pregunta de opción múltiple dentro del panel. */
  opciones(cont: HTMLElement, opciones: string[], correcta: number, explicaciones: string[] = []): Promise<{ errores: number }> {
    return new Promise((resolver) => {
      let errores = 0;
      const lista = el('div', { class: 'opciones' });
      opciones.forEach((t, i) => {
        const b = el('button', { class: 'opcion', type: 'button' }, el('span', { class: 'letra' }, String.fromCharCode(65 + i)), el('span', {}, t));
        b.onclick = () => {
          if (i === correcta) {
            b.classList.add('correcta');
            lista.querySelectorAll('button').forEach((x) => (x as HTMLButtonElement).disabled = true);
            this.aviso('ok', '¡Correcto!', explicaciones[i] ? ' ' + explicaciones[i] : '');
            setTimeout(() => resolver({ errores }), 900);
          } else {
            errores++;
            b.classList.add('incorrecta'); (b as HTMLButtonElement).disabled = true;
            this.aviso('error', 'No es correcto', explicaciones[i] ? ' ' + explicaciones[i] : ' Lea con calma e intente de nuevo.');
          }
        };
        lista.append(b);
      });
      cont.append(lista);
    });
  }
}

/** Convierte texto con coma o punto decimal a número. Acepta "6.417,5", "6417.5", "$ 6.418". */
export function aNumero(t: string): number {
  let s = t.replace(/[^0-9,.\-−]/g, '').replace('−', '-');
  if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
  else if (s.includes(',')) s = s.replace(',', '.');
  else if ((s.match(/\./g) ?? []).length > 1 || /\.\d{3}$/.test(s)) s = s.replace(/\./g, '');
  return s === '' || s === '-' ? NaN : Number(s);
}
export const pesos = (n: number) => '$' + Math.round(n).toLocaleString('es-CO');
