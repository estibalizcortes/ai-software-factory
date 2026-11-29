# Parcela Clara

Revisa **en tu navegador** los ficheros de geolocalización de parcelas que envían los proveedores
(GeoJSON, KML y CSV), antes de preparar una declaración de diligencia debida del Reglamento (UE)
2023/1115 (EUDR). Da un informe y un mensaje por fichero (en español, inglés o francés) y genera
GeoJSON de salida. Los ficheros no salen del equipo.

> **Solo comprueba formato y geometría.** No dice que nada cumpla el EUDR, no analiza deforestación
> ni legalidad y no envía nada a TRACES. Un resultado sin errores solo significa que no se han
> detectado en lo que se comprueba y **no garantiza que el sistema de información acepte el fichero**:
> todavía no se ha probado una carga real en TRACES. No es asesoramiento jurídico.

## Instalación
No hay instalación: copia la carpeta y abre `index.html` con un navegador actualizado. No necesita
servidor ni conexión.

Recorrido automático en Chromium, Firefox y WebKit (CI). Safari real: sin probar.

## Uso
1. Pulsa **Probar con ejemplo ficticio** o carga uno o varios ficheros (selector o arrastrar). Cada
   carga sustituye a la anterior: para revisar un lote, elige todos a la vez.
2. Ajusta las opciones; al cambiarlas se recalcula.
   - **Exigir país del productor** (activada): sin `ProducerCountry` la parcela es error; si la
     desactivas, aviso.
   - **Correcciones seguras**: cierra anillos abiertos, renombra propiedades mal escritas y convierte
     `Area` de texto a número (con punto decimal). Todo queda en el registro de cambios.
   - **Ganado**: admite puntos de más de 4 ha y avisa de los polígonos.
3. Mira cuántas parcelas quedan fuera. En cada informe elige el **idioma del mensaje** (español,
   inglés o francés) y cópialo o descárgalo: sale lo que se ve en el cuadro. Los nombres de fichero,
   identificadores y valores tomados del fichero no se traducen. La interfaz y los CSV siguen en español.
4. Descarga el GeoJSON (solo parcelas sin errores), las incidencias y el registro de cambios.
5. Pulsa **Borrar datos** o cierra la pestaña.

La salida se reparte en partes de como máximo 25 000 000 bytes y 1 000 productores (par nombre y
país). Cada parte puede requerir su propia declaración. Cada declaración admite como máximo
25 000 000 bytes sumando todos sus ficheros, 1 000 productores por mercancía y 10 000 productores en
total: las partes divididas por tamaño no caben juntas en una misma declaración.

El resumen sale en verde solo si no hay parcelas excluidas, ficheros sin revisar ni contenido sin
revisar (por ejemplo, un `NetworkLink` o un `Placemark` sin geometría reconocida).

## Formatos de entrada
El tipo se detecta por el contenido, no por la extensión. Reglas completas: [especificación](docs/SPEC.md).

- **GeoJSON** en UTF-8: `FeatureCollection`, `Feature` o geometría suelta. Coordenadas WGS 84 en orden
  longitud, latitud.
- **KML**: `Placemark` con `Point`, `Polygon` sin huecos o `MultiGeometry` de un solo tipo. `<name>`
  pasa a `ProductionPlace`; las demás propiedades, en `ExtendedData`. KMZ no se admite: descomprímelo.
- **CSV** (`;`, `,` o tabulador; UTF-8, UTF-16 con BOM o Windows-1252): cabecera con `id`, `lat`
  (o `latitud`) y `lon` (o `longitud`); opcionales `ProducerName`, `ProducerCountry`,
  `ProductionPlace` y `Area`. Una fila es un punto; varias filas seguidas con el mismo `id` son los
  vértices de un polígono. Con separador `,`, los decimales con coma van entre comillas y ninguna fila
  puede tener más celdas que la cabecera. Con ese separador, si `lat` y `lon` de una fila no tienen
  parte decimal, se avisa: puede ser una coma decimal sin comillas que ha desplazado columnas. Un CSV que no sea UTF-8 se lee como Windows-1252 con aviso, y
  se rechaza si además contiene restos de UTF-8.

