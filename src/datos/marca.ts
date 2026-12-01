/**
 * Identidad visual. Cambie estos valores para adaptar la experiencia a otra marca
 * (por ejemplo Visión & Marketing). El logo oficial se coloca en public/marca/
 * y se indica aquí su nombre de archivo.
 */
export const MARCA = {
  empresa: 'Éxito',
  programa: 'Academia del Punto de Venta',
  subtitulo: 'Formación para mercaderistas',
  /** Archivo dentro de public/marca/. Reemplácelo por el logo oficial autorizado. */
  logo: 'marca/icono.svg',
  colores: {
    marca: '#FFE000',      // amarillo corporativo
    marcaOscuro: '#E6C800',
    tinta: '#1D1D1B',      // textos y barras
    superficie: '#FFFFFF',
    fondo: '#F3F3F1',
    borde: '#D9D9D4',
    suave: '#6B6B66',
    exito: '#1E7B3A',
    error: '#B3261E',
    info: '#1F4E79',
  },
};

// Solo en desarrollo: ?marca=neutra quita la marca del cliente (para grabar videos de venta).
if (import.meta.env.DEV && new URLSearchParams(location.search).get('marca') === 'neutra') Object.assign(MARCA, { empresa: 'Demo', logo: 'marca/neutro.svg' });
