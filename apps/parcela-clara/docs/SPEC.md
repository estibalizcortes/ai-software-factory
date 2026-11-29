# Parcela Clara — especificación y criterios de aceptación

Revisión **en el navegador** de lotes de ficheros de geolocalización de parcelas (GeoJSON,
KML y CSV) antes de presentar una declaración de diligencia debida del Reglamento (UE)
2023/1115 (EUDR). Genera un informe por fichero (por proveedor) y GeoJSON de salida.

Solo comprueba **formato y geometría**. No dice que algo «cumpla el EUDR», no analiza
deforestación ni legalidad y no envía nada a TRACES.

## Fuentes (consultadas el 29/11/2026 mediante lectura automatizada)

- [G] Descripción del fichero GeoJSON del sistema de información:
  <https://eudr.webcloud.ec.europa.eu/tracesnt/help/eudr-documentation/operator/geojson-description.html>
- [V] Reglas de validación:
  <https://eudr.webcloud.ec.europa.eu/tracesnt/help/eudr-documentation/operator/validation-rules.html>
- [L] Texto consolidado a 26/12/2025, art. 2(28) (definición de geolocalización) y art. 38 (fechas):
  <https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX%3A02023R1115-20251226>
- [F] Preguntas frecuentes de la Comisión, 5.ª versión (no vinculantes):
  <https://environment.ec.europa.eu/document/download/744919a7-8650-4850-89ad-a597268cd69e_en?filename=FAQ-UPDATE-5th-Iteration+FINAL.pdf>

Fecha de aplicación según [L]: 30/12/2026 con carácter general (art. 38.2) y 30/06/2027 para
personas físicas y micro o pequeñas empresas establecidas a 31/12/2024, salvo los productos
ya cubiertos por el Reglamento (UE) 995/2010 (art. 38.3).

