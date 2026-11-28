// Lo que dice don Carlos (el administrador) en la negociación.
// Está en un archivo .js aparte para que herramientas/generar_voces.mjs lo importe y genere
// cada frase, para cada marca, con la voz de hombre (vozHombre en herramientas/voz.json).

/** Marcas que se pueden negociar. */
export const MARCAS = [
  { id: 'donkan', nombre: 'Donkan', chica: 'PET_Donkan1', grande: 'PET_Donkan3', categoria: 'alimento para perros', share: 22, crecimiento: '8%', competidor: 'PET_Excellent1' },
  { id: 'ringo', nombre: 'Ringo', chica: 'PET_Ringo1', grande: 'PET_Ringo3', categoria: 'alimento para perros', share: 18, crecimiento: '11%', competidor: 'PET_Excellent1' },
  { id: 'mirringo', nombre: 'Mirringo', chica: 'PET_Mirringo1', grande: 'PET_Mirringo3', categoria: 'alimento para gatos', share: 26, crecimiento: '6%', competidor: 'PET_Excellent1' },
];

/** Frases de don Carlos para una marca. */
export function lineasAdmin(m) {
  const M = m.nombre;
  return {
    apertura: [
      '¿Usted otra vez? Estoy muy ocupado, tengo la tienda llena. Tiene dos minutos.',
      'Si viene a pedirme algo, hágalo rápido. Hoy me faltó personal y estoy de mal genio.',
    ],
    objecion: [
      '¿Una propuesta? El espacio adicional ya lo tengo con otra marca. ¿Por qué tendría que cambiarlo?',
      'No tengo espacio. Mire cómo está el pasillo: no cabe nada más.',
      `¿${M}? Esa marca no se mueve mucho aquí. No me convence.`,
    ],
    beneficio: [
      'Mmm… ¿y qué gana la tienda? Poner un exhibidor nuevo le da más trabajo a mi personal.',
      '¿Y quién me garantiza que no se va a quedar vacío en dos días?',
    ],
    cierre: [
      'Está bien… ¿y por cuánto tiempo lo necesita?',
      'Bueno, lo pensaré. Pásese la otra semana.',
    ],
    impaciente: '¿Y entonces? No tengo todo el día.',
    acepta: `De acuerdo. Tiene el espacio para ${M} por dos semanas. Y lo quiero bien organizado.`,
    rechaza: 'Hoy no es posible. Vuelva otro día con una mejor propuesta.',
  };
}

/** Todas las frases de don Carlos, para todas las marcas (las usa el generador de voces). */
export function todasLasLineasAdmin() {
  return [...new Set(MARCAS.flatMap((m) => Object.values(lineasAdmin(m)).flat()))];
}
