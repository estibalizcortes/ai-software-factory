# Paridad Local — especificación y criterios de aceptación

Registro retributivo e indicadores de brecha de género para empresas en España,
calculados **íntegramente en el navegador**. Referencia: Real Decreto-ley 39/2026
(BOE-A-2026-24121, en vigor desde el 19/11/2026).

## Criterios de aceptación (definidos antes de programar)

| # | Criterio |
|---|----------|
| CA1 | Importa CSV con separador `;`, `,` o tabulador; UTF-8, UTF-16 con BOM o Windows-1252; campos entrecomillados; números en formato español. |
| CA2 | Cualquier dato dudoso (columna desconocida, sexo ambiguo, número mal formado o ambiguo como «1,760», negativo, horas ≤ 0, id repetido, comillas mal puestas, salto de línea dentro de un campo) bloquea el cálculo e indica dónde. Nunca se descarta una columna o fila en silencio. Límite: 50 000 filas y 500 grupos. |
| CA3 | Registro: media y mediana por sexo, anual y por hora, por grupo (y por valor del puesto si existe) y por cada concepto retributivo. Brecha = (H − M) / H × 100; «no calculable» si falta un sexo. |
| CA4 | Siete indicadores del informe: brecha media; brecha media en complementos; brecha mediana; brecha mediana en complementos; proporción de mujeres y hombres con complementos; distribución por cuartiles; brecha por agrupación y concepto. |
| CA5 | Umbrales del art. 28.3 ET: ≥ 100 personas → 5 %; 50–99 → 25 %; < 50 → sin umbral. Se avisa a nivel de empresa (anual y por hora) y, como revisión recomendada, por agrupación. Admite escribir la justificación, que sale en el informe. |
| CA6 | Panel de obligaciones según plantilla (registro, justificación, periodicidad y primera fecha del informe). |
| CA7 | Respuesta a solicitudes de información (art. 10): retribución propia, medias por sexo de su agrupación, fecha límite de dos meses y aviso si el grupo es tan pequeño que permite identificar personas. |
| CA8 | Exporta el registro a CSV protegido contra inyección de fórmulas e imprime el informe (PDF desde el navegador). |
| CA9 | Ningún dato sale del equipo: sin peticiones de red (CSP `connect-src 'none'`, comprobado en E2E) y sin almacenamiento persistente. |
| CA10 | Accesible: teclado, etiquetas, cabeceras de tabla, errores anunciados, contraste AA, sin desbordamiento horizontal de página a 375 px, `lang="es"`. |
| CA11 | Funciona abriendo `index.html` desde disco, sin instalación ni servidor. |
| CA12 | El contenido del CSV nunca se interpreta como HTML. |
| CA13 | 10 000 filas se analizan en menos de 2 s. |

### Importación de Excel (v0.2)

| # | Criterio |
|---|----------|
| CA14 | Importa `.xlsx` (OOXML) además de CSV, detectando el tipo por el contenido, abriendo `index.html` desde disco y con la CSP intacta (descompresión con `DecompressionStream('deflate-raw')`, disponible en el navegador y en Node 22). |
| CA15 | Lee la primera hoja visible y muestra su nombre; si hay otras hojas, avisa visiblemente de cuáles no se han leído. Las filas y columnas ocultas se incluyen y se avisa. Nunca se descarta un dato en silencio. |
| CA16 | Las celdas numéricas se usan con su valor numérico, sin pasar por las reglas de texto en formato español (37.125 no es 37125; 1.76 y 1760 no son ambiguos). Las celdas de texto siguen las reglas del CSV. Los códigos numéricos de `id` y `grupo` se leen como texto fiel. |
| CA17 | Bloquean el cálculo, indicando fila de Excel y columna: errores de celda (`#N/A`, `#DIV/0!`…), valores lógicos, fechas, fórmulas sin valor calculado guardado y celdas combinadas que afecten a los datos. |
| CA18 | Admite cadenas compartidas y en línea, texto enriquecido (sin las guías fonéticas), referencias de celda omitidas, prefijos de espacio de nombres y entidades XML. |
| CA19 | Ante ficheros hostiles: límites de tamaño de fichero, bytes descomprimidos (medidos mientras se descomprime, sin fiarse de la cabecera), entradas ZIP, filas (50 000), columnas y cadenas; una referencia como `XFD1048576` no reserva memoria; se rechaza `DOCTYPE`; `.xls` antiguo, libro cifrado, ZIP64 o ZIP corrupto dan un mensaje claro. El contenido nunca se interpreta como HTML. |
| CA20 | 10 000 filas de `.xlsx` se analizan en menos de 2 s. |
| CA21 | La importación es accesible y no desborda a 375 px; los errores, avisos y resultados anteriores se retiran igual que con CSV. |

### Derecho de información y obligaciones (v0.3, definidos antes de programar)

