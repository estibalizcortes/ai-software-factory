# Plazo Claro — especificación y criterios de aceptación

Recálculo **en el navegador**, a partir de exportaciones CSV de llamadas y de casos, de los
tiempos de espera y plazos de respuesta de la Ley 10/2025, de servicios de atención a la
clientela. Sirve para que una empresa o su consultora vea sus cifras y la fila que causa cada
hallazgo.

**No certifica el cumplimiento de la ley**, no es la auditoría del artículo 22 y no envía nada.

## Fuentes

Consultadas el 29/11/2026 mediante lectura automatizada por fragmentos, repetida por un
revisor independiente. **No es un cotejo humano ni jurídico** del texto íntegro.

- [BOE original](https://boe.es/boe/dias/2025/12/27/pdfs/BOE-A-2025-26698.pdf)
- [BOE consolidado](https://boe.es/buscar/pdf/2025/BOE-A-2025-26698-consolidado.pdf)

| Artículo | Contenido leído |
|---|---|
| DT única.1 y DF 8.ª | Adaptación en doce meses desde la entrada en vigor, el día siguiente a la publicación (27/12/2025): hasta el 28/12/2026 |
| 2.1 | Servicios básicos de interés general; la letra e) incluye los servicios financieros |
| 2.2 | Además, empresas cuyos bienes o servicios se destinen principalmente a consumidores que, de forma individual o en grupo, en el ejercicio económico anterior tuvieran 250 trabajadores o más, más de 50 M€ de volumen o más de 43 M€ de balance. La DT única.2 aplaza la aplicación a ciertas entidades sin ánimo de lucro |
| 2.4 y 2.6 | La ley es supletoria de la normativa general de consumo y de la sectorial; solo se declara preferente la sectorial. En comunicaciones electrónicas rige la normativa sectorial y esta ley se aplica como supletoria |
| 2.5 | En el sector financiero la ley es supletoria y excluye los arts. 13.8, 18, 19, 21, 22 y 23 (no el 17) |
| 2.7 | Alcanza a la Administración General del Estado, sus organismos y empresas dependientes |
| 8.2 | «el 95 % de las solicitudes de atención personalizadas sean atendidas, de media, en un plazo inferior a tres minutos desde que la clientela efectúe la solicitud» |
| 8.4 | «Las empresas no podrán cortar una comunicación con el cliente por razón de tiempo de espera elevado» |
| 10.3 | «el 95 % de las llamadas recibidas sean atendidas, de media, en un plazo inferior a tres minutos»; no es atención efectiva la que no permita exponer el motivo y solicitar un operador |
| 11.1 | Clave identificativa; sobre las consultas: «...únicamente será preceptiva en el supuesto de que las mismas requieran de acciones posteriores o se encuentren en el supuesto primero del artículo 12, no puedan ser contestadas durante el transcurso de la propia comunicación»; en tracto sucesivo cabe como alternativa identificar por usuario. No se leyó nada sobre claves repetidas |
| 13.3 | Consulta, queja, reclamación o incidencia incompleta: el plazo de resolución empieza con la subsanación y, sin subsanación, «se considerará resuelta» (esa frase, según lo leído, no nombra la queja) |
| DF 2.ª y 3.ª | Plazos propios en servicios financieros (Ley 44/2002, art. 29.5.b: un mes; servicios de pago, art. 69 del RDL 19/2018) y en consumo (art. 21.3 del TRLGDCU: quince días desde la presentación para «dar respuesta a las reclamaciones») |
| 17.1 | Resolución en quince días hábiles como máximo, salvo plazo sectorial distinto |
| 17.2 | Incidencias de continuidad en contratos de tracto sucesivo de servicios básicos: respuesta en dos horas |
| 17.3 | Facturación o cobros indebidos: respuesta en cinco días |

## Interpretaciones (decisiones propias: la norma no las fija o no se han verificado)

La frase «95 % … de media … inferior a tres minutos» admite varias lecturas. Se calculan tres
y se muestran juntas, sobre N solicitudes y con espera en segundos enteros:

- **L1**: al menos el 95 % de las N se atienden en menos de 180 s (`100·k ≥ 95·N`).
- **L2**: existen `ceil(95·N/100)` atendidas y la media de las esperas más cortas, en ese número, es menor que 180 s.
- **L3**: se atiende al menos el 95 % y la media de todas las atendidas es menor que 180 s.

Otras decisiones:

- Indicador **I1** (art. 10.3): N = llamadas; espera = `atencion_efectiva − inicio`. Que esa marca cumpla la definición de atención efectiva es responsabilidad de quien exporta.
- Indicador **I2** (art. 8.2): N = filas con `solicitud_agente`; espera = `agente_conectado − solicitud_agente`.
- Las no atendidas cuentan en N. Opción (desactivada por defecto) para excluir los abandonos: sin atender, `cortada_por=cliente`, con `fin` y menos de 180 s de espera (desde `inicio` en I1 y desde `solicitud_agente` en I2); se muestra cuántos se excluyen.
- Una atención o conexión posterior a la fecha de corte, o una llamada que empieza después, no se tiene en cuenta como ocurrida (la llamada posterior al corte queda fuera de N y se cuenta aparte).
- El mes y el año son los de `inicio`. Todas las marcas son hora local de una misma zona; no se corrige el cambio de hora.
- Días hábiles: lunes a viernes salvo los festivos que indique el usuario, contados desde el día siguiente a la presentación; el plazo vence al final del último día.
- «Cinco días» (17.3): naturales por defecto; opción de contarlos como hábiles.
- Fecha de corte: un día; incluye hasta su último segundo.
- Una atención o conexión posterior a `fin` no cuenta como ocurrida y la llamada sale en «revisar»; «conexión sin solicitud» solo rechaza la fila si existe la columna `solicitud_agente`.
- Art. 8.4: se marca «revisar» (no «incumplimiento») si `cortada_por=empresa`, no hubo agente y la espera hasta `fin` llegó a 180 s. La espera se mide desde `solicitud_agente` o, si no hay, desde `inicio`.
- Todo periodo anterior al 28/12/2026 se rotula «diagnóstico previo».

## Entradas

- Llamadas: `id`, `inicio` (obligatorias); `atencion_efectiva`, `solicitud_agente`, `agente_conectado`, `fin`, `cortada_por` (`cliente` o `empresa`). Celda vacía = no ocurrió.
- Casos: `clave`, `presentado`, `tipo` (`general`, `facturacion`, `continuidad`) (columnas obligatorias; la celda `clave` puede estar vacía, ver CA13); `respondido`, `resuelto`.
- Opciones: sector (`servicio básico no financiero`, `servicio financiero`, `otra empresa obligada`), festivos, fecha de corte (por defecto hoy), exclusión de abandonos, cinco días hábiles.

## Criterios de aceptación (definidos antes de programar)

| # | Criterio |
|---|----------|
| CA1 | Carga un CSV de llamadas, uno de casos o ambos (selector o arrastrar). Separador `;`, `,` o tabulador; UTF-8 con o sin BOM, UTF-16 con BOM o Windows-1252; comillas. Cabeceras sin distinguir mayúsculas ni acentos; columnas desconocidas se avisan; cabecera repetida o sin las obligatorias, el fichero se rechaza con motivo. El tipo se detecta por la cabecera. |
| CA2 | Fechas `AAAA-MM-DD HH:MM:SS` (también con `T`) o `DD/MM/AAAA HH:MM:SS`. En llamadas los segundos son obligatorios; en casos, opcionales. Fechas u horas imposibles (31/02, 24:00) se rechazan. |
| CA3 | Fila rechazada, con línea y motivo: fecha inválida, `inicio` o `presentado` vacíos, `id` vacío o repetido, marca anterior a su origen (atención o fin antes del inicio, conexión antes de la solicitud, solicitud antes del inicio, respondido o resuelto antes de presentado), conexión sin solicitud, `cortada_por` o `tipo` desconocidos, número de celdas distinto del de la cabecera. Siempre válidas + rechazadas = filas de datos. Un resultado con filas rechazadas lo advierte a su lado. |
| CA4 | 95 llamadas a 179 s y 5 a 600 s: L1 y L2 cumplen, L3 no (media 200,05 s); veredicto «depende de la interpretación». |
| CA5 | 94 llamadas a 10 s y 6 a 200 s: L1 no; L2 (media 12 s) y L3 (media 21,4 s) sí. |
| CA6 | Una espera de 180 s exactos no es inferior a tres minutos; 179 s sí. Las comparaciones usan aritmética entera (sin redondear antes de comparar) y la cifra mostrada nunca contradice el resultado por redondeo. |
| CA7 | L2 usa 19 solicitudes con N=20, 20 con N=21 y 95 con N=100; si no hay tantas atendidas, no cumple. |
| CA8 | Las no atendidas cuentan en N. Al activar la exclusión de abandonos cambia N y se informa el número excluido. |
| CA9 | Atención efectiva a los 5 s y agente 300 s después de pedirlo: I1 cumple e I2 no. |
| CA10 | Sin la columna `atencion_efectiva` (I1), sin `solicitud_agente` o `agente_conectado` (I2), o con N=0, el indicador es «no evaluable», nunca «cumple». Una solicitud sin conexión cuenta como no atendida. |
| CA11 | Cada indicador se muestra por mes, por año y en total, con N, atendidas, excluidas, las tres lecturas con su cifra y un veredicto: «cumple en las tres», «no cumple en ninguna», «depende de la interpretación» o «no evaluable». |
| CA12 | Art. 8.4: empresa corta, sin agente y 180 s o más: hallazgo «revisar»; si corta la clientela, hubo agente o no hay `fin`, no. |
| CA13 | Art. 11.1: `clave` vacía es «revisar», citando las excepciones; `clave` repetida es «revisar» rotulado como comprobación propia, no de la ley. El caso se sigue evaluando. |
| CA14 | 17.1: presentado el 04/12/2026 con festivos 08/12 y 25/12, resuelto el 29/12 está en plazo y el 30/12 fuera. Se aplica a todos los tipos. Un festivo mal escrito se señala, no se ignora en silencio. |
| CA15 | 17.2: tipo continuidad en servicios básicos, incluidos los financieros (art. 2.1.e; con la reserva de supletoriedad); respuesta a las 2:00:00 en plazo, a las 2:00:01 fuera. En «otra empresa obligada» se indica que no se evalúa. Junto al resultado se advierte que solo alcanza a contratos de tracto sucesivo y que la respuesta debe informar de las causas conocidas y del plazo estimado de restablecimiento, que la app no comprueba. |
| CA16 | 17.3: facturación presentada el 01/12: respuesta el 06/12 en plazo, el 07/12 fuera (naturales). Con la opción de hábiles se aplica el calendario de CA14. |
| CA17 | Sin respuesta o resolución exigida: «vencido» solo si el final de la fecha de corte es posterior al plazo; si no, «pendiente». Un hecho posterior a la fecha de corte se trata como no ocurrido; un caso presentado después queda fuera y se cuenta aparte. |
| CA18 | Sector financiero: aviso visible del art. 2.5 (ley supletoria; normativa sectorial preferente). Cualquier sector: aviso de que puede haber plazos sectoriales distintos. |
| CA19 | Informe en pantalla e imprimible (con método, interpretaciones, opciones usadas, ficheros y filas rechazadas) y descarga CSV de indicadores y de hallazgos, protegida contra inyección de fórmulas. En ningún sitio se afirma que la empresa «cumple la ley». |
| CA20 | Ningún dato sale del equipo: CSP `default-src 'none'` y `connect-src 'none'`, comprobada en el recorrido; sin almacenamiento persistente; funciona abriendo `index.html` desde disco. El contenido de los ficheros nunca se interpreta como HTML. Límites documentados: 30 MB por fichero y 200 000 filas; 100 000 llamadas se revisan en menos de 2 s. |
| CA21 | Accesible: teclado, etiquetas, cabeceras de tabla, estado y errores anunciados, contraste AA, `lang="es"`, sin desbordamiento horizontal de página a 375 px. Listas largas recortadas diciendo cuánto falta. Cambiar una opción recalcula; borrar elimina los datos. |
| CA22 | Ejemplo con datos inventados cargable desde la interfaz. |

## Criterios añadidos tras la revisión independiente (29/11/2026)

| # | Criterio |
|---|----------|
| CA23 | Avisos visibles en pantalla, informe impreso y CSV: la ley es supletoria de la normativa general de consumo y sectorial, y solo se declara preferente la sectorial (2.4); en comunicaciones electrónicas rige la sectorial y esta ley es supletoria (2.6), en cualquier sector; en financiero, además, 2.5 y los plazos de la DF 2.ª. En los plazos: el art. 21.3 del TRLGDCU (DF 3.ª), la subsanación del art. 13.3 (la app cuenta siempre desde `presentado`) y que «naturales» y el inicio del cómputo en 17.2 y 17.3 son interpretación propia. Sin certificar cumplimiento, también en los CSV, que incluyen el sector. |
| CA24 | Con alguna fila de llamadas rechazada, ningún resultado con alguna lectura favorable se da como veredicto: es «no concluyente (hay filas rechazadas)», en pantalla, impresión y CSV, sin color de cumplimiento. Esto sustituye lo que CA4-CA11 dirían para ese fichero. Cualquier fila del fichero de llamadas que ocupe varias líneas (campo entrecomillado, también en la cabecera) es la misma reserva, con su motivo: «no concluyente (hay filas de varias líneas)». El CSV de indicadores incluye las notas de los ficheros. |
| CA25 | Con la exclusión de abandonos activa y alguno excluido, se muestra también el veredicto sin excluir y no se usa color de cumplimiento. Una llamada con `agente_conectado` nunca se excluye como abandono. |
| CA26 | El informe impreso lista todos los festivos aplicados. El campo de fecha de corte muestra siempre la fecha usada. El aviso de sector y los errores de recálculo se anuncian. |
| CA27 | Si el fichero de casos tiene filas que ocupan varias líneas, el aviso de que unas comillas mal puestas pueden haber absorbido casos se repite junto a los resultados de «Plazos» y en «Hallazgos», no solo en las notas del fichero. |

## Fuera de alcance

Conexión con centralitas o CRM, canales escritos y presenciales, horarios de atención,
idiomas, el resto de parámetros del capítulo II, contraste del margen de error del art. 22,
normativa sectorial, calendarios de festivos precargados, cuentas de usuario.

## Pendiente de verificar antes de vender

Cotejo literal con el BOE por una persona, revisión jurídica de las interpretaciones,
exportaciones reales de centralitas y demanda y precio (no demostrados).
