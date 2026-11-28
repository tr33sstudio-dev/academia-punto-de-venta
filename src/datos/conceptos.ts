/**
 * Conceptos básicos de mercadeo y ejecución en el punto de venta (material de la capacitación).
 * Se usan en la intro (explicación visual) y en el botón «Conceptos» de la barra (glosario).
 */
export interface Concepto { termino: string; definicion: string }
export interface Categoria { titulo: string; conceptos: Concepto[] }

export const GLOSARIO: Categoria[] = [
  {
    titulo: 'Mercadeo y distribución',
    conceptos: [
      { termino: 'Marketing', definicion: 'Se encarga de generar la comunicación, el concepto y las estrategias de un producto, marca o categoría.' },
      { termino: 'Mercadeo', definicion: 'Se encarga de llevar esa comunicación o estrategia a la realidad en los puntos de distribución.' },
      { termino: 'Canales de distribución', definicion: 'Son los medios y puntos mediante los cuales un fabricante hace llegar sus productos al consumidor final.' },
      { termino: 'Cadena de distribución', definicion: 'Es el recorrido que realiza un producto desde el fabricante hasta el consumidor final. Incluye almacenamiento, transporte, mayoristas y minoristas.' },
      { termino: 'Fabricante', definicion: 'Empresa o persona que crea y produce los artículos que posteriormente se comercializan.' },
      { termino: 'Mayorista', definicion: 'Comerciante que compra y vende productos en grandes cantidades.' },
      { termino: 'Minorista', definicion: 'Comerciante que vende productos directamente al consumidor, generalmente en pequeñas cantidades.' },
      { termino: 'Trade Marketing', definicion: 'Estrategia que busca fortalecer la comercialización de los productos en los canales de distribución, negociando espacios, exhibiciones y condiciones de presencia en el punto de venta.' },
    ],
  },
  {
    titulo: 'Tipos de canales de distribución',
    conceptos: [
      { termino: 'Canal moderno', definicion: 'Grandes superficies donde se encuentran diferentes categorías de productos bajo un mismo techo. Ejemplo: Éxito, Jumbo y Olímpica.' },
      { termino: 'Canal tradicional', definicion: 'Tiendas de barrio y minimercados, caracterizados por su cercanía con el consumidor y espacios más pequeños.' },
      { termino: 'Canal mayorista', definicion: 'Establecimientos enfocados principalmente en vender grandes volúmenes de productos.' },
      { termino: 'Cash and Carry', definicion: 'Formato de autoservicio mayorista en el que el cliente compra, paga y transporta sus productos.' },
      { termino: 'Hard Discounter', definicion: 'Tiendas enfocadas en ofrecer precios económicos, con presencia de marcas propias y productos de bajo costo.' },
      { termino: 'Tiendas especializadas', definicion: 'Establecimientos dedicados a una categoría o tipo de producto, como licoreras, ferreterías y tiendas de tecnología.' },
      { termino: 'Canal TAT', definicion: 'Significa tienda a tienda. Se refiere a la distribución y atención comercial de las tiendas.' },
      { termino: 'Canal exclusivo o especializado', definicion: 'Puntos dedicados a determinados productos, como tabaqueras y otros establecimientos especializados.' },
      { termino: 'Farmacias', definicion: 'Establecimientos dedicados a productos farmacéuticos; algunas cadenas también comercializan productos de belleza, tecnología y confitería.' },
      { termino: 'Tiendas departamentales', definicion: 'Grandes establecimientos que agrupan diferentes categorías de productos.' },
      { termino: 'Tiendas de conveniencia', definicion: 'Establecimientos que ofrecen productos de consumo cotidiano y compras rápidas.' },
      { termino: 'Pañaleras', definicion: 'Tiendas especializadas en productos para bebés.' },
    ],
  },
  {
    titulo: 'Exhibición y organización de productos',
    conceptos: [
      { termino: 'Góndola', definicion: 'Estantería donde se exhiben los productos para que los consumidores puedan observarlos y comprarlos. También se conoce como percha en algunos países.' },
      { termino: 'Espacio natural', definicion: 'Lugar habitual dentro de la góndola o pasillo donde se encuentra exhibida una categoría de productos.' },
      { termino: 'Espacio adicional', definicion: 'Lugar extra donde se exhibe un producto fuera de su ubicación habitual, por ejemplo, cerca de las cajas registradoras.' },
      { termino: 'Categoría', definicion: 'Familia de productos que cumplen una misma función o satisfacen una necesidad similar. Ejemplo: cuidado capilar.' },
      { termino: 'Entrepaño', definicion: 'División horizontal de la góndola donde se organizan y exhiben los productos.' },
      { termino: 'SKU', definicion: 'Código único utilizado para identificar un producto y diferenciarlo de otros.' },
      { termino: 'Cara (Facing)', definicion: 'Espacio frontal que ocupa un producto en la góndola, mostrando su marca y presentación.' },
      { termino: 'Punta de góndola', definicion: 'Espacio ubicado en los extremos de una góndola que puede utilizarse para exhibiciones adicionales.' },
      { termino: 'Exhibiciones adicionales', definicion: 'Ubicaciones extra donde se presenta un producto para aumentar su visibilidad y oportunidades de venta.' },
      { termino: 'Planograma', definicion: 'Representación visual que indica cómo deben organizarse los productos dentro de una góndola.' },
      { termino: 'Planometría', definicion: 'Distribución y planificación de los espacios de exhibición, indicando ubicación, cantidad y orden de los productos.' },
      { termino: 'Entrepaño caliente', definicion: 'Espacio ubicado aproximadamente a la altura de los ojos, entre 1,60 y 1,75 metros, que tiene alta visibilidad para el consumidor.' },
      { termino: 'Layout', definicion: 'Distribución física de la tienda: góndolas, pasillos, mostradores y cajas, organizada para orientar el recorrido de los clientes.' },
    ],
  },
  {
    titulo: 'Indicadores de mercadeo y participación',
    conceptos: [
      { termino: 'Share of Shelf (SOS)', definicion: 'Participación del espacio que ocupa una marca dentro de la exhibición total de una categoría.' },
      { termino: 'Share of Voice (SOV)', definicion: 'Participación de una marca en las conversaciones o menciones relacionadas con una categoría o mercado.' },
      { termino: 'OSA (On Shelf Availability)', definicion: 'Indicador que mide si un producto está disponible y exhibido en el anaquel para que el consumidor pueda comprarlo.' },
      { termino: 'Out of Stock (OOS)', definicion: 'Situación en la que un producto se encuentra agotado o no está disponible en el punto de venta.' },
      { termino: 'Market Share', definicion: 'Participación de una marca dentro del mercado, medida mediante aspectos como ventas, volumen o preferencia de los consumidores.' },
      { termino: 'Benchmarking', definicion: 'Análisis de los competidores para identificar oportunidades, comparar resultados y encontrar aspectos que se pueden mejorar.' },
      { termino: 'Participación de marca', definicion: 'Porcentaje del espacio disponible en una categoría que corresponde a una marca frente a sus competidores.' },
      { termino: 'Disponibilidad del portafolio', definicion: 'Garantizar que los diferentes productos de una marca estén disponibles para su comercialización.' },
    ],
  },
  {
    titulo: 'Distribución y ejecución en el punto de venta',
    conceptos: [
      { termino: 'Anaquel', definicion: 'Espacio o estante donde se colocan los productos para su exhibición.' },
      { termino: 'Portafolio', definicion: 'Conjunto de productos que ofrece una marca o empresa.' },
      { termino: 'Material POP', definicion: 'Material publicitario utilizado en el punto de venta para llamar la atención sobre un producto o marca.' },
      { termino: 'Bloques de marca', definicion: 'Organización agrupada de los productos de una misma marca dentro de la exhibición.' },
      { termino: 'Chequeo de precios', definicion: 'Verificación de que los productos tengan el precio correcto y visible.' },
      { termino: 'Reventa', definicion: 'Actividades que buscan generar oportunidades adicionales de venta mediante espacios extra de exhibición, además del espacio natural.' },
      { termino: 'Exhibición vertical', definicion: 'Organización de los productos de una misma marca o referencia en sentido vertical, siguiendo las indicaciones del establecimiento.' },
      { termino: 'Gramaje', definicion: 'Cantidad de producto expresada en gramos. Es importante para organizar y comparar presentaciones.' },
      { termino: 'Experiencia de compra', definicion: 'Conjunto de sensaciones y percepciones que tiene el consumidor durante su recorrido y proceso de compra.' },
    ],
  },
  {
    titulo: 'Conceptos matemáticos y comerciales',
    conceptos: [
      { termino: 'Descuento percibido', definicion: 'Valor porcentual que representa un obsequio o beneficio promocional frente al precio regular. Fórmula: valor del obsequio ÷ valor de la compra regular × 100. Ejemplo: 15.000 ÷ 34.000 × 100 = 44,12 %.' },
      { termino: 'Precio final de venta', definicion: 'Valor que finalmente paga el consumidor después de aplicar los descuentos. Fórmula: precio original − (precio original × descuento). Ejemplo: $8.250 con 15 % = $7.012,50.' },
      { termino: 'Index de precio', definicion: 'Indica qué tan competitivo es el precio frente a la competencia. Fórmula: (precio de mi producto ÷ precio de la competencia × 100) − 100.' },
      { termino: 'PMU / PUM (precio por unidad de medida)', definicion: 'Valor que cuesta una unidad de medida del producto, por ejemplo un gramo o un mililitro. Permite comparar productos con diferentes cantidades.' },
      { termino: 'Parity', definicion: 'Situación en la que el índice de precio es 100: el producto está al mismo nivel de precio que la competencia.' },
      { termino: 'Precio por encima de la competencia', definicion: 'Cuando el índice de precio es superior a 100.' },
      { termino: 'Precio por debajo de la competencia', definicion: 'Cuando el índice de precio es inferior a 100.' },
      { termino: 'Participación entre lineales', definicion: 'Caras de mi marca ÷ caras totales de la categoría × 100. También se puede calcular con centímetros de exhibición.' },
    ],
  },
  {
    titulo: 'Otros términos',
    conceptos: [
      { termino: 'Universo de categoría', definicion: 'Total de marcas y productos que pertenecen a una misma categoría y compiten entre sí.' },
      { termino: 'Días de inventario', definicion: 'Tiempo estimado durante el cual el inventario disponible puede cubrir la demanda o las ventas.' },
      { termino: 'Descuento promocional', definicion: 'Beneficio económico aplicado a un producto mediante una promoción.' },
      { termino: 'Maquila', definicion: 'Fabricación de productos por parte de una empresa para otra, que puede comercializarlos bajo su propia marca.' },
      { termino: 'Formato WOW', definicion: 'Formato de establecimiento que busca generar una experiencia de compra destacada.' },
    ],
  },
];
