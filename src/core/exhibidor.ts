import { Color3, MeshBuilder, StandardMaterial, type InstancedMesh, type Mesh } from '@babylonjs/core';
import { Mundo, b2w } from './mundo';
import { CATALOGO } from '../datos/catalogo';
import type { Mueble, P3 } from '../datos/tienda';

/** Una "cara" (frente) del producto: la unidad visible + las que están detrás. */
export interface Cara {
  sku: string;
  /** Distancia desde el extremo izquierdo del mueble hasta el borde izquierdo del producto. */
  s: number;
  unidades: InstancedMesh[];
  centro: P3; tam: [number, number, number];
}
export interface EtiquetaPrecio { sku: string; malla: InstancedMesh; p: P3 }

/**
 * Coloca productos de la aplicación sobre un entrepaño de cualquier estand (planograma, errores, etc.).
 * Funciona con cualquier orientación: el mueble indica hacia dónde mira su frente.
 */
export class Exhibidor {
  caras: Cara[] = [];
  etiquetas: EtiquetaPrecio[] = [];
  private bases: Mesh[] = [];
  /** Altura extra (base blanca) sobre el entrepaño para que el riel no tape los productos. */
  alza = 0;

  constructor(private mundo: Mundo, public m: Mueble) {}

  /** Vector "derecha" de la persona que mira el mueble desde el pasillo. */
  get derecha(): [number, number] { const [nx, ny] = this.m.normal; return [-ny, nx]; }
  /** Giro (en la escena) para que el frente de un producto mire hacia el pasillo. */
  get giro(): number { const [nx, ny] = this.m.normal; return Math.atan2(nx, -ny); }

  /** Punto en coordenadas de Blender: s = metros hacia la derecha desde el extremo izquierdo; fondo = metros hacia adentro. */
  punto(s: number, fondo: number, z: number): P3 {
    const [nx, ny] = this.m.normal, [rx, ry] = this.derecha;
    if (Math.abs(ny) > 0.5) return [this.m.izquierda + s * rx, this.m.frente - ny * fondo, z];
    return [this.m.frente - nx * fondo, this.m.izquierda + s * ry, z];
  }

  /** Base blanca (acrílico) a lo ancho del mueble. */
  base(alto: number, fondo = 0.2) {
    this.alza = alto;
    const [nx, ny] = this.m.normal;
    const ancho = this.m.ancho;
    const b = MeshBuilder.CreateBox('base_exhibidor', Math.abs(ny) > 0.5 ? { width: ancho, height: alto, depth: fondo } : { width: fondo, height: alto, depth: ancho }, this.mundo.scene);
    const c = this.punto(ancho / 2, 0.02 + fondo / 2, this.m.z + alto / 2);
    b.position = b2w(c);
    const mat = new StandardMaterial('mat_base_exhibidor', this.mundo.scene);
    mat.diffuseColor = new Color3(0.93, 0.93, 0.92); mat.specularColor = new Color3(0.25, 0.25, 0.25);
    b.material = mat; b.isPickable = false; b.receiveShadows = true;
    void nx;
    this.bases.push(b);
  }

  /** Agrega una cara cuyo borde izquierdo queda a s metros del extremo izquierdo. */
  agregarCara(s: number, sku: string, filas = 2): Cara {
    const [W, D, H] = CATALOGO[sku].medida;
    const unidades: InstancedMesh[] = [];
    const z = this.m.z + this.alza;
    for (let f = 0; f < filas; f++) unidades.push(this.mundo.producto(sku, this.punto(s + W / 2, 0.03 + D / 2 + f * (D + 0.004), z), this.giro));
    const p0 = this.punto(s + W / 2, 0.03 + D / 2, z);
    const c: Cara = { sku, s, unidades, centro: [p0[0], p0[1], z + H / 2], tam: [W, D, H] };
    this.caras.push(c);
    return c;
  }

  quitar(c: Cara) { c.unidades.forEach((u) => u.dispose()); this.caras = this.caras.filter((x) => x !== c); }

  /** Punto donde va la etiqueta de precio (en el riel, centrada en s). */
  // (2,2 cm por delante del borde de la repisa: más atrás, el mismo mueble tapaba la parte de abajo de la etiqueta)
  puntoEtiqueta(s: number): P3 { return this.punto(s, -0.022, this.m.z + this.m.riel - 0.022); }

  etiqueta(sku: string, s: number): EtiquetaPrecio {
    const p = this.puntoEtiqueta(s);
    const e = { sku, malla: this.mundo.etiqueta(sku, [p[0], p[1], p[2] + 0.025], this.giro), p };
    this.etiquetas.push(e);
    return e;
  }

  limpiar() {
    for (const c of this.caras) c.unidades.forEach((u) => u.dispose());
    for (const e of this.etiquetas) e.malla.dispose();
    for (const b of this.bases) { b.material?.dispose(); b.dispose(); }
    this.caras = []; this.etiquetas = []; this.bases = []; this.alza = 0;
  }
}
