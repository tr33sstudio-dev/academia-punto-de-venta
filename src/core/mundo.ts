import {
  Engine, Scene, Vector3, Color3, Color4, HemisphericLight, DirectionalLight, PointLight, SpotLight, UniversalCamera, Camera,
  Mesh, AbstractMesh, InstancedMesh, StandardMaterial, PBRMaterial, Texture, DynamicTexture, VertexData, PointerEventTypes,
  ImportMeshAsync, Matrix, Node, MeshBuilder, CubeTexture, DefaultRenderingPipeline,
  ImageProcessingConfiguration, CascadedShadowGenerator, ShadowGenerator, GlowLayer, SelectionOutlineLayer,
  Quaternion, DracoDecoder, type Light, type AnimationGroup,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import type { P3 } from '../datos/tienda';
import { CATALOGO, imagenProducto } from '../datos/catalogo';
import { texturaEtiqueta } from './etiquetas';
import { PERFIL, type Calidad } from './equipo';

/** Blender (z arriba) -> Babylon con sistema diestro (y arriba). */
export const b2w = (p: P3) => new Vector3(p[0], p[2], -p[1]);
/** Babylon -> Blender. */
export const w2b = (v: Vector3): P3 => [v.x, -v.z, v.y];
/** Ángulos de giro de un producto para que su frente mire hacia: */
export const GIRO = { menosX: -Math.PI / 2, masX: Math.PI / 2, masY: Math.PI };

/** Curvas de animación. */
export const EASE = {
  suave: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  cine: (t: number) => (t < 0.5 ? 16 * t ** 5 : 1 - Math.pow(-2 * t + 2, 5) / 2),
  salida: (t: number) => 1 - Math.pow(1 - t, 4),
  entrada: (t: number) => t * t * t,
  lineal: (t: number) => t,
  rebote: (t: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
};

export type { Calidad } from './equipo';
/** Efectos según el equipo (ver core/equipo.ts). */
export const CALIDAD: Calidad = PERFIL.calidad;
/** Luces que calcula cada material: en celular, sol + relleno + las 2 más cercanas (ver asignarLuces). */
const LUCES_POR_MATERIAL = CALIDAD === 'alta' ? 8 : 4;
export const ES_PC = !matchMedia('(pointer: coarse)').matches;

export interface Marcador { dispose(): void }
export interface Vista { ojo: P3; obj: P3; fov?: number }
export interface OpcToma { ms?: number; curva?: 'recta' | 'arco' | 'grua' | 'barrido'; alto?: number; lado?: number; ease?: keyof typeof EASE; fov?: number }

interface LuzEscena { nombre: string; tipo: 'POINT' | 'SPOT' | 'AREA' | 'SUN'; p: P3; dir: P3; color: [number, number, number]; energia: number; tam: [number, number] | null; cono: number | null }
export interface CajaEscena { nombre?: string; min: P3; max: P3 }
interface DatosEscena { luces: LuzEscena[]; estands: Record<string, { min: P3; max: P3 }>; grupos?: Record<string, CajaEscena>; huecos?: Record<string, CajaEscena[]> }

interface MapaColision { x0: number; y0: number; celda: number; ancho: number; alto: number; datos: string }

interface Anclado { el: HTMLElement; p: Vector3; desplazY?: number }

const FOV_BASE = 0.9;

export class Mundo {
  engine: Engine;
  scene: Scene;
  cam: UniversalCamera;
  pipeline!: DefaultRenderingPipeline;
  alTocar: ((m: AbstractMesh, punto: Vector3 | null) => void) | null = null;
  /** true mientras la narradora explica (la primera vez): no se puede tocar ni arrastrar nada (mirar sí). */
  toquesEnPausa = false;
  /** Arrastre de objetos (planograma, distribución). Si alIniciar devuelve true, la cámara no gira. */
  arrastre: { alIniciar: (m: AbstractMesh | null, x: number, y: number) => boolean; alMover: (x: number, y: number) => void; alSoltar: (x: number, y: number) => void } | null = null;
  estands: Record<string, { min: P3; max: P3 }> = {};
  /** Objetos que el exportador dejó aparte (por ejemplo, el entrepaño del planograma). */
  grupos: Record<string, CajaEscena> = {};
  /** Productos que el exportador quitó: huecos de agotados y lugares de los errores. */
  huecos: Record<string, CajaEscena[]> = {};
  /** Mirada libre (arrastrar para mirar, rueda para acercar). */
  miradaLibre = true;

  private plantillas = new Map<string, Mesh>();
  private anclados: Anclado[] = [];
  private capaRotulos: HTMLElement;
  private animCam: { t0: number; dur: number; fin: () => void; f: (e: number) => void; ease: (t: number) => number } | null = null;
  private ojo = new Vector3();
  private objetivo = new Vector3();
  private fov = FOV_BASE;
  // mirada libre (offsets sobre la toma base)
  private lib = { yaw: 0, pitch: 0, zoom: 1, yawT: 0, pitchT: 0, zoomT: 1 };
  private encuadre = { x: 0, y: 0, xT: 0, yT: 0 };
  private outlines: Record<'guia' | 'ok' | 'error', { capa: SelectionOutlineLayer; mallas: Set<AbstractMesh> }> = {} as any;
  private glow!: GlowLayer;
  private sombras: ShadowGenerator | null = null;
  private techo: AbstractMesh[] = [];
  private animNPC: AnimationGroup[] = [];
  private res = 1;
  private resMax = 1;
  // gracia: no se quitan efectos en los primeros segundos (compilación de sombreadores) ni seguidos
  private fps = { cuadros: 0, desde: 0, gracia: performance.now() + 8000 };
  private nivelEfectos = 0;
  /** Cada 2 s mira los cuadros por segundo: si va lento baja la resolución; si va sobrado, la sube. */
  private ajustarResolucion() {
    const ahora = performance.now();
    if (!this.fps.desde) { this.fps.desde = ahora; return; }
    this.fps.cuadros++;
    const dt = ahora - this.fps.desde;
    if (dt < 2000) return;
    const f = (this.fps.cuadros * 1000) / dt;
    this.fps.cuadros = 0; this.fps.desde = ahora;
    if (document.hidden) return;
    let r = this.res;
    // si ya está en la resolución mínima y sigue lento, se quitan efectos, uno por vez
    if (f < 24 && r <= 1 && ahora > this.fps.gracia) { this.bajarEfectos(); this.fps.gracia = ahora + 4000; }
    if (f < 26 && r > 1) r = Math.max(1, r - 0.25);
    else if (f > 52 && r < this.resMax) r = Math.min(this.resMax, r + 0.25);
    if (r !== this.res) { this.res = r; this.engine.setHardwareScalingLevel(1 / r); }
  }
  /** Quita un efecto (del más caro de ver al más caro de calcular) cuando el equipo no da abasto. */
  private bajarEfectos() {
    const pp = this.pipeline;
    switch (this.nivelEfectos++) {
      case 0: if (this.glow) this.glow.isEnabled = false; break;
      case 1: if (pp) { pp.bloomEnabled = false; pp.sharpenEnabled = false; pp.grainEnabled = false; pp.chromaticAberrationEnabled = false; } break;
      // sombras fijas (se calculan una vez): apagarlas obligaba a recompilar todos los materiales y,
      // mientras tanto, los objetos que entraban en pantalla no se dibujaban
      case 2: { const mapa = this.sombras?.getShadowMap(); if (mapa) mapa.refreshRate = 0; break; }
      default: return;
    }
    console.info('[rendimiento] menos efectos, nivel', this.nivelEfectos);
  }
  private foco = { peso: 0, pesoT: 0, x: 0, y: 0 };

  constructor(canvas: HTMLCanvasElement, capaRotulos: HTMLElement) {
    this.capaRotulos = capaRotulos;
    this.engine = new Engine(canvas, CALIDAD !== 'baja', { preserveDrawingBuffer: false, stencil: true, powerPreference: 'high-performance' }, false);
    // Resolución: en celular antes se dibujaba a 1,25× (se veía pixelado en pantallas de alta densidad).
    // Ahora arranca nítida (hasta 2×) y se ajusta sola según la fluidez del equipo (ver ajustarResolucion).
    this.resMax = PERFIL.resMax;
    this.res = this.resMax;
    this.engine.setHardwareScalingLevel(1 / this.res);
    const scene = (this.scene = new Scene(this.engine));
    scene.useRightHandedSystem = true;
    scene.clearColor = new Color4(0.055, 0.058, 0.066, 1);
    scene.ambientColor = new Color3(0.2, 0.2, 0.2);
    scene.skipPointerMovePicking = true;

    this.cam = new UniversalCamera('camara', new Vector3(-31, 1.65, -47), scene);
    this.cam.inputs.clear();
    this.cam.minZ = 0.03; this.cam.maxZ = 220;
    this.cam.fov = FOV_BASE;

    scene.onPointerObservable.add((info) => {
      // los toques rápidos seguidos llegan como "doble toque": también cuentan
      if ((info.type !== PointerEventTypes.POINTERTAP && info.type !== PointerEventTypes.POINTERDOUBLETAP) || !this.alTocar || this.toquesEnPausa) return;
      const pick = scene.pick(scene.pointerX, scene.pointerY, (m) => !!m.metadata?.tocable && m.isEnabled() && m.isPickable);
      if (pick?.hit && pick.pickedMesh) this.alTocar(pick.pickedMesh, pick.pickedPoint);
      else this.alTocar(null as unknown as AbstractMesh, null);
    });
    this.controlesLibres(canvas);

    scene.onBeforeRenderObservable.add(() => { this.cuadro(); this.ajustarResolucion(); });
    this.engine.runRenderLoop(() => scene.render());
    window.addEventListener('resize', () => { this.engine.resize(); this.ajustarLente(); });
    this.ajustarLente();
  }

  // ---------- Encuadre: la escena se ve completa detrás del panel de vidrio, pero el sujeto se corre al espacio libre ----------
  panelDerecha = false;
  panelVisible = true;
  ladoPanel(derecha: boolean) { this.panelDerecha = derecha; this.ajustarLente(); }
  hayPanel(v: boolean) { this.panelVisible = v; this.ajustarLente(); }

  private retrato = false;
  ajustarLente() {
    const W = window.innerWidth, H = window.innerHeight;
    // en pantallas verticales se fija el ángulo horizontal para que la góndola quepa a lo ancho
    this.retrato = W < H * 0.9;
    this.cam.fovMode = this.retrato ? Camera.FOVMODE_HORIZONTAL_FIXED : Camera.FOVMODE_VERTICAL_FIXED;
    if (!this.panelVisible) { this.encuadre.xT = 0; this.encuadre.yT = 0; return; }
    if (W <= 760) { this.encuadre.xT = 0; this.encuadre.yT = 0.36; }  // celular: panel abajo -> sujeto arriba
    else {
      const panel = (H <= 520 ? 380 : 440) / W;
      this.encuadre.xT = this.panelDerecha ? -panel * 0.92 : panel * 0.92;
      this.encuadre.yT = -0.04;
    }
  }

  // ---------- Carga ----------
  /** Personajes y nevera de bebidas: se cargan después de la tienda, sin bloquear la entrada. */
  extras: Promise<void> = Promise.resolve();
  private visibles = new Map<string, boolean>();
  private colision: (MapaColision & { bits: Uint8Array }) | null = null;

  async cargar(alProgreso: (p: number) => void) {
    // el decodificador Draco y el entorno se descargan mientras llega la tienda (antes esperaban a que terminara)
    void DracoDecoder.Default;
    this.ambiente();
    // equipos sin potencia de sobra (o con red lenta): una tienda más liviana, texturas a 512 px y geometría simplificada
    // (herramientas/tienda_movil.mjs). La original pesa 27 MB y pide ~500 MB de memoria de video.
    const archivo = PERFIL.tiendaCompleta ? 'modelos/tienda.glb' : 'modelos/tienda_movil.glb';
    const [tienda, datos] = await Promise.all([
      ImportMeshAsync(archivo, this.scene, { onProgress: (e) => { if (e.lengthComputable) alProgreso(e.loaded / e.total); } }),
      fetch('modelos/escena.json').then((r) => r.json() as Promise<DatosEscena>).catch(() => ({ luces: [], estands: {} } as DatosEscena)),
      // mapa de colisiones del modo explorar (herramientas/mapa_colision.mjs): cajas, congeladores, columnas…
      fetch('modelos/colision.json').then((r) => r.json() as Promise<MapaColision>).then((c) => { this.colision = { ...c, bits: Uint8Array.from(atob(c.datos), (ch) => ch.charCodeAt(0)) }; }).catch(() => undefined),
    ]);
    this.estands = datos.estands;
    this.grupos = datos.grupos ?? {};
    this.huecos = datos.huecos ?? {};
    for (const m of tienda.meshes) {
      m.isPickable = false;
      if (!m.name.startsWith('STAND_')) m.freezeWorldMatrix();
    }
    this.techo = this.scene.meshes.filter((m) => /^ESTR_(Techo|Cubierta|Cielo_Raso|Lampara|Viga)/.test(m.name));
    // El estand promocional tapaba la punta de góndola desde el pasillo: se corre a la derecha.
    this.moverEstand('promocional', [-5.98, 49.45]);
    this.materiales();
    this.paredLadrillo();
    this.letreroPanaderia();
    // Paneles de luz del techo y del muro del fondo: su cara luminosa está en el mismo plano que la
    // caja que los sostiene (z-fighting al mover la cámara). Se adelantan un poco en profundidad.
    for (const mat of this.scene.materials) if (/^свет/.test(mat.name)) { mat.zOffset = -2; mat.zOffsetUnits = -4; }
    this.luces(datos.luces);
    this.postproceso();
    this.capasResaltado();
  }

  /** Arranca la carga de personajes y nevera: después de mostrar la tienda, para no competir con ella. */
  cargarDespues() { this.extras = this.cargarExtras(); return this.extras; }

  private async cargarExtras() {
    const [personas, nevera] = await Promise.all([
      // alwaysComputeSkeletonRootNode: cada malla queda bajo su personaje y los huesos se calculan cerca de él.
      // Sin esto los huesos llevaban la posición en la tienda (decenas de metros) y en celular, que calcula
      // con menos decimales, los personajes temblaban como gelatina.
      ImportMeshAsync('modelos/personajes.glb', this.scene, { pluginOptions: { gltf: { alwaysComputeSkeletonRootNode: true } } }),
      // productos de la nevera de bebidas: sueltos (instancias), para que se vean nítidos y se puedan mover
      ImportMeshAsync('modelos/nevera.glb', this.scene).catch(() => null),
    ]);
    // ocultos hasta tener sus sombreadores compilados: si no, en un celular lento se veían vacíos (o
    // «desaparecían») unos segundos al girar la cámara hacia ellos, mientras el celular los compilaba
    const raices = [personas.meshes.find((m) => !m.parent), nevera?.meshes.find((m) => !m.parent)].filter((m) => !!m);
    for (const r of raices) r.setEnabled(false);
    // Las suelas de los personajes estaban justo en el plano del piso (z = 0): parpadeaban (z-fighting).
    // Se suben 6 mm, imperceptible, y el piso queda siempre debajo.
    const raizPersonas = personas.meshes.find((m) => !m.parent);
    if (raizPersonas) { raizPersonas.position.y += 0.006; raizPersonas.computeWorldMatrix(true); }
    // Cada personaje viene en el origen (así los huesos manejan números pequeños y no tiemblan en celular):
    // aquí se ubica en su puesto de la tienda con los datos «pos» y «giro» que trae del exportador.
    for (const n of personas.transformNodes) {
      const ex = (n.metadata as { gltf?: { extras?: { pos?: P3; giro?: number } } } | null)?.gltf?.extras;
      if (!ex?.pos) continue;
      n.position = b2w(ex.pos);
      n.rotationQuaternion = Quaternion.RotationAxis(Vector3.Up(), ex.giro ?? 0);
    }
    // Personajes de Mixamo: cada uno respira en su lugar (reposo en bucle), cada uno a su propio ritmo
    this.animNPC = personas.animationGroups;
    // la boca de don Carlos (morph target) arranca cerrada; solo la abre la voz en la negociación
    for (const m of personas.meshes) { const mt = m.morphTargetManager; if (mt) for (let i = 0; i < mt.numTargets; i++) mt.getTarget(i).influence = 0; }
    for (const g of this.animNPC) g.stop();
    for (const g of this.animNPC) if (g.name.endsWith('__reposo')) { g.start(true, 0.9 + Math.random() * 0.2, g.from, g.to); g.goToFrame(g.from + Math.random() * (g.to - g.from)); }
    const nuevas = [...personas.meshes, ...(nevera?.meshes ?? [])];
    const mats = new Set<PBRMaterial>();
    for (const m of nuevas) {
      m.isPickable = false; m.freezeWorldMatrix(); m.receiveShadows = !!this.sombras;
      if (this.sombras && m.getTotalVertices() > 0) this.sombras.addShadowCaster(m, false);
      if (m.material instanceof PBRMaterial) mats.add(m.material);
    }
    for (const mat of mats) this.ajustarMaterial(mat);
    if (LUCES_POR_MATERIAL < 8) this.agregarALuces(nuevas);
    // compilar antes de mostrar (una vez por malla original; las instancias usan la de su original)
    await Promise.all(nuevas.filter((m): m is Mesh => m instanceof Mesh && !!m.material && m.getTotalVertices() > 0)
      .map((m) => m.material!.forceCompilationAsync(m, { useInstances: m.hasInstances }).catch(() => undefined)));
    for (const r of raices) r.setEnabled(true);
    this.scene.onAfterRenderObservable.addOnce(() => { for (const mat of mats) mat.freeze(); });
    // lo que se pidió mostrar u ocultar antes de que llegaran (p. ej. don Carlos oculto hasta la negociación)
    for (const [n, v] of this.visibles) this.nodo(n)?.setEnabled(v);
  }

  /** Suma mallas nuevas (personajes, nevera) a las luces cercanas sin quitarle las suyas a las demás. */
  private agregarALuces(mallas: AbstractMesh[]) {
    const puntuales = this.scene.lights.filter((l): l is SpotLight | PointLight => (l instanceof SpotLight || l instanceof PointLight) && l.includedOnlyMeshes.length > 0);
    const n = LUCES_POR_MATERIAL - 2;
    const extra = new Map<Light, AbstractMesh[]>();
    for (const m of mallas) {
      if (m.getTotalVertices() === 0) continue;
      const c = m.getBoundingInfo().boundingBox.centerWorld;
      for (const { l } of puntuales.map((l) => ({ l, d: Vector3.DistanceSquared(l.position, c) })).sort((a, b) => a.d - b.d).slice(0, n)) {
        if (!extra.has(l)) extra.set(l, []); extra.get(l)!.push(m);
      }
    }
    for (const [l, lista] of extra) l.includedOnlyMeshes = [...l.includedOnlyMeshes, ...lista];
  }

  private ambiente() {
    const s = this.scene;
    const env = CubeTexture.CreateFromPrefilteredData('entorno/interior.env', s);
    s.environmentTexture = env;
    s.environmentIntensity = 0.62;
  }

  /** Ajusta los materiales exportados para que se vean bien con luz física. */
  private materiales() {
    const s = this.scene;
    // Piso pulido con baldosa
    const piso = s.getMeshByName('ESTR_Piso');
    const mp = new PBRMaterial('mat_piso', s);
    mp.albedoTexture = this.texturaBaldosa();
    (mp.albedoTexture as Texture).uScale = 46; (mp.albedoTexture as Texture).vScale = 27;
    mp.roughness = CALIDAD === 'alta' ? 0.22 : 0.4; mp.metallic = 0;
    mp.environmentIntensity = 0.9;
    if (piso) { piso.material = mp; piso.receiveShadows = true; }
    else {
      const g = MeshBuilder.CreateGround('ESTR_Piso', { width: 30, height: 18 }, s);
      g.position = b2w([-18.6, 52.7, 0.085]); g.material = mp; g.receiveShadows = true; g.isPickable = false;
    }
    // andén frente a la fachada (la cámara de la intro llega desde la calle)
    const acera = MeshBuilder.CreateGround('ESTR_Acera', { width: 44, height: 18 }, s);
    acera.position = b2w([-18.6, 69.8, 0.0]);
    const ma = new PBRMaterial('mat_acera', s);
    ma.albedoColor = new Color3(0.2, 0.2, 0.21); ma.roughness = 0.9; ma.metallic = 0;
    acera.material = ma; acera.receiveShadows = true; acera.isPickable = false;
    const blanco = new PBRMaterial('mat_blanco', s);
    blanco.albedoColor = new Color3(0.86, 0.86, 0.84); blanco.roughness = 0.85; blanco.metallic = 0;
    for (const n of ['ESTR_Techo', 'ESTR_Viga', 'ESTR_Muro_Frente']) { const m = s.getMeshByName(n); if (m && !m.material) m.material = blanco; }
    // paredes y estructura: visibles por ambos lados (algunas caras miran hacia afuera y desde adentro desaparecían)
    for (const m of s.meshes) if (/^ESTR_|^G_Scene/.test(m.name) && m.material) m.material.backFaceCulling = false;

    for (const mat of s.materials) {
      if (!(mat instanceof PBRMaterial) || mat === mp || mat === blanco) continue;
      this.ajustarMaterial(mat);
    }
    // congelar para rendimiento (después de configurar luces se recompilan una vez)
    s.onAfterRenderObservable.addOnce(() => { for (const mat of s.materials) if (mat instanceof PBRMaterial) mat.freeze(); });
  }

  /** Ajustes de un material exportado de Blender (luces, vidrio, etiquetas con recorte…). */
  private ajustarMaterial(mat: PBRMaterial) {
    mat.maxSimultaneousLights = LUCES_POR_MATERIAL;
    mat.metallic = Math.min(mat.metallic ?? 0, 0.35);
    mat.roughness = Math.max(mat.roughness ?? 0.6, 0.32);
    const n = mat.name;
    if (n === 'свет' || /^luz|lamp/i.test(n)) {
      mat.emissiveColor = new Color3(1, 0.97, 0.9); mat.emissiveIntensity = 2.4;
    } else if (n === 'Cristal') {
      // vitrina de la fachada
      mat.alpha = 0.22; mat.roughness = 0.05; mat.metallic = 0.1; mat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    } else if (mat.alpha < 0.5) {
      // vidrio, plástico de botellas, película de las bandejas y puertas de neveras:
      // transparentes de verdad (sin el brillo blanco que tapa el líquido o la carne)
      mat.roughness = 0.06; mat.metallic = 0;
      mat.useRadianceOverAlpha = false; mat.useSpecularOverAlpha = false;
      mat.environmentIntensity = 0.35;
      mat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
      mat.alpha = Math.min(mat.alpha, 0.12);
      // el vidrio no tapa lo que hay detrás ni dentro (etiquetas, líquido): no escribe profundidad
      mat.disableDepthWrite = true;
    } else if (mat.alpha >= 0.99 && mat.albedoTexture?.hasAlpha && mat.transparencyMode === PBRMaterial.PBRMATERIAL_ALPHABLEND) {
      // etiquetas con recorte (PNG con transparencia): se dibujan sólidas con recorte, no como transparentes.
      // Como transparentes, al mover la cámara el vidrio de la botella a veces se dibujaba antes y las ocultaba.
      mat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
      mat.useAlphaFromAlbedoTexture = true;
      mat.alphaCutOff = 0.5;
    } else if (/vidrio|glass/i.test(n)) {
      // botellas de vidrio de color: opacas pero brillantes
      mat.roughness = 0.12; mat.metallic = 0.05; mat.environmentIntensity = 1.3;
    }
    if (mat.emissiveTexture || (mat.emissiveColor && mat.emissiveColor.r + mat.emissiveColor.g + mat.emissiveColor.b > 0.05)) mat.emissiveIntensity = Math.max(mat.emissiveIntensity, 1.4);
  }

  /**
   * Panadería: la pared del fondo era un color plano. Se le pone textura de ladrillo (dibujada aquí).
   * La malla no trae coordenadas de textura: se proyectan según la posición, en metros, para que cada ladrillo
   * tenga su tamaño real (~22 × 7 cm) sin estirarse.
   */
  private paredLadrillo() {
    const m = this.scene.getMeshByName('STAND_panaderia_primitive1');
    const mat = m?.material;
    if (!m || !(mat instanceof PBRMaterial)) return;
    const pos = m.getVerticesData('position'), nor = m.getVerticesData('normal');
    if (!pos || !nor) return;
    const wm = m.computeWorldMatrix(true);
    const uv: number[] = [];
    for (let i = 0; i < pos.length; i += 3) {
      const p = Vector3.TransformCoordinates(new Vector3(pos[i], pos[i + 1], pos[i + 2]), wm);
      const n = Vector3.TransformNormal(new Vector3(nor[i], nor[i + 1], nor[i + 2]), wm);
      const [ax, ay, az] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
      if (az >= ax && az >= ay) uv.push(p.x, p.y); else if (ax >= ay) uv.push(p.z, p.y); else uv.push(p.x, p.z);
    }
    m.setVerticesData('uv', uv);
    // una baldosa de la textura = 2 ladrillos de ancho (0,46 m) × 6 hiladas (0,46 m)
    const T = 512, filas = 6, alto = T / filas, ancho = T / 2, junta = 7;
    const t = new DynamicTexture('ladrillo', { width: T, height: T }, this.scene, true);
    const c = t.getContext() as CanvasRenderingContext2D;
    c.fillStyle = '#8c8174'; c.fillRect(0, 0, T, T); // mortero
    let semilla = 7;
    const azar = () => { semilla = (semilla * 16807) % 2147483647; return semilla / 2147483647; };
    for (let f = 0; f < filas; f++) {
      const desfase = f % 2 ? ancho / 2 : 0;
      for (let k = -1; k < 3; k++) {
        const x = k * ancho + desfase, y = f * alto;
        const r = 112 + azar() * 34, g = 50 + azar() * 16, b = 36 + azar() * 12;
        const gr = c.createLinearGradient(0, y, 0, y + alto);
        gr.addColorStop(0, `rgb(${r + 14 | 0},${g + 8 | 0},${b + 6 | 0})`); gr.addColorStop(1, `rgb(${r - 18 | 0},${g - 10 | 0},${b - 8 | 0})`);
        c.fillStyle = gr;
        c.fillRect(x + junta / 2, y + junta / 2, ancho - junta, alto - junta);
        // poros y manchas del ladrillo
        for (let p = 0; p < 70; p++) {
          c.fillStyle = `rgba(${azar() < 0.5 ? '40,15,10' : '230,170,140'},${azar() * 0.18})`;
          c.fillRect(x + junta / 2 + azar() * (ancho - junta), y + junta / 2 + azar() * (alto - junta), 2 + azar() * 4, 2 + azar() * 3);
        }
      }
    }
    t.update(); t.anisotropicFilteringLevel = 8; t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
    t.uScale = 1 / 0.46; t.vScale = 1 / 0.46;
    mat.albedoTexture = t;
    mat.albedoColor = new Color3(1, 1, 1);
    mat.roughness = 0.92; mat.metallic = 0;
  }

  /**
   * Letrero colgante de la panadería («Practicidad en la Mesa»): el texto quedó inclinado ~2,5° respecto a la tabla
   * y la mitad derecha se hundía dentro de ella (solo se veía «Practicidad en»). Se apoya el texto sobre la cara de la tabla.
   */
  private letreroPanaderia() {
    const texto = this.scene.getMeshByName('STAND_panaderia_primitive9');
    const tabla = this.scene.getMeshByName('STAND_panaderia_primitive5');
    if (!texto || !tabla) return;
    const mundo = (m: AbstractMesh) => {
      const wm = m.computeWorldMatrix(true), p = m.getVerticesData('position') ?? [];
      const r: Vector3[] = [];
      for (let i = 0; i < p.length; i += 3) r.push(Vector3.TransformCoordinates(new Vector3(p[i], p[i + 1], p[i + 2]), wm));
      return r;
    };
    // solo el letrero colgante (debajo de 2,45 m); el de «Date un Gusto» está más arriba
    const bajo = (v: Vector3) => v.y < 2.45;
    const tv = mundo(texto), tb = mundo(tabla).filter(bajo);
    if (!tb.length) return;
    // eje largo de la tabla (en el piso) y su normal
    let a = tb[0], b = tb[0];
    for (const v of tb) for (const w of tb) if (Vector3.DistanceSquared(v, w) > Vector3.DistanceSquared(a, b)) { a = v; b = w; }
    const u = new Vector3(b.x - a.x, 0, b.z - a.z).normalize();
    const n = new Vector3(-u.z, 0, u.x);
    const centro = tv.filter(bajo).reduce((s, v) => s.addInPlace(v), Vector3.Zero()).scale(1 / Math.max(1, tv.filter(bajo).length));
    const U = (v: Vector3) => Vector3.Dot(v.subtract(centro), u), D = (v: Vector3) => Vector3.Dot(v.subtract(centro), n);
    // cara frontal de la tabla: la del lado donde está el texto (recta d = d0 + k·u por los puntos más adelante)
    const textoBajo = tv.filter(bajo);
    const lado = Math.sign(textoBajo.reduce((s, v) => s + D(v), 0) - tb.reduce((s, v) => s + D(v), 0) / tb.length * textoBajo.length) || 1;
    const extremos = [tb.filter((v) => U(v) < 0), tb.filter((v) => U(v) > 0)].map((g) => g.reduce((m, v) => (lado * D(v) > lado * D(m) ? v : m), g[0]));
    const [p0, p1] = extremos;
    const k = (D(p1) - D(p0)) / ((U(p1) - U(p0)) || 1);
    const frente = (x: number) => D(p0) + k * (x - U(p0));
    // plano medio actual del texto (también inclinado): se corrige para que quede 8 mm delante de la tabla
    let su = 0, sd = 0, suu = 0, sud = 0;
    for (const v of textoBajo) { const x = U(v), y = D(v); su += x; sd += y; suu += x * x; sud += x * y; }
    const N = textoBajo.length, kt = (N * sud - su * sd) / ((N * suu - su * su) || 1), dt = (sd - kt * su) / N;
    const inv = texto.computeWorldMatrix(true).clone().invert();
    const out: number[] = [];
    for (const v of tv) {
      let w = v;
      if (bajo(v)) { const x = U(v); w = v.add(n.scale(frente(x) + lado * 0.008 - (dt + kt * x))); }
      const l = Vector3.TransformCoordinates(w, inv);
      out.push(l.x, l.y, l.z);
    }
    texto.setVerticesData('position', out);
    texto.refreshBoundingInfo({});
  }

  private texturaBaldosa(): Texture {
    const t = new DynamicTexture('baldosa', { width: 256, height: 256 }, this.scene, true);
    const c = t.getContext() as CanvasRenderingContext2D;
    const g = c.createLinearGradient(0, 0, 256, 256);
    g.addColorStop(0, '#d9d6cf'); g.addColorStop(1, '#cfccc4');
    c.fillStyle = g; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '120,115,105'},${Math.random() * 0.05})`; c.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
    c.strokeStyle = 'rgba(150,146,138,0.85)'; c.lineWidth = 3; c.strokeRect(0, 0, 256, 256);
    t.update(); t.anisotropicFilteringLevel = 8; t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
    return t;
  }

  private luces(lista: LuzEscena[]) {
    const s = this.scene;
    const hemi = new HemisphericLight('luz_relleno', new Vector3(0.1, 1, 0.05), s);
    hemi.intensity = 0.38; hemi.groundColor = new Color3(0.32, 0.31, 0.3); hemi.diffuse = new Color3(1, 0.98, 0.95);
    hemi.specular = new Color3(0.08, 0.08, 0.08);

    // "Luz cenital": luz direccional suave desde el techo para dar sombras de contacto
    const sol = new DirectionalLight('luz_cenital', new Vector3(-0.25, -1, 0.18).normalize(), s);
    sol.position = b2w([-18, 52, 12]);
    sol.intensity = 1.25; sol.diffuse = new Color3(1, 0.97, 0.92);
    if (CALIDAD !== 'baja') {
      const casters = s.meshes.filter((m) => !/^ESTR_|^piso/.test(m.name) && m.getTotalVertices() > 0);
      if (CALIDAD === 'alta') {
        const csm = new CascadedShadowGenerator(2048, sol);
        csm.numCascades = 3; csm.lambda = 0.85; csm.shadowMaxZ = 45; csm.stabilizeCascades = true;
        csm.usePercentageCloserFiltering = true; csm.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
        csm.darkness = 0.38; csm.bias = 0.004; csm.normalBias = 0.02; csm.autoCalcDepthBounds = false;
        this.sombras = csm;
      } else {
        const sg = new ShadowGenerator(2048, sol);
        sg.usePercentageCloserFiltering = true; sg.darkness = 0.42; sg.bias = 0.004;
        this.sombras = sg;
      }
      for (const m of casters) this.sombras.addShadowCaster(m, false);
      for (const m of s.meshes) m.receiveShadows = true;
    }

    // Luces de Blender (paneles del techo y acentos de cada estand)
    const vatios = (w: number, k: number) => Math.max(0.2, (w / 100) * k);
    for (const l of lista) {
      const p = b2w(l.p);
      let luz: Light;
      const col = new Color3(...l.color);
      if (l.tipo === 'AREA' && l.nombre.startsWith('LUZ_Techo')) {
        const sp = new SpotLight(l.nombre, p, new Vector3(0, -1, 0), Math.PI * 0.82, 1.6, s);
        sp.intensity = vatios(l.energia, 7.5); sp.range = 14;
        luz = sp;
      } else if (l.tipo === 'SPOT') {
        luz = new SpotLight(l.nombre, p, b2w(l.dir).subtract(b2w([0, 0, 0])).normalize(), (l.cono ?? 1) * 1.1, 2, s);
        luz.intensity = vatios(l.energia, 18); (luz as SpotLight).range = 6;
      } else if (l.tipo === 'AREA') {
        const sp = new SpotLight(l.nombre, p, b2w(l.dir).subtract(b2w([0, 0, 0])).normalize(), Math.PI * 0.85, 1.2, s);
        sp.intensity = vatios(l.energia, 22); sp.range = 5;
        luz = sp;
      } else {
        luz = new PointLight(l.nombre, p, s);
        luz.intensity = vatios(l.energia, l.nombre.startsWith('Point') ? 30 : 22); (luz as PointLight).range = 8;
      }
      luz.diffuse = col; luz.specular = col.scale(0.6);
      // acentos: solo iluminan lo que tienen cerca (rendimiento y control)
      if (!l.nombre.startsWith('LUZ_Techo') && !l.nombre.startsWith('Point')) {
        luz.includedOnlyMeshes = s.meshes.filter((m) => {
          const bb = m.getBoundingInfo().boundingBox;
          return Vector3.Distance(bb.centerWorld, p) < 3.5 + bb.extendSizeWorld.length() * 0.5;
        });
      }
    }
    if (LUCES_POR_MATERIAL < 8) this.asignarLuces(s.meshes);
  }

  /**
   * Celular: cada objeto recibe solo sus luces más cercanas (además del sol y el relleno). Con hasta 8 luces
   * por material los sombreadores eran tan pesados que algunas tarjetas gráficas de celular no los compilaban
   * a la primera: mientras reintentaban con versiones más simples, ese objeto no se dibujaba y «desaparecía».
   */
  private asignarLuces(mallas: AbstractMesh[]) {
    const puntuales = this.scene.lights.filter((l): l is SpotLight | PointLight => l instanceof SpotLight || l instanceof PointLight);
    const n = LUCES_POR_MATERIAL - 2;
    const nuevas = new Map<Light, AbstractMesh[]>(puntuales.map((l) => [l, [...l.includedOnlyMeshes]]));
    const acento = new Set(puntuales.filter((l) => l.includedOnlyMeshes.length > 0));
    // las luces de acento conservan solo las mallas que les tocan por cercanía (se recalcula abajo)
    for (const l of acento) nuevas.set(l, []);
    for (const m of mallas) {
      if (m.getTotalVertices() === 0) continue;
      const c = m.getBoundingInfo().boundingBox.centerWorld;
      const cerca = puntuales
        .filter((l) => !acento.has(l) || l.includedOnlyMeshes.includes(m))
        .map((l) => ({ l, d: Vector3.DistanceSquared(l.position, c) }))
        .sort((a, b) => a.d - b.d).slice(0, n);
      for (const { l } of cerca) nuevas.get(l)!.push(m);
    }
    // (una lista vacía en Babylon significa «ilumina todo»: si a una luz no le tocó nada, se apaga)
    for (const [l, lista] of nuevas) { if (lista.length) l.includedOnlyMeshes = lista; else l.setEnabled(false); }
  }

  private postproceso() {
    const s = this.scene;
    const pp = (this.pipeline = new DefaultRenderingPipeline('pp', true, s, [this.cam]));
    pp.samples = CALIDAD === 'alta' ? 4 : 1;
    pp.fxaaEnabled = CALIDAD !== 'alta';
    pp.imageProcessingEnabled = true;
    const ip = pp.imageProcessing;
    ip.toneMappingEnabled = true; ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    ip.exposure = 1.18; ip.contrast = 1.12;
    ip.vignetteEnabled = true; ip.vignetteWeight = 1.1; ip.vignetteStretch = 0.6; ip.vignetteColor = new Color4(0.02, 0.02, 0.03, 0);
    ip.vignetteBlendMode = ImageProcessingConfiguration.VIGNETTEMODE_MULTIPLY;
    pp.bloomEnabled = CALIDAD !== 'baja';
    pp.bloomThreshold = 0.82; pp.bloomWeight = 0.32; pp.bloomKernel = 64; pp.bloomScale = 0.5;
    if (CALIDAD === 'alta') {
      pp.sharpenEnabled = true; pp.sharpen.edgeAmount = 0.22;
      pp.grainEnabled = true; pp.grain.intensity = 5; pp.grain.animated = true;
      pp.chromaticAberrationEnabled = true; pp.chromaticAberration.aberrationAmount = 6; pp.chromaticAberration.radialIntensity = 1.2;
      // (sin SSAO: generaba manchas negras al mover la cámara)
    }
    this.glow = new GlowLayer('brillo', s, { mainTextureSamples: CALIDAD === 'alta' ? 4 : 1, blurKernelSize: 48 });
    this.glow.intensity = 0.7;
    // solo brillan las lámparas (no los productos)
    for (const m of s.meshes) if (/^ESTR_Lampara/.test(m.name) || m.material?.name === 'свет') this.glow.addIncludedOnlyMesh(m as Mesh);
  }

  private capasResaltado() {
    const mk = (n: string, c: Color3, grosor: number) => {
      const capa = new SelectionOutlineLayer(n, this.scene, {});
      capa.outlineColor = c; capa.outlineThickness = grosor; capa.occlusionStrength = 0.15;
      return { capa, mallas: new Set<AbstractMesh>() };
    };
    this.outlines.guia = mk('contorno_guia', new Color3(1, 0.88, 0), 3);
    this.outlines.ok = mk('contorno_ok', new Color3(0.24, 0.86, 0.59), 3);
    this.outlines.error = mk('contorno_error', new Color3(1, 0.36, 0.3), 3);
    this.aplicarContraste(document.documentElement.dataset.contraste === 'alto');
    window.addEventListener('pdv-contraste', (e) => this.aplicarContraste(!!(e as CustomEvent).detail));
  }

  /** Alto contraste en la tienda: contornos de resaltado el doble de gruesos y sin viñeta en los bordes. */
  private contraste = false;
  private aplicarContraste(on: boolean) {
    this.contraste = on;
    for (const o of Object.values(this.outlines)) o.capa.outlineThickness = on ? 6 : 3;
    if (this.pipeline) this.pipeline.imageProcessing.vignetteEnabled = !on;
  }

  /** Muestra u oculta el techo (para la vista cenital). */
  private techoVisible = true;
  verTecho(v: boolean) { this.techoVisible = v; for (const m of this.techo) m.setEnabled(v); }

  /** Nodo cargado desde Blender por su nombre. */
  nodo(nombre: string): Node | null { return this.scene.getNodeByName(nombre); }
  /** Todas las mallas cuyo nombre empieza por alguno de los prefijos. */
  mallas(...prefijos: string[]): AbstractMesh[] {
    return this.scene.meshes.filter((m) => prefijos.some((p) => m.name === p || m.name.startsWith(p + '_primitive') || m.name.startsWith(p)));
  }
  /** Malla de un estand (STAND_<id>). */
  estand(id: string): AbstractMesh[] { return this.mallas('STAND_' + id); }
  centroEstand(id: string): P3 {
    const e = this.estands[id];
    return e ? [(e.min[0] + e.max[0]) / 2, (e.min[1] + e.max[1]) / 2, (e.min[2] + e.max[2]) / 2] : [0, 0, 0];
  }
  /** Desplaza un estand completo para que su centro quede en (x, y) de Blender. */
  moverEstand(id: string, xy: [number, number]) {
    const e = this.estands[id];
    const raiz = this.nodo('STAND_' + id) as AbstractMesh | null;
    if (!e || !raiz) return;
    const c = this.centroEstand(id);
    const dx = xy[0] - c[0], dy = xy[1] - c[1];
    const delta = b2w([dx, dy, 0]);
    const padre = raiz.parent as AbstractMesh | null;
    const local = padre ? Vector3.TransformNormal(delta, Matrix.Invert(padre.getWorldMatrix())) : delta;
    for (const m of this.estand(id)) m.unfreezeWorldMatrix();
    raiz.position.addInPlace(local);
    for (const m of this.estand(id)) m.computeWorldMatrix(true);
    e.min = [e.min[0] + dx, e.min[1] + dy, e.min[2]]; e.max = [e.max[0] + dx, e.max[1] + dy, e.max[2]];
  }

  /** Hace tocables las mallas indicadas (con un dato que identifica qué son). */
  tocables(mallas: AbstractMesh[], dato: Record<string, unknown>) {
    for (const m of mallas) { m.isPickable = true; m.metadata = { ...(m.metadata ?? {}), tocable: true, ...dato }; }
  }
  noTocables(mallas: AbstractMesh[]) { for (const m of mallas) { m.isPickable = false; if (m.metadata) m.metadata.tocable = false; } }
  mostrar(nombre: string, visible: boolean) { this.visibles.set(nombre, visible); this.nodo(nombre)?.setEnabled(visible); }
  /** Cambia la animación de un personaje (reposo, hablar, enojo) con una transición suave. */
  animarNPC(nombre: string, clave: string) {
    const propias = this.animNPC.filter((g) => g.name.startsWith(nombre + '__'));
    const nueva = propias.find((g) => g.name === `${nombre}__${clave}`);
    if (!nueva || nueva.isPlaying) return;
    for (const g of propias) { g.enableBlending = true; g.blendingSpeed = 0.06; }
    for (const g of propias) if (g !== nueva) g.stop();
    nueva.start(true, 1, nueva.from, nueva.to);
  }

  // ---------- Cámara ----------
  /** Toma de cámara hacia una vista (compatibilidad: [ojo, objetivo]). */
  ver(vista: [P3, P3] | Vista, ms = 1600, opc: OpcToma = {}): Promise<void> {
    const v: Vista = Array.isArray(vista) ? { ojo: vista[0], obj: vista[1] } : vista;
    return this.toma(b2w(v.ojo), b2w(v.obj), { ms, fov: v.fov, ...opc });
  }

  /** Movimiento de cámara con trayectoria curva (arco, grúa o barrido) y cambio de lente. */
  toma(ojo: Vector3, obj: Vector3, opc: OpcToma = {}): Promise<void> {
    const ms = opc.ms ?? 1600;
    const fov1 = opc.fov ?? FOV_BASE;
    this.lib.yawT = 0; this.lib.pitchT = 0; this.lib.zoomT = 1;
    if (ms <= 0) {
      this.ojo.copyFrom(ojo); this.objetivo.copyFrom(obj); this.fov = fov1;
      this.lib.yaw = this.lib.pitch = 0; this.lib.zoom = 1;
      return Promise.resolve();
    }
    const o0 = this.ojo.clone(), t0 = this.objetivo.clone(), f0 = this.fov;
    const dist = Vector3.Distance(o0, ojo);
    const curva = opc.curva ?? (dist > 6 ? 'grua' : dist > 0.8 ? 'arco' : 'recta');
    // punto de control de la curva
    const medio = Vector3.Lerp(o0, ojo, 0.5);
    const lado = Vector3.Cross(ojo.subtract(o0), Vector3.Up()).normalize();
    const ctrl = medio.clone();
    if (curva === 'arco') { ctrl.addInPlace(lado.scale((opc.lado ?? 0.22) * dist)); ctrl.y += (opc.alto ?? 0.12) * dist; }
    if (curva === 'grua') {
      ctrl.y += opc.alto ?? Math.min(7, 1.2 + dist * 0.35); ctrl.addInPlace(lado.scale((opc.lado ?? 0.1) * dist));
      // con el techo puesto, la grúa no puede subir más que las lámparas (si no, atraviesa el techo)
      if (this.techoVisible) ctrl.y = Math.min(ctrl.y, Math.max(3.3, o0.y, ojo.y));
    }
    if (curva === 'barrido') ctrl.addInPlace(lado.scale((opc.lado ?? 0.45) * dist));
    return new Promise((fin) => {
      this.animCam = {
        t0: performance.now(), dur: ms, fin, ease: EASE[opc.ease ?? (curva === 'grua' ? 'cine' : 'suave')],
        f: (e) => {
          const a = Vector3.Lerp(o0, ctrl, e), b = Vector3.Lerp(ctrl, ojo, e);
          this.ojo.copyFrom(Vector3.Lerp(a, b, e));
          // el objetivo llega un poco antes que el ojo: se siente como un operador de cámara
          const et = Math.min(1, e * 1.08);
          this.objetivo.copyFrom(Vector3.Lerp(t0, obj, et));
          this.fov = f0 + (fov1 - f0) * e;
        },
      };
    });
  }

  /** Encuadra automáticamente una o varias mallas desde una dirección. */
  enfocar(mallas: AbstractMesh[], opc: OpcToma & { dir?: Vector3; margen?: number; altura?: number } = {}): Promise<void> {
    const { centro, radio } = this.caja(mallas);
    const fov = opc.fov ?? FOV_BASE * 0.85;
    const d = (radio * (opc.margen ?? 1.25)) / Math.sin(fov / 2);
    const dir = (opc.dir ?? this.ojo.subtract(centro)).clone();
    dir.y = 0; dir.normalize(); dir.y = opc.altura ?? 0.28; dir.normalize();
    return this.toma(centro.add(dir.scale(d)), centro, { ...opc, fov });
  }

  /** Órbita alrededor de un punto (para mostrar un estand con dinamismo). */
  orbitar(centro: P3, radio: number, alto: number, desde: number, hasta: number, ms: number, fov = FOV_BASE): Promise<void> {
    const c = b2w(centro);
    const o0 = this.ojo.clone(), t0 = this.objetivo.clone(), f0 = this.fov;
    const pos = (ang: number) => new Vector3(c.x + Math.cos(ang) * radio, c.y + alto, c.z + Math.sin(ang) * radio);
    return new Promise((fin) => {
      this.animCam = {
        t0: performance.now(), dur: ms, fin, ease: EASE.suave,
        f: (e) => {
          const ang = desde + (hasta - desde) * e;
          const entrada = Math.min(1, e * 4); // empalme suave con la posición anterior
          const k = EASE.suave(entrada);
          this.ojo.copyFrom(Vector3.Lerp(o0, pos(ang), k));
          this.objetivo.copyFrom(Vector3.Lerp(t0, c, k));
          this.fov = f0 + (fov - f0) * k;
        },
      };
    });
  }

  /** Recorrido continuo por varios puntos (curva Catmull-Rom): para la cinemática. */
  recorrido(puntos: Vista[], ms: number, ease: keyof typeof EASE = 'suave'): Promise<void> {
    const ojos = [this.ojo.clone(), ...puntos.map((p) => b2w(p.ojo))];
    const objs = [this.objetivo.clone(), ...puntos.map((p) => b2w(p.obj))];
    const fovs = [this.fov, ...puntos.map((p) => p.fov ?? FOV_BASE)];
    const n = ojos.length - 1;
    const cr = (arr: Vector3[], t: number) => {
      const i = Math.min(n - 1, Math.floor(t * n)), u = t * n - i;
      const p0 = arr[Math.max(0, i - 1)], p1 = arr[i], p2 = arr[i + 1], p3 = arr[Math.min(n, i + 2)];
      return Vector3.CatmullRom(p0, p1, p2, p3, u);
    };
    return new Promise((fin) => {
      this.animCam = {
        t0: performance.now(), dur: ms, fin, ease: EASE[ease],
        f: (e) => {
          this.ojo.copyFrom(cr(ojos, e)); this.objetivo.copyFrom(cr(objs, e));
          const i = Math.min(n - 1, Math.floor(e * n)), u = e * n - i;
          this.fov = fovs[i] + (fovs[i + 1] - fovs[i]) * EASE.suave(u);
        },
      };
    });
  }

  /** Detiene cualquier movimiento de cámara en curso (por ejemplo, al saltar la intro). */
  cortarToma() { if (this.animCam) { const f = this.animCam.fin; this.animCam.f(1); this.animCam = null; f(); } }

  /** Posición delante de la cámara (para tarjetas que "aparecen en cámara"). */
  delanteCamara(dist: number, x = 0, y = 0): Vector3 {
    const fw = this.cam.getDirection(Vector3.Forward(true)), up = this.cam.getDirection(Vector3.Up()), rt = this.cam.getDirection(Vector3.Right());
    return this.cam.position.add(fw.scale(dist)).add(rt.scale(x)).add(up.scale(y));
  }
  /** Proyección de un punto 3D a la pantalla (en píxeles CSS). */
  aPantalla(p: Vector3): { x: number; y: number; visible: boolean } {
    const w = this.engine.getRenderWidth(), h = this.engine.getRenderHeight(), esc = this.engine.getHardwareScalingLevel();
    const s = Vector3.Project(p, Matrix.Identity(), this.scene.getTransformMatrix(), this.cam.viewport.toGlobal(w, h));
    return { x: s.x * esc, y: s.y * esc, visible: s.z > 0 && s.z < 1 };
  }

  private controlesLibres(canvas: HTMLCanvasElement) {
    // teclado para el modo explorar (W A S D / flechas, Shift para ir más rápido)
    const escribiendo = (e: KeyboardEvent) => /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? '');
    window.addEventListener('keydown', (e) => { if (!this.explorando || escribiendo(e)) return; this.expl.teclas.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); });
    window.addEventListener('keyup', (e) => this.expl.teclas.delete(e.code));
    window.addEventListener('blur', () => this.expl.teclas.clear());
    let abajo: { x: number; y: number; id: number } | null = null;
    let girando = false, arrastrando = false;
    const toques = new Map<number, { x: number; y: number }>();
    let pinza0 = 0, zoom0 = 1;
    canvas.addEventListener('pointerdown', (e) => {
      toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (toques.size === 2) { const [a, b] = [...toques.values()]; pinza0 = Math.hypot(a.x - b.x, a.y - b.y); zoom0 = this.lib.zoomT; return; }
      abajo = { x: e.clientX, y: e.clientY, id: e.pointerId }; girando = false; arrastrando = false;
      if (this.arrastre && !this.toquesEnPausa) {
        const pick = this.scene.pick(e.offsetX / 1, e.offsetY / 1, (m) => !!m.metadata?.tocable && m.isEnabled() && m.isPickable);
        if (this.arrastre.alIniciar(pick?.hit ? pick.pickedMesh : null, e.clientX, e.clientY)) { arrastrando = true; canvas.setPointerCapture(e.pointerId); }
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (toques.has(e.pointerId)) toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (toques.size === 2 && this.miradaLibre) {
        const [a, b] = [...toques.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinza0 > 0) this.lib.zoomT = Math.max(0.4, Math.min(1.35, zoom0 * (pinza0 / d)));
        return;
      }
      if (!abajo || e.pointerId !== abajo.id) return;
      if (arrastrando) { this.arrastre?.alMover(e.clientX, e.clientY); return; }
      const dx = e.clientX - abajo.x, dy = e.clientY - abajo.y;
      if (!girando && Math.hypot(dx, dy) > 7 && (this.miradaLibre || this.explorando) && !this.animCam) { girando = true; canvas.style.cursor = 'grabbing'; }
      if (girando && this.explorando) {
        this.expl.yaw -= e.movementX * 0.0042;
        this.expl.pitch = Math.max(-1.1, Math.min(1.0, this.expl.pitch - e.movementY * 0.0034));
        return;
      }
      if (girando) {
        this.lib.yawT = Math.max(-1.1, Math.min(1.1, this.lib.yawT - e.movementX * 0.0042));
        this.lib.pitchT = Math.max(-0.55, Math.min(0.4, this.lib.pitchT + e.movementY * 0.0032));
      }
    });
    const fin = (e: PointerEvent) => {
      toques.delete(e.pointerId);
      if (toques.size < 2) pinza0 = 0;
      if (arrastrando && abajo?.id === e.pointerId) { this.arrastre?.alSoltar(e.clientX, e.clientY); }
      if (abajo?.id === e.pointerId) { abajo = null; girando = false; arrastrando = false; canvas.style.cursor = ''; }
    };
    canvas.addEventListener('pointerup', fin);
    canvas.addEventListener('pointercancel', fin);
    canvas.addEventListener('wheel', (e) => {
      if (this.explorando) { e.preventDefault(); const f = new Vector3(Math.sin(this.expl.yaw), 0, Math.cos(this.expl.yaw)); this.paso(f.scale(-Math.sign(e.deltaY) * 0.45)); return; }
      if (!this.miradaLibre) return;
      e.preventDefault();
      this.lib.zoomT = Math.max(0.25, Math.min(1.4, this.lib.zoomT * (1 + Math.sign(e.deltaY) * 0.09)));
    }, { passive: false });
    canvas.addEventListener('dblclick', () => { if (this.desviado) this.recentrar(); });
  }
  /** Vuelve a la toma original (deshace el zoom y el giro libre). */
  recentrar() { this.lib.yawT = 0; this.lib.pitchT = 0; this.lib.zoomT = 1; }
  get desviado() { return Math.abs(this.lib.yawT) > 0.05 || Math.abs(this.lib.pitchT) > 0.05 || Math.abs(this.lib.zoomT - 1) > 0.05; }

  // ---------- Modo explorar: caminar libremente por la tienda ----------
  explorando = false;
  private expl = {
    yaw: 0, pitch: 0, mover: [0, 0] as [number, number], teclas: new Set<string>(),
    guardado: null as null | { ojo: Vector3; obj: Vector3; fov: number; mirada: boolean; alTocar: Mundo['alTocar']; panel: boolean; techo: boolean },
  };
  /** Entra o sale del modo explorar. Al salir, la cámara vuelve exactamente a donde estaba la actividad. */
  explorar(on: boolean) {
    if (on === this.explorando) return;
    if (on) {
      this.expl.guardado = { ojo: this.ojo.clone(), obj: this.objetivo.clone(), fov: this.fov, mirada: this.miradaLibre, alTocar: this.alTocar, panel: this.panelVisible, techo: this.techoVisible };
      this.cortarToma();
      this.lib.yaw = this.lib.yawT = 0; this.lib.pitch = this.lib.pitchT = 0; this.lib.zoom = this.lib.zoomT = 1;
      const d = this.objetivo.subtract(this.ojo);
      this.expl.yaw = Math.atan2(d.x, d.z); this.expl.pitch = -0.06;
      // empieza a la altura de los ojos, dentro de la tienda y fuera de los muebles
      const b = w2b(this.ojo);
      let p: P3 = [Math.max(-31.6, Math.min(-5.2, b[0])), Math.max(45.6, Math.min(60.1, b[1])), 1.6];
      if (this.choca(p)) {
        // busca el punto libre más cercano (en espiral) antes de recurrir a la entrada
        let libre: P3 | null = null;
        for (let r = 0.25; r <= 3 && !libre; r += 0.25) for (let k = 0; k < 16 && !libre; k++) {
          const q: P3 = [p[0] + Math.cos((k / 16) * Math.PI * 2) * r, p[1] + Math.sin((k / 16) * Math.PI * 2) * r, 1.6];
          if (!this.choca(q)) libre = q;
        }
        p = libre ?? [-30.0, 57.6, 1.6];
      }
      this.ojo.copyFrom(b2w(p));
      this.fov = 1.08; this.alTocar = null; this.miradaLibre = false;
      this.verTecho(true); this.hayPanel(false);
      this.explorando = true;
      this.mirarExplorar();
    } else {
      const g = this.expl.guardado!;
      this.explorando = false; this.expl.teclas.clear(); this.expl.mover = [0, 0];
      this.ojo.copyFrom(g.ojo); this.objetivo.copyFrom(g.obj); this.fov = g.fov;
      this.miradaLibre = g.mirada; this.alTocar = g.alTocar; this.verTecho(g.techo); this.hayPanel(g.panel);
    }
  }
  /** Movimiento desde los botones en pantalla (celular): adelante (+1/-1) y lado (+1 derecha / -1 izquierda). */
  moverExplorar(adelante: number, lado: number) { this.expl.mover = [adelante, lado]; }
  private mirarExplorar() {
    const { yaw, pitch } = this.expl;
    this.objetivo.copyFrom(this.ojo.add(new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))));
  }
  /** ¿Choca un punto (Blender) con las paredes o con algún estand? */
  private choca(p: P3): boolean {
    if (p[0] < -31.7 || p[0] > -5.0 || p[1] < 45.5 || p[1] > 60.35) {
      // la puerta de entrada (fachada norte) deja salir a la calle
      if (!(p[1] > 58.5 && p[1] < 68 && p[0] > -31.5 && p[0] < -28.6)) return true;
    }
    const m = 0.32;
    for (const e of Object.values(this.estands)) {
      if (p[0] > e.min[0] - m && p[0] < e.max[0] + m && p[1] > e.min[1] - m && p[1] < e.max[1] + m) return true;
    }
    // cajas, congeladores, columnas, carritos y paredes: antes se podían atravesar y, desde adentro, desaparecían
    const c = this.colision;
    if (c) {
      const R = 0.28;
      for (let k = 0; k <= 8; k++) {
        const a = (k / 8) * Math.PI * 2, rr = k === 8 ? 0 : R;
        const i = Math.floor((p[0] + Math.cos(a) * rr - c.x0) / c.celda), j = Math.floor((p[1] + Math.sin(a) * rr - c.y0) / c.celda);
        if (i < 0 || j < 0 || i >= c.ancho || j >= c.alto) continue;
        const n = j * c.ancho + i;
        if (c.bits[n >> 3] & (1 << (n & 7))) return true;
      }
    }
    return false;
  }
  private pasoExplorar(dt: number) {
    const t = this.expl.teclas;
    let adelante = this.expl.mover[0] + (t.has('KeyW') || t.has('ArrowUp') ? 1 : 0) - (t.has('KeyS') || t.has('ArrowDown') ? 1 : 0);
    let lado = this.expl.mover[1] + (t.has('KeyD') || t.has('ArrowRight') ? 1 : 0) - (t.has('KeyA') || t.has('ArrowLeft') ? 1 : 0);
    adelante = Math.max(-1, Math.min(1, adelante)); lado = Math.max(-1, Math.min(1, lado));
    if (adelante || lado) {
      const vel = (t.has('ShiftLeft') || t.has('ShiftRight') ? 4.2 : 2.2) * dt;
      const f = new Vector3(Math.sin(this.expl.yaw), 0, Math.cos(this.expl.yaw));
      const r = this.cam.getDirection(Vector3.Right()); r.y = 0; r.normalize();
      this.paso(f.scale(adelante * vel).add(r.scale(lado * vel)));
    }
    this.mirarExplorar();
  }
  /** Mueve la cámara con colisiones (se desliza por los muebles en vez de atravesarlos). */
  private paso(delta: Vector3) {
    const b = w2b(this.ojo);
    const d = w2b(this.ojo.add(delta)); const dx = d[0] - b[0], dy = d[1] - b[1];
    const x: P3 = [b[0] + dx, b[1], 1.6], y: P3 = [b[0], b[1] + dy, 1.6];
    let n: P3 = [b[0] + dx, b[1] + dy, 1.6];
    if (this.choca(n)) n = !this.choca(x) ? x : !this.choca(y) ? y : b;
    this.ojo.copyFrom(b2w([n[0], n[1], 1.6]));
  }

  private cuadro() {
    const dt = Math.min(0.05, this.engine.getDeltaTime() / 1000);
    if (this.explorando) this.pasoExplorar(dt);
    if (this.animCam) {
      const k = Math.min(1, (performance.now() - this.animCam.t0) / this.animCam.dur);
      this.animCam.f(this.animCam.ease(k));
      if (k >= 1) { const f = this.animCam.fin; this.animCam = null; f(); }
    }
    // amortiguación de la mirada libre y del encuadre
    const a = 1 - Math.exp(-dt * 9);
    this.lib.yaw += (this.lib.yawT - this.lib.yaw) * a;
    this.lib.pitch += (this.lib.pitchT - this.lib.pitch) * a;
    this.lib.zoom += (this.lib.zoomT - this.lib.zoom) * a;
    const b = 1 - Math.exp(-dt * 5);
    this.encuadre.x += (this.encuadre.xT - this.encuadre.x) * b;
    this.encuadre.y += (this.encuadre.yT - this.encuadre.y) * b;

    // posición final: toma base + mirada libre + "respiración" de cámara en mano
    const rel = this.ojo.subtract(this.objetivo);
    const dist = rel.length();
    let yaw = Math.atan2(rel.x, rel.z), pitch = Math.asin(Math.max(-0.999, Math.min(0.999, rel.y / (dist || 1))));
    yaw += this.lib.yaw; pitch = Math.max(-1.45, Math.min(1.5, pitch + this.lib.pitch));
    const d = dist * this.lib.zoom;
    const t = performance.now() / 1000;
    const resp = this.animCam ? 0 : 1;
    const pos = new Vector3(Math.sin(yaw) * Math.cos(pitch) * d, Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d).addInPlace(this.objetivo);
    pos.x += Math.sin(t * 0.37) * 0.006 * resp; pos.y += Math.sin(t * 0.53) * 0.005 * resp;
    this.cam.position.copyFrom(pos);
    // vista cenital: evitar el giro indefinido mirando recto hacia abajo
    if (Math.abs(rel.x) < 0.001 && Math.abs(rel.z) < 0.001) this.cam.position.z += 0.001;
    this.cam.setTarget(this.objetivo);
    this.cam.fov = this.retrato ? Math.min(1.75, this.fov * 1.45) : this.fov;
    this.aplicarEncuadre();

    // foco (viñeta más marcada mientras se resalta algo)
    this.foco.peso += (this.foco.pesoT - this.foco.peso) * b;
    if (this.pipeline && !this.contraste) this.pipeline.imageProcessing.vignetteWeight = 1.1 + this.foco.peso * 2.6;

    if (this.anclados.length) {
      for (const r of this.anclados) {
        const s = this.aPantalla(r.p);
        r.el.style.display = s.visible ? '' : 'none';
        r.el.style.transform = `translate3d(${s.x}px, ${s.y + (r.desplazY ?? 0)}px, 0)`;
      }
    }
  }

  /** Corre el centro óptico (lente descentrada) para que el sujeto quede en el espacio libre junto al panel. */
  private aplicarEncuadre() {
    const c = this.cam;
    c.unfreezeProjectionMatrix();
    const p = c.getProjectionMatrix(true).clone();
    const m = p.m as unknown as Float32Array;
    const nx = this.encuadre.x, ny = this.encuadre.y;
    p.setRowFromFloats(2, m[8] + nx * m[11], m[9] + ny * m[11], m[10], m[11]);
    c.freezeProjectionMatrix(p);
  }

  // ---------- Elementos HTML anclados a la escena ----------
  /** Ancla un elemento HTML a un punto 3D. Devuelve la función para quitarlo; su propiedad `punto` se puede mover. */
  anclar(el: HTMLElement, p: P3 | Vector3, desplazY = 0): (() => void) & { punto: Vector3 } {
    this.capaRotulos.append(el);
    const r: Anclado = { el, p: p instanceof Vector3 ? p.clone() : b2w(p), desplazY };
    el.style.position = 'absolute'; el.style.left = '0'; el.style.top = '0';
    this.anclados.push(r);
    return Object.assign(() => { el.remove(); this.anclados = this.anclados.filter((x) => x !== r); }, { punto: r.p });
  }

  /** Punto del piso (y = 0) bajo el puntero. */
  pisoBajo(x: number, y: number): Vector3 | null {
    const rect = this.engine.getRenderingCanvasClientRect();
    const ray = this.scene.createPickingRay(x - (rect?.left ?? 0), y - (rect?.top ?? 0), Matrix.Identity(), this.cam);
    if (Math.abs(ray.direction.y) < 1e-4) return null;
    const t = -ray.origin.y / ray.direction.y;
    return t > 0 ? ray.origin.add(ray.direction.scale(t)) : null;
  }

  rotulo(texto: string, p: P3, sub = ''): () => void {
    const el = document.createElement('div');
    el.className = 'rotulo';
    el.innerHTML = `<span class="rotulo__punto"></span><span class="rotulo__txt"><b>${texto}</b>${sub ? `<small>${sub}</small>` : ''}</span>`;
    return this.anclar(el, p);
  }
  quitarRotulos() { for (const r of this.anclados) r.el.remove(); this.anclados = []; }

  /** Baliza: anillo pulsante con flecha y etiqueta sobre un objeto. */
  baliza(p: P3 | Vector3, texto = '', tipo: 'guia' | 'ok' | 'error' = 'guia'): () => void {
    const el = document.createElement('div');
    el.className = `baliza baliza--${tipo}`;
    el.innerHTML = `${texto ? `<div class="baliza__txt">${texto}</div>` : ''}<div class="baliza__flecha"></div><div class="baliza__anillo"></div><div class="baliza__anillo baliza__anillo--2"></div>`;
    return this.anclar(el, p);
  }

  caja(mallas: AbstractMesh[]): { centro: Vector3; radio: number; min: Vector3; max: Vector3 } {
    let min = new Vector3(Infinity, Infinity, Infinity), max = new Vector3(-Infinity, -Infinity, -Infinity);
    for (const m of mallas) {
      m.computeWorldMatrix(true);
      const bb = m.getBoundingInfo().boundingBox;
      min = Vector3.Minimize(min, bb.minimumWorld); max = Vector3.Maximize(max, bb.maximumWorld);
    }
    if (!Number.isFinite(min.x)) { min = Vector3.Zero(); max = Vector3.Zero(); }
    return { centro: min.add(max).scale(0.5), radio: Math.max(0.15, max.subtract(min).length() / 2), min, max };
  }

  // ---------- Productos ----------
  private cajaProducto(nombre: string, W: number, D: number, H: number): Mesh {
    const x = W / 2, z = D / 2;
    const caras: [number[][], number[], boolean][] = [
      [[[-x, 0, z], [x, 0, z], [x, H, z], [-x, H, z]], [0, 0, 1], true],
      [[[x, 0, -z], [-x, 0, -z], [-x, H, -z], [x, H, -z]], [0, 0, -1], true],
      [[[x, 0, z], [x, 0, -z], [x, H, -z], [x, H, z]], [1, 0, 0], false],
      [[[-x, 0, -z], [-x, 0, z], [-x, H, z], [-x, H, -z]], [-1, 0, 0], false],
      [[[-x, H, z], [x, H, z], [x, H, -z], [-x, H, -z]], [0, 1, 0], false],
      [[[-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z]], [0, -1, 0], false],
    ];
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], ind: number[] = [];
    const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
    caras.forEach(([v, n, tex], i) => {
      v.forEach((p, j) => { pos.push(...p); nor.push(...n); uv.push(...(tex ? uvs[j] : [0.03, 0.45])); });
      const o = i * 4; ind.push(o, o + 1, o + 2, o, o + 2, o + 3);
    });
    const vd = new VertexData(); vd.positions = pos; vd.normals = nor; vd.uvs = uv; vd.indices = ind;
    const m = new Mesh(nombre, this.scene); vd.applyToMesh(m);
    return m;
  }

  material(nombre: string, url: string | Texture, brillo = 0.12) {
    const mat = new PBRMaterial(nombre, this.scene);
    mat.albedoTexture = typeof url === 'string' ? new Texture(url, this.scene, { samplingMode: Texture.TRILINEAR_SAMPLINGMODE }) : url;
    mat.albedoTexture.anisotropicFilteringLevel = 8;
    mat.roughness = 0.5; mat.metallic = 0; mat.maxSimultaneousLights = 8;
    mat.emissiveTexture = mat.albedoTexture; mat.emissiveColor = new Color3(brillo, brillo, brillo);
    mat.backFaceCulling = false;
    return mat;
  }

  private plantilla(clave: string, W: number, D: number, H: number, url: string | (() => Texture)): Mesh {
    let t = this.plantillas.get(clave);
    if (!t) {
      t = this.cajaProducto('PLANTILLA_' + clave, W, D, H);
      t.material = this.material('MAT_' + clave, typeof url === 'string' ? url : url());
      t.position.y = -100; t.isPickable = false; t.receiveShadows = true;
      this.plantillas.set(clave, t);
    }
    return t;
  }

  /** Crea una unidad de producto. Su base queda en p (coordenadas Blender). */
  producto(sku: string, p: P3, giro: number): InstancedMesh {
    const [W, D, H] = CATALOGO[sku].medida;
    const inst = this.plantilla(sku, W, D, H, imagenProducto(sku)).createInstance(`P_${sku}`);
    inst.position = b2w(p); inst.rotation.y = giro;
    inst.isPickable = false; inst.metadata = { sku };
    this.sombras?.addShadowCaster(inst, false);
    return inst;
  }
  /** Etiqueta de precio (centro en p). */
  etiqueta(sku: string, p: P3, giro: number): InstancedMesh {
    const inst = this.plantilla('TAG_' + sku, 0.1, 0.004, 0.05, () => texturaEtiqueta(this.scene, 'tex_TAG_' + sku, { sku })).createInstance(`TAG_${sku}`);
    inst.position = b2w([p[0], p[1], p[2] - 0.025]); inst.rotation.y = giro;
    inst.isPickable = false; inst.metadata = { sku, etiqueta: true };
    return inst;
  }

  /** Tarjeta plana (para etiquetas que vuelan hacia la cámara). */
  tarjeta(nombre: string, tex: Texture | string, ancho: number, alto: number): Mesh {
    const m = MeshBuilder.CreatePlane(nombre, { width: ancho, height: alto, sideOrientation: Mesh.DOUBLESIDE }, this.scene);
    const mat = this.material('mat_' + nombre, tex, 0.55);
    mat.roughness = 0.35;
    m.material = mat; m.isPickable = false; m.renderingGroupId = 1;
    m.rotationQuaternion = Quaternion.Identity();
    return m;
  }

  /** Anima una malla de una pose a otra. */
  mover(m: AbstractMesh, hasta: { p?: Vector3; q?: Quaternion; esc?: number }, ms = 700, ease: keyof typeof EASE = 'suave'): Promise<void> {
    const p0 = m.position.clone(), q0 = (m.rotationQuaternion ?? Quaternion.FromEulerVector(m.rotation)).clone(), e0 = m.scaling.x;
    if (!m.rotationQuaternion) m.rotationQuaternion = q0.clone();
    return this.animar(ms, (e) => {
      if (hasta.p) m.position.copyFrom(Vector3.Lerp(p0, hasta.p, e));
      if (hasta.q) m.rotationQuaternion = Quaternion.Slerp(q0, hasta.q, e);
      if (hasta.esc !== undefined) m.scaling.setAll(e0 + (hasta.esc - e0) * e);
    }, ease);
  }

  /** Animación genérica cuadro a cuadro. */
  animar(ms: number, f: (e: number) => void, ease: keyof typeof EASE = 'suave'): Promise<void> {
    return new Promise((fin) => {
      const t0 = performance.now();
      const obs = this.scene.onBeforeRenderObservable.add(() => {
        const k = Math.min(1, (performance.now() - t0) / ms);
        f(EASE[ease](k));
        if (k >= 1) { this.scene.onBeforeRenderObservable.remove(obs); fin(); }
      });
    });
  }

  /** Quaternion que orienta una tarjeta para que mire a la cámara. */
  mirandoCamara(): Quaternion {
    const fw = this.cam.getDirection(Vector3.Forward(true));
    return Quaternion.FromLookDirectionRH(fw.scale(-1), this.cam.getDirection(Vector3.Up()));
  }

  /** Caja invisible que se puede tocar (para huecos, espacios vacíos, etc.). */
  zonaTocable(nombre: string, centro: P3, tam: [number, number, number], dato: Record<string, unknown>): Mesh {
    const m = MeshBuilder.CreateBox(nombre, { width: tam[0], height: tam[2], depth: tam[1] }, this.scene);
    m.position = b2w(centro);
    m.visibility = 0; m.isPickable = true;
    m.metadata = { tocable: true, ...dato };
    return m;
  }

  /** Espacio visible para colocar productos: vidrio luminoso con borde que respira. */
  espacio(nombre: string, centro: P3, tam: [number, number, number], dato: Record<string, unknown>): Mesh {
    const m = this.zonaTocable(nombre, centro, tam, dato);
    const mat = new StandardMaterial('mat_' + nombre, this.scene);
    mat.diffuseColor = new Color3(1, 0.88, 0); mat.emissiveColor = new Color3(1, 0.85, 0.1); mat.alpha = 0.16; mat.disableLighting = true;
    m.material = mat; m.visibility = 1;
    m.enableEdgesRendering(); m.edgesWidth = 1.6; m.edgesColor = new Color4(1, 0.9, 0.2, 0.95);
    const obs = this.scene.onBeforeRenderObservable.add(() => {
      const k = 0.5 + 0.5 * Math.sin(performance.now() / 380 + centro[1] * 6);
      mat.alpha = m.metadata?.sobre ? 0.42 : 0.1 + 0.12 * k;
    });
    m.onDisposeObservable.add(() => { this.scene.onBeforeRenderObservable.remove(obs); mat.dispose(); });
    return m;
  }

  /**
   * Recuadro de luz tenue: marca en la tienda dónde hay que hacer algo ("Aquí va…", "Toque aquí").
   * Es un volumen translúcido que respira, con bordes suaves y un letrero flotante.
   */
  luz(centro: P3, tam: [number, number, number], texto = '', tipo: 'guia' | 'ok' | 'error' = 'guia'): { dispose(): void } {
    const m = MeshBuilder.CreateBox('luz_tenue', { width: tam[0], height: tam[2], depth: tam[1] }, this.scene);
    m.position = b2w(centro); m.isPickable = false;
    const col = tipo === 'error' ? new Color3(1, 0.42, 0.36) : tipo === 'ok' ? new Color3(0.32, 0.9, 0.62) : new Color3(1, 0.92, 0.5);
    const mat = new StandardMaterial('mat_luz_tenue', this.scene);
    mat.emissiveColor = col; mat.disableLighting = true; mat.alpha = 0.1; mat.backFaceCulling = false;
    m.material = mat;
    m.enableEdgesRendering(); m.edgesWidth = 1.3; m.edgesColor = new Color4(col.r, col.g, col.b, 0.9);
    const t0 = performance.now();
    const obs = this.scene.onBeforeRenderObservable.add(() => {
      const k = 0.5 + 0.5 * Math.sin((performance.now() - t0) / 420);
      mat.alpha = 0.06 + 0.11 * k;
      m.edgesColor.a = 0.45 + 0.5 * k;
    });
    let quitar: (() => void) | null = null;
    if (texto) {
      const el = document.createElement('div');
      el.className = `luz-etiqueta luz-etiqueta--${tipo}`;
      el.innerHTML = `<span class="luz-etiqueta__punto"></span><span>${texto}</span>`;
      quitar = this.anclar(el, [centro[0], centro[1], centro[2] + tam[2] / 2 + 0.02]);
    }
    return {
      dispose: () => { this.scene.onBeforeRenderObservable.remove(obs); mat.dispose(); m.dispose(); quitar?.(); },
    };
  }

  /** Centro y tamaño (Blender) de un producto que el exportador quitó. */
  hueco(grupo: string, i: number): { centro: P3; tam: [number, number, number] } | null {
    const h = this.huecos[grupo]?.[i];
    if (!h) return null;
    return { centro: [(h.min[0] + h.max[0]) / 2, (h.min[1] + h.max[1]) / 2, (h.min[2] + h.max[2]) / 2], tam: [h.max[0] - h.min[0], h.max[1] - h.min[1], h.max[2] - h.min[2]] };
  }

  /**
   * Resalta mallas: contorno luminoso (funciona con productos), viñeta de foco y, si se indica, baliza con texto.
   */
  resaltar(mallas: AbstractMesh[], tipo: 'guia' | 'ok' | 'error' | Color3 = 'guia', texto = ''): Marcador {
    const t: 'guia' | 'ok' | 'error' = tipo instanceof Color3 ? (tipo.r > 0.7 && tipo.g < 0.4 ? 'error' : tipo.g > 0.5 && tipo.r < 0.4 ? 'ok' : 'guia') : tipo;
    const capa = this.outlines[t];
    const extra: Mesh[] = [];
    const objetivo: AbstractMesh[] = [];
    for (const m of mallas) {
      if (!m || m.isDisposed()) continue;
      if (m.visibility === 0 || !m.isVisible) {
        // zonas invisibles: se dibuja un volumen de vidrio para poder contornearlo
        m.computeWorldMatrix(true);
        const bb = m.getBoundingInfo().boundingBox;
        const tam = bb.maximumWorld.subtract(bb.minimumWorld);
        const c = MeshBuilder.CreateBox('vol_resaltado', { width: tam.x, height: tam.y, depth: tam.z }, this.scene);
        c.position = bb.centerWorld.clone(); c.isPickable = false;
        const mat = new StandardMaterial('mat_vol', this.scene);
        const col = t === 'error' ? new Color3(1, 0.36, 0.3) : t === 'ok' ? new Color3(0.24, 0.86, 0.59) : new Color3(1, 0.88, 0);
        mat.emissiveColor = col; mat.disableLighting = true; mat.alpha = 0.14;
        c.material = mat;
        extra.push(c); objetivo.push(c);
      } else objetivo.push(m);
    }
    for (const m of objetivo) capa.mallas.add(m);
    this.refrescarCapa(capa);
    let quitarBaliza: (() => void) | null = null;
    if (texto && objetivo.length) {
      const { centro, max } = this.caja(objetivo);
      quitarBaliza = this.baliza(new Vector3(centro.x, max.y + 0.05, centro.z), texto, t);
    }
    this.foco.pesoT = 1;
    const pulso = this.scene.onBeforeRenderObservable.add(() => { capa.capa.outlineThickness = 4 + 2.5 * (0.5 + 0.5 * Math.sin(performance.now() / 240)); });
    return {
      dispose: () => {
        this.scene.onBeforeRenderObservable.remove(pulso);
        for (const m of objetivo) capa.mallas.delete(m);
        this.refrescarCapa(capa);
        extra.forEach((c) => { c.material?.dispose(); c.dispose(); });
        quitarBaliza?.();
        if (!Object.values(this.outlines).some((c) => c.mallas.size)) this.foco.pesoT = 0;
      },
    };
  }
  private refrescarCapa(c: { capa: SelectionOutlineLayer; mallas: Set<AbstractMesh> }) {
    c.capa.clearSelection();
    const vivos = [...c.mallas].filter((m) => !m.isDisposed());
    if (vivos.length) c.capa.addSelection(vivos);
  }
}
