# Umbral Claro — especificación y criterios de aceptación

Control **en el navegador** del umbral anual de 50 toneladas del Mecanismo de Ajuste en Frontera
por Carbono (CBAM) a partir de un CSV de importaciones. Usuarios: importadores y gestorías o
representantes aduaneros.

**Solo dice cuánta masa computable suman las filas aportadas.** Nunca afirma «exento» ni
«cumple», no consulta TARIC ni autorizaciones y no calcula emisiones, certificados ni sanciones.

## Fuentes

Consultadas el 29/11/2026 mediante lectura automatizada por fragmentos. **No es un cotejo
humano ni jurídico.** No se ha leído el consolidado oficial de EUR-Lex (se usó una copia de
terceros) ni cambios de la Nomenclatura Combinada posteriores al 20/10/2025.

- [Reglamento (UE) 2023/956](https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX%3A32023R0956): arts. 2 y 3, anexos I y III.
- [Reglamento (UE) 2025/2083](https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=OJ%3AL_202502083): art. 2 bis, anexo VII y considerando 33.
- [Copia de terceros del consolidado de 20/10/2025](https://cdn.climatepolicyradar.org/navigator/EUR/2023/regulation-eu-2023-956-establishing-a-carbon-border-adjustment-mechanism-amended-by-regulation-eu-2025-2083-cbam_4cc762319b9a9fd0e05ea0a09973768c.pdf).

Reglas leídas:

- Art. 2 bis.1: exención si la masa neta importada en un año natural no supera cumulativamente
  el umbral del anexo VII.1 (**50 toneladas**). Exactamente 50 000 kg no lo supera.
- Art. 2 bis.4: no se aplica a electricidad ni hidrógeno.
- Art. 2.1: mercancías del anexo I originarias de un tercer país. Anexo III.1: no se aplica a las
  originarias de Islandia, Liechtenstein, Noruega, Suiza, Büsingen, Heligoland, Livigno, Ceuta ni
  Melilla.

### Anexo I (códigos que computan; se compara por prefijo)

| Sector | Computa | No computa |
|---|---|---|
| Cemento | `25231000`, `25232100`, `25232900`, `25233000`, `25239000`; `25070080` es **dudoso** (excluye las arcillas caolínicas sin calcinar, que el código no distingue) | |
| Hierro y acero | capítulo `72`, `26011200`, `7301`–`7308`, `730900`, `7310`, `731100`, `7318`, `7326` | `72022`, `720230`, `720250`, `720270`, `720280`, `720291`, `720292`, `720293`, `720299`, `7204` |
| Fertilizantes | `28080000`, `2814`, `28342100`, `3102`, `3105` | `310560` |
| Aluminio | `7601`, `7603`–`7608`, `76090000`, `7610`, `76110000`, `7612`, `76130000`, `7614`, `7616` | |
| Aparte | electricidad `27160000` e hidrógeno `28041000`: no cuentan para el umbral y no les alcanza la exención | |

`7204` (chatarra) figura en la lista «Except:» del anexo original.

## Formato de entrada (propio: no existe uno oficial)

CSV con cabecera; separador `;`, `,` o tabulador; comillas dobles; UTF-8 (con o sin BOM),
UTF-16 con BOM o, si no es UTF-8 válido, Windows-1252 con aviso visible.

| Columna | Obligatoria | Contenido |
|---|---|---|
| `importador` | sí | EORI o código propio; agrupa tal cual (sin distinguir mayúsculas) |
| `fecha_despacho` | sí | `AAAA-MM-DD` o `DD/MM/AAAA`; fecha real y no posterior a hoy |
| `codigo_nc` | sí | 8 o 10 cifras; admite espacios y puntos |
| `pais_origen` | sí | dos letras (ISO 3166-1) |
| `masa_neta_kg` | sí | ≥ 0, máximo 3 decimales, sin separador de miles. El separador decimal lo elige el usuario (coma por defecto); el otro rechaza la fila |
| `referencia` | no | documento y partida |

## Criterios de aceptación (definidos antes de programar)

| # | Criterio |
|---|----------|
| CA1 | Carga por selector o arrastrando. Cabeceras sin distinguir mayúsculas ni acentos; columnas desconocidas se avisan; cabecera repetida, columna obligatoria ausente o comillas sin cerrar rechazan el fichero con motivo. Límites: 20 MB y 100 000 filas. |
| CA2 | Cada fila inválida se rechaza con línea y motivo; nada se descarta en silencio: válidas + rechazadas = filas de datos. Las filas de varias líneas por comillas se avisan y cuentan como duda. |
| CA3 | Cada fila válida tiene un estado: `COMPUTA`, `DUDOSA`, `FUERA_ANEXO_I`, `ORIGEN_ANEXO_III`, `ELECTRICIDAD_HIDROGENO` o `ANTERIOR_A_2026`, con motivo y sector. |
| CA4 | Son `DUDOSA` (solo si el código está en el anexo I): `25070080`; origen en un Estado miembro de la UE, `EU` o `XI` (no consta como tercer país); `XC`, `XL` y `EA` (posibles Ceuta y Melilla, códigos sin verificar). `IS`, `LI`, `NO` y `CH` son `ORIGEN_ANEXO_III`. |
| CA5 | La masa se suma por importador y año natural, entre todos los sectores, en gramos enteros (sin errores de coma flotante). 50 000,000 kg no supera; 50 000,001 kg sí. |
| CA6 | Resultado por importador y año: `SUPERA` si la masa segura es > 50 000 kg; `NO SUPERA con estas filas` solo si segura + dudosa ≤ 50 000 kg y no hay filas rechazadas ni de varias líneas; `INDETERMINADO` en el resto. Ningún texto dice «exento» ni «cumple». |
| CA7 | Si supera, muestra la primera fecha y línea en que el acumulado seguro (ordenado por fecha y línea) pasa de 50 000 kg. Aviso desde el 80 %, rotulado como criterio propio, no legal. |
| CA8 | Un par `importador` + `referencia` repetido se avisa; las filas no se eliminan. |
| CA9 | Resumen con subtotales por sector, tabla de filas paginada, exportación del detalle y del resumen a CSV (`;`, UTF-8 con BOM, coma decimal, protegido contra inyección de fórmulas también tras separadores internos), plantilla descargable, ejemplo ficticio, impresión y borrado. Al cargar otro fichero o fallar no quedan resultados anteriores; cambiar el separador decimal recalcula. |
| CA10 | Sin red ni almacenamiento (CSP `connect-src 'none'`, comprobado en E2E), el contenido del fichero nunca se interpreta como HTML, funciona desde `file://`. |
| CA11 | Accesible: teclado, etiquetas, cabeceras de tabla, errores anunciados, contraste AA, sin desbordamiento horizontal de página a 375 px, `lang="es"`. |
| CA12 | 100 000 filas se analizan en menos de 3 s. |
| CA13 | La interfaz muestra los límites: solo las filas aportadas, se presupone que cada fila es un despacho a libre práctica por cuenta del importador indicado, el representante aduanero indirecto no se evalúa, y la fecha de las reglas aplicadas. |
