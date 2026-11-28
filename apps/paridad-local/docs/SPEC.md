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

## Formato de entrada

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

## Fuera de alcance (de momento)

Importación XLSX, auditoría retributiva y valoración de puestos, brecha ajustada,
envío a la Comisión, cuentas de usuario, otros países.