En un `MultiPolygon`, los polígonos que se solapan, se contienen o comparten un tramo de lado son error;
si solo se tocan en puntos, aviso. Un `MultiPoint` con posiciones iguales tras truncar es error. En
GeoJSON, `null` en las cuatro propiedades equivale a ausente (queda en el registro de cambios). Una
grafía distinta, también con tildes (`Área`), se trata según «correcciones seguras».

```csv
id;lat;lon;ProducerName;ProducerCountry;ProductionPlace;Area
P-001;6,200001;-1,600001;Finca Imaginaria;GH;Campo A;
P-001;6,200002;-1,598001;Finca Imaginaria;GH;Campo A;
P-001;6,202003;-1,598002;Finca Imaginaria;GH;Campo A;
P-002;6,210001;-1,590001;Finca Imaginaria;GH;Campo B;1,75
```

## Límites
| Qué | Máximo |
|---|---|
| Ficheros por lote | 100 |
| Tamaño por fichero / por lote | 30 000 000 / 100 000 000 bytes |
| Parcelas / vértices por lote | 100 000 / 1 000 000 |
| CSV | 1 000 000 filas de datos, 200 columnas |
| JSON | 64 niveles, 6 000 000 valores |
| KML | 64 niveles, 500 000 elementos, 100 atributos por elemento, sin `DOCTYPE` |
| Comprobación de cruces y solapes | 60 000 000 pares de lados por fichero |

Un fichero que supera un límite se rechaza entero, con el motivo; nunca se revisa a medias. Si se agota
el cálculo de cruces o solapes, las parcelas sin comprobar son **error**. Puede ocurrir con polígonos
válidos muy densos (por ejemplo, miles de lados paralelos en diagonal, dos polígonos de miles de
vértices encajados en un mismo `MultiPolygon`, o miles de polígonos de un `MultiPolygon` cuyos
rectángulos envolventes se solapan en longitud y en latitud).

## Limitaciones
- No comprueba solapes entre parcelas distintas.
- No comprueba que las coordenadas caigan en el país declarado ni dibuja mapas: unas coordenadas con
  longitud y latitud intercambiadas pero dentro de rango no se detectan.
- Los cruces se calculan sobre la longitud y latitud como coordenadas planas.
- «Geometría idéntica» significa las mismas coordenadas en el mismo orden.
- La revisión no se interrumpe: con lotes grandes o ficheros muy complejos la página puede tardar en
  responder, y usar mucha memoria.
- En KML no se informa de la fila. La `description` y los estilos no se exportan.
- En un CSV sin UTF-8 ni BOM se supone Windows-1252: revisa los acentos.
- Al abrir un informe CSV en una hoja de cálculo, un texto que parezca una fórmula lleva un apóstrofo
  delante y un identificador numérico puede mostrarse sin ceros iniciales.
- El mensaje para el proveedor recoge hasta 200 líneas; el CSV de incidencias las lleva todas.
- Las traducciones al inglés y al francés son propias y **no las ha revisado un hablante nativo**.
- En un CSV separado por `,`, una coma decimal sin comillas puede quedar sin detectar si el número de
  celdas coincide y `lat` o `lon` conservan parte decimal.
- Pendiente antes de venderlo: lo indicado al final de la [especificación](docs/SPEC.md#pendiente-de-verificar-antes-de-vender).

## Pruebas
Requiere Node 22 o posterior.

```bash
npm test                                   # unitarias, sin dependencias
npm install --no-save playwright@1.63.0 && npx playwright install chromium
npm run e2e                                # recorrido en navegador
E2E_OUTPUT=/ruta/capturas npm run e2e      # además, capturas
```

Todos los datos de ejemplo y de prueba son inventados. La aplicación no tiene dependencias de terceros;
Playwright (Apache-2.0) se usa solo para probar.

## Licencia
Todos los derechos reservados. Ver [LICENSE](../../LICENSE).
