# Academia del Punto de Venta · Éxito (versión 0.2)

Experiencia web de formación para mercaderistas: una tienda en 3D con una ruta **lineal y guiada** de actividades, cada una en un estand distinto, y una intro que explica los conceptos básicos de mercadeo y ejecución en el punto de venta. Funciona en computador y en celular desde el navegador, sin instalar nada.

## Cómo abrirla

1. Doble clic en **`Abrir experiencia.bat`**. La primera vez instala lo necesario (requiere internet).
2. Se abre el navegador en `http://localhost:5173`.
3. **Para probar en un celular**: el celular debe estar en la misma red wifi. Escriba en el navegador del celular la dirección **Network** que aparece en la ventana negra (por ejemplo `http://192.168.1.20:5173`).

## La ruta (10 pasos)

| # | Paso | Dónde ocurre | Qué hace la persona |
|---|------|--------------|---------------------|
| — | Intro: conceptos básicos | Toda la tienda | Título y 10 conceptos explicados en la tienda: marketing y mercadeo, cadena y canales de distribución, trade marketing, partes de la góndola, espacio natural y adicional, planograma, OSA/OOS, Share of Shelf, PUM e index (se puede saltar) |
| 1 | Cómo usar esta herramienta | Zona de cajas | Toca la caja, aprende a mirar alrededor (arrastrar / rueda) y conoce los botones |
| 2 | Conozca la tienda | Toda la tienda | Recorrido por el layout (huerta, bebidas y helados, frescos, panadería, carnes, despensa, abarrotes) y juego: tocar en el plano el estand donde el cliente encuentra cada producto |
| 3 | Las partes de la góndola | Estand de cuidado personal y su punta | Toca góndola, entrepaño, entrepaño caliente, cara, bloque de marca, categoría, precio y punta; cuenta caras |
| 4 | Arme el planograma | Abarrotes · bahía del arroz (entrepaño caliente) | Arrastra (o toca) 9 paquetes de arroz; luego elige la etiqueta de precio correcta entre tres |
| 5 | Encuentre los errores | Frescos, congelados y empacados al vacío | Encuentra 4 errores (producto fuera de su categoría, empaque al revés, producto de lado y precio de otro producto); botones «Ver» para revisar cada parte |
| 6 | Matemáticas en el punto de venta | Despensa, arroz, nevera de bebidas, whisky y aceites | 7 ejercicios con los ejemplos de la capacitación (precio final $7.012,50; descuento percibido 44,12 %; PUM; index; Share of Shelf) |
| 7 | Cacería de agotados | Neveras de carne | Encuentra 6 bandejas faltantes contra reloj (botones «Ver» por puerta) y calcula el OSA |
| 8 | Distribuya la tienda | Vista cenital | Intercambia los 6 estands de isla y recibe un puntaje por 6 reglas |
| 9 | Negocie un espacio adicional | Pasillo del estand de mascotas | Elige la marca (Donkan, Ringo o Mirringo), conversa con el administrador con 20 s por respuesta (la situación cambia cada vez) y, si lo logra, arma el exhibidor adicional |
| 10 | Resultados y certificado | — | Certificado imprimible |

## Controles y ayudas

- **Tocar / clic**: interactuar con los objetos resaltados.
- **Recuadro de tarea** (arriba, con luz amarilla tenue): dice siempre qué hay que hacer en ese momento.
- **Recuadros de luz en la tienda**: marcan dónde va algo ("Aquí va la etiqueta", huecos del planograma, pistas).
- **En computador**: arrastrar para mirar alrededor, **rueda del mouse** para acercarse, doble clic o «Volver a la vista» para regresar. **En celular**: un dedo para mirar, dos para acercarse.
- **Conceptos**: glosario completo de la capacitación, con buscador.
- **Explorar**: camina libremente por la tienda en cualquier momento (W A S D o flechas, arrastrar para mirar, rueda para avanzar, Shift para ir más rápido; en celular, flechas en pantalla). No atraviesa paredes ni estands. «Volver a la actividad» (o Esc) regresa exactamente a donde estaba.
- **Voz**: apagada por defecto; se enciende con el botón «Voz».
- **Música** y **Efectos**: botones de la barra. La música de ambiente es `public/musica/ambiente.mp3` (versión liviana, 96 kbps, del archivo de `Texturas exito/musica`): suena en bucle, baja sola mientras habla la voz y arranca con el primer toque. Los efectos de acierto, error y transición se generan con WebAudio (`src/ui/sonido.ts`).
- **Celular**: el panel se puede plegar (flecha arriba a la derecha) para ver la tienda, el texto largo se recorta con «Ver más», y la resolución se ajusta sola según la fluidez del equipo (hasta 2×).
- **Intro**: avanza solo cuando la persona toca «Siguiente» (o Enter / espacio / flecha derecha). «Saltar intro» sigue disponible.
- **Inducción**: un cursor amarillo señala cada botón real de la barra mientras se explica.
- **Tecla P** (pruebas): abre un menú para saltar a la intro, a cualquier paso o al certificado.

