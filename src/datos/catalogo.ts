/**
 * Catálogo de productos que la aplicación coloca en la góndola de clientes.
 * Medidas en metros (ancho, fondo, alto). La textura es public/texturas/productos/<sku>.png
 * y la etiqueta de precio TAG_<sku>.png.
 */
export interface Producto { sku: string; marca: string; nombre: string; contenido: string; precio: number; medida: [number, number, number]; /** Imagen (si varias presentaciones comparten la misma). */ imagen?: string }

export const CATALOGO: Record<string, Producto> = {
  HDV_Spaghetti: { sku: 'HDV_Spaghetti', marca: 'Harinera del Valle', nombre: 'Pasta spaghetti', contenido: '500 g', precio: 3900, medida: [0.16, 0.05, 0.26] },
  HDV_Conchitas: { sku: 'HDV_Conchitas', marca: 'Harinera del Valle', nombre: 'Pasta conchitas', contenido: '250 g', precio: 2300, medida: [0.13, 0.045, 0.20] },
  HDV_HarinaTrigo: { sku: 'HDV_HarinaTrigo', marca: 'Harinera del Valle', nombre: 'Harina de trigo', contenido: '1000 g', precio: 4200, medida: [0.14, 0.08, 0.22] },
  DIANA_Arroz1000: { sku: 'DIANA_Arroz1000', marca: 'Grupo Diana', nombre: 'Arroz blanco', contenido: '1000 g', precio: 5200, medida: [0.15, 0.07, 0.24] },
  DIANA_Arroz500: { sku: 'DIANA_Arroz500', marca: 'Grupo Diana', nombre: 'Arroz blanco', contenido: '500 g', precio: 2800, medida: [0.12, 0.06, 0.19] },
  POLAR_HarinaMaiz: { sku: 'POLAR_HarinaMaiz', marca: 'Alimentos Polar', nombre: 'Harina de maíz', contenido: '1000 g', precio: 4600, medida: [0.14, 0.08, 0.23] },
  ELREY_Comino: { sku: 'ELREY_Comino', marca: 'El Rey', nombre: 'Comino molido', contenido: '55 g', precio: 2900, medida: [0.06, 0.06, 0.11] },
  ELREY_Sazonador: { sku: 'ELREY_Sazonador', marca: 'El Rey', nombre: 'Sazonador completo', contenido: '110 g', precio: 3400, medida: [0.07, 0.07, 0.13] },
  KOLADO_Cafe250: { sku: 'KOLADO_Cafe250', marca: 'Kolado Caffe', nombre: 'Café molido', contenido: '250 g', precio: 9800, medida: [0.10, 0.06, 0.18] },
  KOLADO_Cafe500: { sku: 'KOLADO_Cafe500', marca: 'Kolado Caffe', nombre: 'Café molido', contenido: '500 g', precio: 18500, medida: [0.13, 0.07, 0.22] },
  BRINSA_Det900: { sku: 'BRINSA_Det900', marca: 'Brinsa', nombre: 'Detergente en polvo', contenido: '900 g', precio: 8350, medida: [0.18, 0.07, 0.26] },
  BRINSA_Det1000: { sku: 'BRINSA_Det1000', marca: 'Brinsa', nombre: 'Detergente en polvo', contenido: '1000 g', precio: 7550, medida: [0.19, 0.07, 0.28] },
  BRINSA_Liquido: { sku: 'BRINSA_Liquido', marca: 'Brinsa', nombre: 'Detergente líquido', contenido: '1000 ml', precio: 9900, medida: [0.11, 0.08, 0.27] },
  FAMILIA_Papel4: { sku: 'FAMILIA_Papel4', marca: 'Grupo Familia', nombre: 'Papel higiénico', contenido: '4 rollos', precio: 7900, medida: [0.22, 0.11, 0.13] },
  FAMILIA_Papel12: { sku: 'FAMILIA_Papel12', marca: 'Grupo Familia', nombre: 'Papel higiénico', contenido: '12 rollos', precio: 21900, medida: [0.33, 0.22, 0.24] },
  SUPERRICAS_Papas: { sku: 'SUPERRICAS_Papas', marca: 'Super Ricas', nombre: 'Papas fritas', contenido: '105 g', precio: 3500, medida: [0.16, 0.05, 0.22] },
  // --- productos de los estands nuevos (texturas recortadas de "Texturas exito") ---
  ROA_Arroz1000: { sku: 'ROA_Arroz1000', marca: 'Arroz Roa', nombre: 'Arroz integral', contenido: '1000 g', precio: 5800, medida: [0.15, 0.07, 0.25] },
  FLORHUILA_Arroz1000: { sku: 'FLORHUILA_Arroz1000', marca: 'Florhuila', nombre: 'Arroz integral', contenido: '1000 g', precio: 5200, medida: [0.15, 0.075, 0.24] },
  BUGA_Aceite1000: { sku: 'BUGA_Aceite1000', marca: 'Buga', nombre: 'Aceite de oliva extra virgen', contenido: '1000 ml', precio: 38900, medida: [0.095, 0.075, 0.28] },
  CANOLA_Aceite1000: { sku: 'CANOLA_Aceite1000', marca: 'Canola Life', nombre: 'Aceite de canola', contenido: '1000 ml', precio: 12900, medida: [0.086, 0.086, 0.3] },
  COLINA_Yogur1000: { sku: 'COLINA_Yogur1000', marca: 'La Colina', nombre: 'Yogur bebible', contenido: '1000 ml', precio: 8250, medida: [0.09, 0.09, 0.23] },
  NIVEA_Crema500: { sku: 'NIVEA_Crema500', marca: 'Nivea', nombre: 'Crema corporal', contenido: '500 ml', precio: 21900, medida: [0.08, 0.05, 0.19] },
  FR_Chorizo: { sku: 'FR_Chorizo', marca: 'La Pradera', nombre: 'Chorizo santarrosano', contenido: '480 g', precio: 13900, medida: [0.2, 0.04, 0.24] },
  FR_Nuggets: { sku: 'FR_Nuggets', marca: 'Frío Listo', nombre: 'Nuggets de pollo', contenido: '500 g', precio: 15900, medida: [0.18, 0.05, 0.24] },
  FR_Jamon: { sku: 'FR_Jamon', marca: 'La Pradera', nombre: 'Jamón de cerdo tajado', contenido: '250 g', precio: 8900, medida: [0.15, 0.02, 0.15] },
  // alimento para mascotas (negociación y exhibidor adicional)
  PET_Donkan1: { sku: 'PET_Donkan1', marca: 'Donkan', nombre: 'Alimento perros adultos', contenido: '1 kg', precio: 9900, medida: [0.14, 0.06, 0.21], imagen: 'PET_Donkan' },
  PET_Donkan3: { sku: 'PET_Donkan3', marca: 'Donkan', nombre: 'Alimento perros adultos', contenido: '3 kg', precio: 26900, medida: [0.19, 0.085, 0.29], imagen: 'PET_Donkan' },
  PET_Ringo1: { sku: 'PET_Ringo1', marca: 'Ringo', nombre: 'Alimento perros adultos', contenido: '1 kg', precio: 8900, medida: [0.14, 0.06, 0.21], imagen: 'PET_Ringo' },
  PET_Ringo3: { sku: 'PET_Ringo3', marca: 'Ringo', nombre: 'Alimento perros adultos', contenido: '3 kg', precio: 24500, medida: [0.19, 0.085, 0.29], imagen: 'PET_Ringo' },
  PET_Mirringo1: { sku: 'PET_Mirringo1', marca: 'Mirringo', nombre: 'Alimento gatos adultos', contenido: '1 kg', precio: 11900, medida: [0.14, 0.06, 0.21], imagen: 'PET_Mirringo' },
  PET_Mirringo3: { sku: 'PET_Mirringo3', marca: 'Mirringo', nombre: 'Alimento gatos adultos', contenido: '3 kg', precio: 32900, medida: [0.19, 0.085, 0.29], imagen: 'PET_Mirringo' },
  PET_Excellent1: { sku: 'PET_Excellent1', marca: 'Purina Excellent', nombre: 'Alimento gatos', contenido: '1 kg', precio: 21900, medida: [0.14, 0.06, 0.21], imagen: 'PET_Excellent' },
  FR_Papas: { sku: 'FR_Papas', marca: 'Frío Listo', nombre: 'Papas a la francesa', contenido: '1000 g', precio: 9900, medida: [0.2, 0.07, 0.3] },
};

export const nombreCompleto = (sku: string) => { const p = CATALOGO[sku]; return `${p.nombre} ${p.marca} ${p.contenido}`; };
export const imagenProducto = (sku: string) => `texturas/productos/${CATALOGO[sku]?.imagen ?? sku}.png`;
export const imagenPrecio = (sku: string) => `texturas/productos/TAG_${sku}.png`;
