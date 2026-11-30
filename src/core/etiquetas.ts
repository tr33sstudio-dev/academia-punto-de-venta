import { DynamicTexture, Texture, type Scene } from '@babylonjs/core';
import { CATALOGO } from '../datos/catalogo';
import { pesos } from '../ui/ui';

/** Variantes de etiqueta para la actividad de precios. */
export interface VarianteEtiqueta {
  /** Producto cuyo nombre aparece en la etiqueta. */
  sku: string;
  precio?: number;
  /** Mostrar el precio por unidad de medida (obligatorio en Colombia). */
  pum?: boolean;
  /** Precio anterior tachado (promoción). */
  antes?: number;
}

export const unidad = (contenido: string) => (/ml/i.test(contenido) ? 'ml' : /rollo/i.test(contenido) ? 'rollo' : 'g');
export const cantidad = (contenido: string) => Number(contenido.replace(/[^0-9]/g, '')) || 1;
export const pum = (sku: string, precio = CATALOGO[sku].precio) => {
  const c = CATALOGO[sku];
  return `PUM: $${(precio / cantidad(c.contenido)).toFixed(1).replace('.', ',')} / ${unidad(c.contenido)}`;
};

/** Dibuja una etiqueta de precio (512×256) en un canvas. */
export function dibujarEtiqueta(v: VarianteEtiqueta, canvas?: HTMLCanvasElement): HTMLCanvasElement {
  const c = canvas ?? document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d')!;
  const p = CATALOGO[v.sku];
  const precio = v.precio ?? p.precio;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#FFE000'; g.fillRect(300, 0, 212, 256);
  g.fillStyle = '#111'; g.font = 'bold 24px Arial, sans-serif'; g.textBaseline = 'top';
  g.fillText(p.marca, 18, 18, 272);
  g.font = 'bold 24px Arial, sans-serif';
  const palabras = `${p.nombre} ${p.contenido}`.toUpperCase().split(' ');
  let linea = '', y = 52;
  for (const w of palabras) {
    if (g.measureText(linea + w).width > 270) { g.fillText(linea.trim(), 18, y); y += 30; linea = ''; }
    linea += w + ' ';
  }
  g.fillText(linea.trim(), 18, y);
  if (v.pum !== false) { g.fillStyle = '#444'; g.font = 'bold 22px Arial, sans-serif'; g.fillText(pum(v.sku, precio), 18, 206); }
  g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (v.antes) {
    g.font = 'bold 26px Arial, sans-serif'; g.fillStyle = '#555';
    const t = pesos(v.antes); g.fillText(t, 406, 82);
    const w = g.measureText(t).width; g.strokeStyle = '#B3261E'; g.lineWidth = 4; g.beginPath(); g.moveTo(406 - w / 2 - 4, 84); g.lineTo(406 + w / 2 + 4, 80); g.stroke();
    g.fillStyle = '#111'; g.font = 'bold 48px Arial Black, Arial, sans-serif'; g.fillText(pesos(precio), 406, 146);
  } else {
    g.font = 'bold 50px Arial Black, Arial, sans-serif'; g.fillText(pesos(precio), 406, 128);
  }
  return c;
}

export function texturaEtiqueta(scene: Scene, nombre: string, v: VarianteEtiqueta): Texture {
  const t = new DynamicTexture(nombre, { width: 512, height: 256 }, scene, true);
  const ctx = t.getContext() as unknown as CanvasRenderingContext2D;
  ctx.drawImage(dibujarEtiqueta(v), 0, 0);
  t.update();
  t.anisotropicFilteringLevel = 8;
  return t;
}

export function urlEtiqueta(v: VarianteEtiqueta): string { return dibujarEtiqueta(v).toDataURL('image/png'); }