## Voz neural

### Voces con Gemini (Google AI Studio) — recomendado
1. Cree una clave en **aistudio.google.com → Get API key**.
2. Abra el estudio de voces con `npm run estudio-voces` (se abre en http://localhost:5180) y pegue la clave. Se guarda solo en `herramientas/.gemini-key`, que está en `.gitignore` y nunca se publica.
3. Escuche muestras con distintas voces y estilos para la **narradora** y para **don Carlos**. Con «Buscar voces por acento» puede añadir voces de la biblioteca extendida (por ejemplo `es-CO`).
4. Toque **«Guardar y usar Gemini»** y luego **«Generar los audios que faltan»** (también funciona `npm run voces`).
5. Suba la carpeta `public/voz` al repositorio para que la página publicada tenga las voces nuevas.
- Mientras no se generen los audios de Gemini, la experiencia sigue con la voz anterior (edge-tts): el campo `proveedor` de `herramientas/voz.json` decide cuál se usa.
- El generador espera y reintenta si la API pide bajar el ritmo (límite de uso de la cuenta gratuita).

### Voz anterior (edge-tts)

- Cada frase es un audio MP3 de voz neural de Microsoft (edge-tts), guardado en `public/voz/`.
- **Generar todas las voces de una vez** (después de cambiar textos o la voz): `npm run voces`. Genera solo las que faltan.
- La voz y la velocidad están en `herramientas/voz.json`: narradora `es-CO-SalomeNeural` y, para don Carlos (el administrador de la negociación), `vozHombre: es-CO-GonzaloNeural`. Sus frases están en `src/datos/dialogosAdmin.js` (para cada marca). Se usan voces nativas de Colombia porque las «multilingües» (Ava) leían frases cortas en inglés o francés (comprobado transcribiendo los audios).
- Antes de leer, el texto se normaliza (`src/ui/textoVoz.js`): `$5.200` → «5200 pesos», `12,5%` → «12 coma 5 por ciento», y las palabras en MAYÚSCULAS se leen como palabras (no letra por letra), salvo siglas como PUM o SKU.
- Solo se pueden generar por adelantado los textos fijos. Si un texto lleva variables (`${…}`), el código lee por separado las partes fijas.
- La boca de don Carlos se mueve con el volumen de su voz (lipsync básico, `voz.nivel()`). Para comparar voces: `npm run voces -- --muestras` crea la carpeta `muestras_voz/` con la misma frase en varias voces.
- Título y texto se leen como frases separadas; la siguiente se precarga. Al tocar cualquier botón o cerrar el panel, la voz se calla de inmediato (no se superponen).
- Ya no se usa la voz del navegador (sonaba robótica): si falta un audio, en desarrollo se genera al momento y en la versión publicada simplemente no se lee.
- Requiere Python con `edge-tts` (`python -m pip install edge-tts`) y conexión a internet al generar.
## Calidad gráfica

Se detecta sola: **alta** en computador (sombras en cascada, oclusión ambiental SSAO, bloom, antialiasing ×4, grano y aberración sutiles), **media** en tabletas y **baja** en celulares. Se puede forzar con `?calidad=alta|media|baja` en la dirección.

## Estructura del proyecto

```
public/
  modelos/tienda.glb        <- tienda completa exportada desde Blender (incluye piso, techo, paredes y lámparas)
  modelos/personajes.glb    <- personajes con su pose
  modelos/escena.json       <- luces de Blender y caja de cada estand
  entorno/interior.env      <- iluminación ambiental (reflejos)
  voz/                      <- audios de la voz neural (se generan solos)
  texturas/productos/       <- empaques, etiquetas de precio y letreros
src/
  datos/tienda.ts           <- tomas de cámara, zonas, islas y ranuras (coordenadas de Blender)
  actividades/*.ts          <- una actividad por archivo (distribucion.ts es la vista cenital)
  core/mundo.ts             <- motor 3D: luces, posproceso, cámara cinematográfica, resaltado
  core/etiquetas.ts         <- dibuja etiquetas de precio (y sus variantes con errores)
  ui/                       <- interfaz de vidrio, voz e iconos
herramientas/exportar_glb.py <- script de exportación desde Blender
```

## Actualizar modelos desde Blender

1. Haga los cambios en `EXITO.blend` y **guarde** (Ctrl+S).
2. Doble clic en **`Actualizar modelos desde Blender.bat`** (no modifica el archivo original).
3. Recargue la página.

Qué hace el exportador:
- La **estructura oculta** (piso `Plane.002`, techo `Plane.003`, cubierta, cielo raso, paredes, vitrina y lámparas) se muestra y se exporta con nombres `ESTR_*`.
- Las **luces** de Blender se guardan en `escena.json` y la web las recrea.
- Cada estand se une en un objeto `STAND_<id>` según su posición (ver `ESTANDS` en el script). Así se pueden resaltar y mover en la actividad de distribución. Cada colección se reduce por separado para no perder productos pequeños.
- Las colecciones `Nuevo_Gondola_Clientes`, `Nuevo_POP`, `Nuevo_Caja_2` y `Nuevo_NPC` se mantienen separadas porque las actividades las usan por **nombre**.
- Si mueve un estand de isla en Blender, actualice `ESTANDS` en el script y `RANURAS` en `src/datos/tienda.ts`.

## Ajustes que hace el exportador (solo en la copia exportada; el .blend no cambia)

- **Colores procedurales** (ColorRamp, ladrillo): se convierten en un color fijo, porque la web no los entiende (por eso el pan se veía blanco).
- **Caja registradora**: `Cube.3626` se exporta como `Caja2_Cuerpo` (la inducción la toca por nombre).
- **Planograma**: el arroz del entrepaño 1,39 m de la bahía izquierda (abarrotes, cara sur) se exporta aparte (`GRP_Planograma`) para que la actividad lo retire y la persona lo arme.
- **Agotados**: 6 bandejas de las neveras de carne no se exportan (son los huecos); su posición queda en `escena.json`.
- **Errores**: 3 productos de frescos no se exportan; la web pone en su lugar un detergente, un chorizo al revés y unos nuggets de lado (entre las papas congeladas del entrepaño de 1,39 m, a la altura de los ojos).
- **Bolsas de papas y snacks**: el frente y el reverso vienen en una sola imagen y Blender elige la mitad con nodos (Mapping + Mix). El exportador hornea esa elección en las UV, porque la web no entiende esos nodos.
- Estos nombres están en `WEB_GRUPOS` y `WEB_QUITAR` del script `herramientas/exportar_glb.py`. Si cambia esos productos en Blender, actualice allí los nombres.
- **Nevera de bebidas y helados** (`Nevera_Productos`): sus productos se exportan **sueltos** en `public/modelos/nevera.glb` (sin Draco, que falla con esas mallas). Comparten malla, así que en la web son instancias y pesan poco; no se simplifican (antes se deformaban las etiquetas) y cada uno lleva su marca (`marca` en los extras). La actividad de Share of Shelf los cambia de lugar. Los vasos y tarros de helado repiten la imagen de la caja 3 veces alrededor para que no se vea estirada, y la botella de Gatorade se simplifica a la mitad.
- Las colecciones de productos con etiqueta (`Cuidado_Productos`, `Harinas_Productos`, `Surtido_Productos`, `Frescos_Productos`, `Lacteos_Productos`) no se simplifican al exportar.
## Atajos de desarrollo

- `?intro`: vuelve a mostrar la intro.
- `?paso=4`: abre directamente la actividad 4 (también `?paso=intro` y `?paso=certificado`). Funciona también en la versión publicada; es lo que usa el menú de la tecla P.

## Publicar en internet

`npm run build` genera la carpeta `dist/`, que se puede subir a cualquier hosting estático (Netlify, Cloudflare Pages, Vercel).

## Pendientes conocidos

- Logo oficial y **autorización de uso de las marcas** (Éxito y marcas cliente).
- El modelo pesa unos 24 MB: en celulares con datos móviles la primera carga tarda.
- El decodificador de modelos comprimidos (Draco) se descarga de `cdn.babylonjs.com`, así que la primera carga necesita internet.