Fuente leída el 29/11/2026 (lectura automatizada, sin cotejo humano):
[copia del BOE-A-2026-24121 en el Congreso](https://www.congreso.es/constitucion/ficheros/leyes_espa/rdl_039_2026.pdf),
arts. 10 y 11. Que el desglose por complementos alcance también a las medias es una
**interpretación** pendiente de confirmar por un laboralista (B2).

| # | Criterio |
|---|----------|
| CA22 | La respuesta del art. 10 da, para la agrupación de quien la pide y por sexo, la media anual y por hora de la retribución total, del salario base y de **cada** concepto retributivo del fichero, por separado. Cada concepto se promedia entre quienes lo perciben (como en el registro) y se dice cuántas personas de cada sexo lo perciben; sin perceptores de un sexo, «—», nunca 0. |
| CA23 | El aviso interno de confidencialidad nombra cada concepto (y sexo) con una o dos personas perceptoras, o en el que queden una o dos al quitar a quien solicita (si es de ese sexo y percibe el concepto), porque conoce su propio importe. La comparación total sigue la misma regla. No se imprime con la respuesta. |
| CA24 | El panel de obligaciones recuerda, solo en lo que el texto leído respalde: informar cada año a la plantilla de su derecho de información (art. 10.3), el periodo que cubre el informe (art. 11.3) y a quién se facilita el indicador g) (art. 11.4). |

Contraste al implementar (29/11/2026, lectura automatizada por tramos, sin cotejo humano):

- Los arts. 10 y 11 no son artículos propios del RDL 39/2026: son los del **RD 902/2020** en la redacción que les da el artículo segundo del RDL (apartado «Nueve», nueva sección 4.ª).
- El texto de 10.1, 10.3, 11.3 y 11.4 respalda los tres recordatorios de CA24 y no contradice CA22: no se ha recortado nada. 10.3 añade que se informe también del procedimiento para ejercer el derecho, y el panel lo dice.
- 10.1 no fija cómo promediar cada complemento (CA22 usa quienes lo perciben). Las filas de suma de complementos y de extrasalariales, iguales a las del registro, son un añadido propio.
- La disposición transitoria segunda fija la fecha del primer informe; en el apartado 1 leído no se indica qué periodo cubre. El panel muestra la regla general de 11.3: **confirmar** que vale también para el primero; con 150-249 personas lo dice en pantalla.
- La carta resume el art. 10.2: la aclaración puede pedirse personalmente o a través de representantes, y los quince días cuentan desde la recepción de esa solicitud.

## Formato de entrada

CSV o libro `.xlsx`. En ambos, la primera fila con contenido es la cabecera.

| Columna | Obligatoria | Contenido |
|---------|-------------|-----------|
| `id` | sí | Código seudónimo único. No usar nombres ni DNI. |
| `sexo` | sí | `mujer`/`hombre` (o F/M, M/H, M/V si el fichero lo deja inequívoco). |
| `grupo` | sí | Grupo, categoría, nivel o puesto. |
| `valor` | no | Agrupación de trabajos de igual valor. |
| `horas` | sí | Horas de trabajo del periodo de referencia (> 0). |
| `salario_base` | sí | Importe realmente percibido. |
| `pagas_extra` | no | Pagas extraordinarias. |
| `complemento:Nombre` | no | Un complemento salarial por columna. |
| `extrasalarial:Nombre` | no | Una percepción extrasalarial por columna. |

## Decisiones de interpretación (revisar con asesoría laboral)

1. La brecha se expresa sobre la retribución media de los hombres (art. 2 bis.4 del texto).
2. El umbral se evalúa sobre **media o mediana** de la retribución total (art. 6.b RD 902/2020; el art. 28.3 ET habla de promedios), anual y por hora, como (mayor − menor) / menor. Es la lectura prudente de «superior en un … por ciento»: marca todo lo que marcaría el cálculo sobre la mayor, y algo más.
3. Cada concepto se promedia entre **quienes lo perciben** (importe > 0); la proporción de perceptores se muestra aparte.
4. «Complementos» = columnas `complemento:`. Pagas extra y extrasalariales cuentan en el total, no en complementos.
5. Los cuartiles se forman con la retribución total por hora en cuatro tramos de igual tamaño; los empates en la frontera se reparten en proporción a su composición por sexo, así el resultado no depende del orden del fichero.
6. No se normaliza ni anualiza: la cifra anual es la realmente percibida; la comparación a jornada distinta es la cifra por hora.

## Lectura de `.xlsx`

Límites:

| Qué | Máximo |
|-----|--------|
| Tamaño del fichero | 20 MB |
| Partes que se descomprimen (suma) | 100 MB |
| Archivos dentro del ZIP | 2 000 |
| Filas de datos | 50 000 |
| Columnas | 200 (hasta la GR) |
| Cadenas compartidas | 500 000 |
| Caracteres por celda | 1 000 |
| Elementos XML retenidos a la vez, por parte | 500 000 |
| Atributos XML retenidos a la vez, por parte | 2 000 000 |

Decisiones:

- Una fecha u hora bloquea en cualquier columna: en `id` o `grupo` se leería como un número de serie.
- Si el libro pide recalcular al abrirse (`fullCalcOnLoad`), los valores de sus fórmulas no se aceptan: algunos programas guardan un 0 de relleno.
- Los demás valores de fórmulas se usan tal como están guardados; no se recalcula nada.
- Los códigos enteros se leen cifra a cifra. De los formatos de número solo se aplica el de ceros a la izquierda (`00000`); un código decimal se lee con punto (`1.1`), sin su formato.
- Una celda combinada bloquea si toca las filas entre la cabecera y el último dato, dentro de las columnas de la cabecera.
- Los mensajes muestran como máximo 50 errores; al llegar a 1 000 se deja de revisar y se dice que hay más.
- Un formato propio sin definir en el libro bloquea la celda: podría ser una fecha.
- No se admiten `.xls`, `.xlsb`, `.ods`, libros con contraseña ni ZIP64.

## Fuera de alcance (de momento)

Auditoría retributiva y valoración de puestos, brecha ajustada,
envío a la Comisión, cuentas de usuario, otros países.
