/**
 * Datos de la tienda en COORDENADAS DE BLENDER (x, y, z con z hacia arriba, en metros).
 * Así se pueden copiar posiciones directamente desde Blender.
 */
export type P3 = [number, number, number];

/**
 * Un mueble donde la aplicación coloca productos (un entrepaño de un estand).
 * El frente mira hacia `normal`; "izquierda" es el extremo que la persona ve a su izquierda desde el pasillo.
 */
export interface Mueble {
  /** Coordenada del frente sobre el eje normal (y si normal es ±y, x si es ±x). */
  frente: number;
  normal: [number, number];
  /** Coordenada lateral del extremo izquierdo (visto desde el pasillo). */
  izquierda: number;
  ancho: number;
  /** Altura de la cara superior del entrepaño. */
  z: number;
  /** Alto del riel delantero (los productos se suben sobre una base para que se vean). */
  riel: number;
  fondo: number;
}

/** Entrepaño del planograma: estand de abarrotes, cara sur, bahía del arroz, entrepaño a la altura de los ojos. */
export const MUEBLE_PLANOGRAMA: Mueble = { frente: 56.31, normal: [0, -1], izquierda: -15.735, ancho: 1.6, z: 1.391, riel: 0.191, fondo: 0.46 };

/** Puntos de vista de la cámara: [ojo, objetivo]. */
export const VISTAS: Record<string, [P3, P3]> = {
  // fuera / entrada
  /** Frente a la fachada norte, con el logo y la puerta de entrada (x ≈ -30). */
  exterior: [[-30.0, 70.5, 2.6], [-30.0, 60.8, 1.9]],
  /** Recién entrando por la puerta. */
  entrada: [[-30.0, 57.6, 1.75], [-25.0, 52.5, 1.15]],
  panoramica: [[-30.6, 47.6, 3.75], [-15.5, 55.2, 0.4]],
  /** Vista aérea "casa de muñecas" (se oculta el techo). */
  aerea: [[-33.8, 41.2, 13.2], [-15.6, 53.6, 0.0]],
  /** Plano de la tienda desde arriba (juego de ubicar estands; se oculta el techo). */
  mapa: [[-16.6, 42.6, 21.5], [-16.6, 52.6, 0.0]],
  cajas: [[-27.3, 47.55, 2.05], [-29.85, 48.85, 0.95]],
  cajasCerca: [[-28.55, 48.0, 1.6], [-29.95, 48.66, 1.15]],
  exhibidorCaja: [[-28.25, 49.35, 1.45], [-29.6, 49.34, 0.9]],
  // estands
  huerta: [[-17.2, 51.7, 2.6], [-21.6, 53.0, 0.95]],
  snacks: [[-24.8, 51.55, 2.3], [-24.8, 49.8, 1.0]],
  vinosLacteos: [[-22.2, 54.9, 1.95], [-22.2, 56.4, 1.0]],
  /** Pasillo entre cuidado personal (izquierda) y abarrotes (derecha), mirando hacia el fondo. */
  pasilloAbarrotes: [[-17.6, 54.9, 2.35], [-11.0, 54.9, 1.0]],
  neveras: [[-26.6, 48.25, 1.75], [-26.6, 46.1, 1.3]],
  whisky: [[-22.0, 48.25, 1.75], [-22.0, 46.1, 1.3]],
  panaderia: [[-17.4, 56.4, 2.4], [-15.6, 59.7, 1.0]],
  frescos: [[-23.3, 57.6, 2.2], [-23.3, 59.5, 1.25]],
  frescosCarnes: [[-25.4, 58.15, 1.45], [-25.4, 59.5, 1.15]],
  frescosCongelados: [[-21.2, 58.15, 1.6], [-21.2, 59.5, 1.35]],
  despensa: [[-8.3, 52.2, 1.85], [-5.8, 52.2, 1.3]],
  carnes: [[-8.1, 56.7, 1.85], [-5.8, 56.7, 1.3]],
  carnesCerca: [[-7.3, 56.7, 1.55], [-5.8, 56.7, 1.3]],
  lacteosYogur: [[-24.4, 54.85, 1.6], [-24.4, 56.4, 1.15]],
  // cuidado personal (cara sur) y su punta
  cuidado: [[-12.9, 50.45, 2.15], [-12.9, 52.6, 1.15]],
  cuidadoNivea: [[-13.3, 51.45, 1.4], [-13.3, 52.55, 1.1]],
  cuidadoPunta: [[-6.45, 53.0, 1.95], [-8.7, 52.99, 1.2]],
  // abarrotes (cara sur): arroz y aceites
  planograma: [[-14.93, 54.15, 1.95], [-14.93, 56.4, 1.5]],
  arroz: [[-14.1, 54.85, 1.65], [-14.1, 56.4, 1.2]],
  aceites: [[-11.7, 54.85, 1.65], [-11.7, 56.4, 1.3]],
  // negociación junto a la punta del estand de mascotas
  negociacion: [[-7.95, 46.2, 1.6], [-9.1, 47.4, 1.42]],
  negociacionCerca: [[-8.35, 46.55, 1.62], [-9.1, 47.4, 1.5]],
  puntaMascotas: [[-6.4, 49.42, 1.95], [-8.7, 49.42, 1.25]],
  // vista cenital (casi ortográfica: cámara alta y lente cerrado)
  cenital: [[-18.6, 52.6, 46], [-18.6, 52.62, 0]],
};