El Reglamento Delegado (UE) 2026/2102 ([DOUE de 17/09/2026](https://eur-lex.europa.eu/eli/reg_del/2026/2102/oj/eng),
leído de forma automatizada el 29/11/2026) cambia el anexo I: los productos añadidos se rigen
desde el 30/12/2027 y se retiran otros (entre ellos cueros y pieles bovinos y la soja para
siembra). La aplicación no comprueba qué productos están dentro del alcance.

## Criterios de aceptación (definidos antes de programar)

### Entrada

| # | Criterio |
|---|----------|
| CA1 | Acepta varios ficheros a la vez (selector o arrastrar). Tipo detectado por el contenido: GeoJSON, KML o CSV. Un fichero ilegible no impide revisar los demás y aparece en el informe con su motivo. |
| CA2 | GeoJSON: `FeatureCollection`, `Feature` o geometría suelta (se envuelve y se anota). UTF-8 con o sin BOM. Los decimales se leen del **texto original** (sin pasar antes por coma flotante). Rechaza JSON no válido, claves repetidas en un objeto, anidamiento excesivo y un miembro `crs` que no sea WGS 84. |
| CA3 | KML: `Placemark` con `Point`, `Polygon` (anillo exterior) o `MultiGeometry` homogénea (→ `Multi*`). `<name>` → `ProductionPlace` salvo que `ExtendedData` (`Data` o `SimpleData`) lo dé; `ExtendedData` aporta además las otras tres propiedades. `innerBoundaryIs`, `LineString`, otras geometrías y mezclas son error. Un `Placemark` sin geometría o un `NetworkLink` se avisan: nada se descarta en silencio. Rechaza `DOCTYPE`. KMZ da un mensaje claro. |
| CA4 | CSV: separador `;`, `,` o tabulador; UTF-8, UTF-16 con BOM o Windows-1252; comillas. Cabeceras obligatorias `id`, `lat`, `lon` (alias `latitud`, `longitud`); opcionales `ProducerName`, `ProducerCountry`, `ProductionPlace`, `Area` (sin distinguir mayúsculas). Una fila = punto; varias filas consecutivas con el mismo `id` = vértices de un polígono en orden, que se cierra si hace falta (anotado). Mismo `id` en filas no consecutivas o propiedades distintas dentro de un `id` = error. Admite coma decimal en `lat`, `lon` y `Area`. Columnas no reconocidas se avisan. |

### Reglas (error = la parcela no se exporta; aviso = se exporta)

| # | Criterio | Origen |
|---|----------|--------|
| CA5 | Orden longitud, latitud; WGS 84. Error si \|lon\| > 180, \|lat\| > 90, no es un número finito o usa notación exponencial. No se reproyecta. | [G]; rechazar la notación exponencial: decisión propia |
| CA6 | Más de 6 decimales: se **truncan** (sin redondear) y se anota. Menos de 6: aviso (la definición legal pide al menos 6 y el sistema rellena con ceros). La altitud se descarta y se anota. | [V], [L], relleno con ceros en [F] 7.17; truncar frente a redondear: decisión propia, [G] usa «rounding» en otro apartado |
| CA7 | Geometrías admitidas: `Point`, `MultiPoint` (2 o más posiciones; con menos, error), `Polygon`, `MultiPolygon` (con uno solo, aviso). `LineString`, `MultiLineString`, `GeometryCollection` y geometría ausente: error. | [G] («two or more»); `MultiPolygon` de uno solo como aviso: decisión propia |
| CA8 | Anillo: 4 posiciones o más, primera = última (tras truncar). Anillo abierto: error, salvo que el usuario active «correcciones seguras» (se cierra y se anota). | [G]; autocierre: decisión propia |
| CA9 | Más de un anillo (huecos): error, con la indicación de partir la parcela. Nunca se borra un hueco. | [G] |
| CA10 | Cruces, contactos o solapes entre lados no contiguos, vértices repetidos no consecutivos, picos que vuelven sobre sí mismos y área nula: error. La orientación se decide con aritmética **exacta** (coordenadas en millonésimas de grado). Un polígono cóncavo simple es válido. El sentido de giro es indiferente. Un lado que abarque más de 180° de longitud (antimeridiano): error. Si no se puede completar la comprobación dentro del límite de cálculo, error (nunca «válido» sin comprobar). | [G]; antimeridiano y límite: decisión propia |
| CA11 | Vértices consecutivos iguales tras truncar: se eliminan, se anota y se revalida el anillo. | [G] (error 7); eliminar: decisión propia |
| CA12 | Propiedades de salida: solo `ProducerName`, `ProducerCountry`, `ProductionPlace`, `Area`. Otra grafía (`productionplace`): error con sugerencia, o renombrado anotado con «correcciones seguras». Otras propiedades: aviso («el sistema las ignora») y no se exportan. Las tres de texto deben ser texto. | [G] |
| CA13 | `ProducerCountry` presente: código ISO 3166-1 alpha-2 de una lista incrustada, en mayúsculas. Ausente: error si «exigir país del productor» está activo (por defecto), aviso si no. | [G], [V]; lista concreta: decisión propia |
| CA14 | `Area` en un `Point` (hectáreas): ausente = aviso «el sistema asumirá 4 ha»; texto en vez de número = error (se convierte con «correcciones seguras»); menor que 0,0001 = error; mayor que 4 sin la opción «ganado» = error «requiere polígono»; 4 exacto vale. En otras geometrías se conserva si es un número positivo, sin límite de 4 ha. Con «ganado» activo, un polígono produce aviso. | [V]; polígonos y ganado: decisión propia sobre [L] |
| CA15 | El GeoJSON de salida contiene solo parcelas sin errores. Geometrías idénticas repetidas dentro del lote: aviso. | decisión propia |

### Salida

| # | Criterio |
|---|----------|
| CA16 | Por fichero: parcelas leídas, exportables y excluidas (las tres cuadran), errores y avisos con fichero, parcela (posición e identificador si lo hay) y fila cuando exista, y un mensaje en español para devolver al proveedor, que se puede copiar o descargar. |
| CA17 | Descarga GeoJSON (`FeatureCollection` compacta) en partes de como máximo 25 000 000 bytes UTF-8 y 1 000 productores distintos (par nombre + país) cada una, sin partir ni perder parcelas y en el mismo orden. Una sola parcela que no quepa es error. Avisa de que cada parte puede requerir su propia declaración y de que hay un máximo de 10 000 productores por declaración. [G], [V] |
| CA18 | Registro de cambios (qué se ha modificado en cada parcela) e informe de incidencias descargables en CSV protegido contra inyección de fórmulas. La pantalla dice cuántas parcelas quedan fuera del GeoJSON antes de descargarlo. |
| CA19 | La salida, vuelta a cargar, no produce errores ni cambios (idempotencia). |

### Calidad

| # | Criterio |
|---|----------|
| CA20 | Ningún dato sale del equipo: CSP `default-src 'none'` con `connect-src 'none'`, comprobado en el recorrido de navegador; sin almacenamiento persistente. Funciona abriendo `index.html` desde disco. |
| CA21 | El contenido de los ficheros nunca se interpreta como HTML. Límites explícitos y documentados de tamaño por fichero y total, parcelas y vértices; coste acotado ante ficheros hostiles. |
| CA22 | Accesible: teclado, etiquetas, cabeceras de tabla, estado y errores anunciados, contraste AA, `lang="es"`, sin desbordamiento horizontal de página a 375 px. Listas largas paginadas o recortadas diciendo cuánto falta. Cambiar una opción recalcula; borrar elimina los datos de la página. |
| CA23 | 10 000 puntos, y por separado un polígono simple de 10 000 vértices, se revisan en menos de 2 s. |
| CA24 | Incluye un ejemplo con datos inventados cargable desde la interfaz. |

## Criterios añadidos tras la revisión independiente (29/11/2026)

| # | Criterio | Origen |
|---|----------|--------|
| CA25 | `MultiPolygon`: dos polígonos que se solapan, se contienen, son idénticos o comparten un tramo de lado son error; si solo se tocan en puntos, aviso. Sin cálculo suficiente, error. | Ninguna fuente consultada lo menciona; decisión propia (validez OGC) sobre «invalid geometry» de [V] |
| CA26 | `MultiPoint` con posiciones iguales tras truncar: error. | [G] (error 7); decisión propia |
| CA27 | CSV leído como Windows-1252: aviso siempre; con restos de UTF-8 mal leído, se rechaza. Con separador `,`, una celda de más es error aunque esté vacía. Se rechaza al superar el máximo de parcelas, antes de construirlas. | decisión propia |
| CA28 | Cabeceras o propiedades con diacríticos («Área») se tratan como otra grafía (CA12). `null` en las cuatro propiedades equivale a ausente y se anota. | decisión propia |
| CA29 | Los avisos repetidos de un fichero se agregan; el resumen no se presenta como correcto si hay contenido sin revisar; los números de vértice se refieren al fichero original; una descarga que falla se anuncia. | decisión propia |

Los 25 000 000 bytes de CA17 son el límite **por declaración** (suma de sus ficheros) y los
1 000 productores, por mercancía: las partes divididas por tamaño no caben juntas en una
misma declaración.

## Criterios de la v0.2 (definidos antes de programar, 29/11/2026)

| # | Criterio |
|---|----------|
| CA30 | El mensaje para el proveedor se puede generar en español (por defecto), inglés o francés. Todo el texto propio del mensaje —saludo, resumen, ubicación (parcela, fila, vértice) y cada incidencia, incluido el motivo de un fichero rechazado— sale en el idioma elegido; nombres de fichero, identificadores y valores tomados del fichero no se traducen. Las tres versiones contienen las mismas incidencias en el mismo orden. Copiar y descargar usan el idioma visible y el cuadro de texto declara su `lang`. Una prueba falla si queda un texto sin traducción. La interfaz y los CSV siguen en español. |
| CA31 | CSV con separador `,`: una fila cuyas `lat` y `lon` no tienen parte decimal produce un aviso específico (posible coma decimal sin comillas que ha desplazado columnas). |
| CA32 | Un `MultiPolygon` de 3 000 cuadrados disjuntos apilados en la misma franja de longitud se acepta en menos de 2 s; el límite de cálculo sigue rechazando lo que no se pueda comprobar. |

## Fuera de alcance

KMZ, Shapefile, reproyección desde UTM, solapes entre parcelas distintas, mapas,
comprobación de que las coordenadas caen en el país declarado, análisis de
deforestación, envío a TRACES o a su API, cuentas de usuario.

## Pendiente de verificar antes de vender

Una carga real en el entorno de aceptación de TRACES, que debe confirmar en particular
CA25, CA26, el tratamiento de `null` y el `MultiPolygon` de un solo polígono (hoy aviso);
el consolidado de 18/09/2026, que no se pudo leer; y las diferencias entre las versiones de la
documentación de validación de producción y aceptación.