export const ZONAS: { texto: string; sub: string; p: P3; estand?: string }[] = [
  { texto: 'La Huerta', sub: 'Frutas y verduras', p: [-22.3, 53.0, 3.0], estand: 'huerta' },
  { texto: 'Mascotas', sub: 'Perros y gatos', p: [-12.5, 49.4, 3.0], estand: 'mascotas' },
  { texto: 'Cuidado personal', sub: 'Y harinas', p: [-12.5, 53.0, 3.0], estand: 'cuidado' },
  { texto: 'Abarrotes', sub: 'Arroz, aceites, pastas', p: [-12.5, 56.8, 3.0], estand: 'abarrotes' },
  { texto: 'Bebidas y helados', sub: 'Neveras', p: [-26.6, 46.1, 2.9], estand: 'neveras' },
  { texto: 'Frescos y congelados', sub: 'Empacados al vacío', p: [-23.3, 59.5, 3.1], estand: 'refrigerados' },
  { texto: 'Panadería', sub: 'Date un gusto', p: [-16.0, 59.4, 3.0], estand: 'panaderia' },
  { texto: 'La despensa', sub: 'Lácteos', p: [-5.8, 52.2, 3.2], estand: 'lacteos' },
  { texto: 'Carnes', sub: 'Neveras de carne', p: [-5.7, 56.7, 3.2], estand: 'carnes' },
  { texto: 'Whisky', sub: 'Licores', p: [-22.0, 46.1, 3.0], estand: 'whisky' },
  { texto: 'Papas y snacks', sub: 'Paquetes', p: [-22.3, 49.4, 3.0], estand: 'snacks' },
  { texto: 'Vinos y lácteos', sub: 'Yogures y jugos', p: [-22.3, 56.8, 3.0], estand: 'licores' },
];

/** Personajes (nombres de objeto en personajes.glb). */
export const NPC = {
  administrador: 'NPC_Admin_MalGenio',
  mercaderista: 'NPC_Mercaderista',
};

/**
 * Distribución de la tienda (vista cenital): 6 islas intercambiables.
 * La entrada está a la izquierda (x ≈ -32) y las cajas adelante a la izquierda.
 */
export interface EstandIsla { id: string; nombre: string; icono: string; color: string }
export const ISLAS: EstandIsla[] = [
  { id: 'snacks', nombre: 'Snacks y paquetes', icono: '🥨', color: '#FF9F43' },
  { id: 'huerta', nombre: 'La Huerta', icono: '🥬', color: '#3DDC97' },
  { id: 'licores', nombre: 'Vinos y lácteos', icono: '🍷', color: '#C7925B' },
  { id: 'mascotas', nombre: 'Mascotas', icono: '🐾', color: '#8AB4FF' },
  { id: 'cuidado', nombre: 'Cuidado personal', icono: '🧴', color: '#D6A2FF' },
  { id: 'abarrotes', nombre: 'Abarrotes', icono: '🥫', color: '#FFE000' },
];
/** Ranuras: posición del centro de cada isla (Blender). Columna 0 = cerca de la entrada. */
export const RANURAS: { id: string; col: 0 | 1; fila: 0 | 1 | 2; c: [number, number] }[] = [
  { id: 'F1', col: 0, fila: 0, c: [-22.24, 49.42] },
  { id: 'M1', col: 0, fila: 1, c: [-22.24, 53.0] },
  { id: 'B1', col: 0, fila: 2, c: [-22.24, 56.8] },
  { id: 'F2', col: 1, fila: 0, c: [-12.49, 49.42] },
  { id: 'M2', col: 1, fila: 1, c: [-12.49, 53.0] },
  { id: 'B2', col: 1, fila: 2, c: [-12.49, 56.8] },
];
