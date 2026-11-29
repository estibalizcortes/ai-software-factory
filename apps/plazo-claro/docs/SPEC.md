# Plazo Claro — especificación y criterios de aceptación

Recálculo **en el navegador**, a partir de exportaciones CSV de llamadas y de casos, de los
tiempos de espera y plazos de respuesta de la Ley 10/2025, de servicios de atención a la
clientela. Sirve para que una empresa o su consultora vea sus cifras y la fila que causa cada
hallazgo.

**No certifica el cumplimiento de la ley**, no es la auditoría del artículo 22 y no envía nada.

## Fuentes

Consultadas el 29/11/2026 mediante lectura automatizada por fragmentos (**pendiente de
cotejo literal** hasta que lo confirme la revisión independiente):

- [BOE original](https://boe.es/boe/dias/2025/12/27/pdfs/BOE-A-2025-26698.pdf)
- [BOE consolidado](https://boe.es/buscar/pdf/2025/BOE-A-2025-26698-consolidado.pdf)

| Artículo | Contenido leído |
|---|---|
| DT única.1 y DF 8.ª | Adaptación en doce meses desde la entrada en vigor, el día siguiente a la publicación (27/12/2025): hasta el 28/12/2026 |
| 2.2 y 2.5 | Obligadas, además de los servicios básicos, las empresas dirigidas a consumidores con 250 trabajadores o más, más de 50 M€ de volumen o más de 43 M€ de balance. En el sector financiero la ley es supletoria y excluye, entre otros, los arts. 21 y 22 |
| 8.2 | «el 95 % de las solicitudes de atención personalizadas sean atendidas, de media, en un plazo inferior a tres minutos desde que la clientela efectúe la solicitud» |
| 8.4 | «Las empresas no podrán cortar una comunicación con el cliente por razón de tiempo de espera elevado» |
| 10.3 | «el 95 % de las llamadas recibidas sean atendidas, de media, en un plazo inferior a tres minutos»; no es atención efectiva la que no permita exponer el motivo y solicitar un operador |
| 11.1 | Clave identificativa de cada consulta, queja, reclamación o incidencia |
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
- Art. 8.4: se marca «revisar» (no «incumplimiento») si `cortada_por=empresa`, no hubo agente y la espera hasta `fin` llegó a 180 s. La espera se mide desde `solicitud_agente` o, si no hay, desde `inicio`.
- Todo periodo anterior al 28/12/2026 se rotula «diagnóstico previo».

## Entradas

- Llamadas: `id`, `inicio` (obligatorias); `atencion_efectiva`, `solicitud_agente`, `agente_conectado`, `fin`, `cortada_por` (`cliente` o `empresa`). Celda vacía = no ocurrió.
- Casos: `clave`, `presentado`, `tipo` (`general`, `facturacion`, `continuidad`) (columnas obligatorias; la celda `clave` puede estar vacía, ver CA13); `respondido`, `resuelto`.
- Opciones: sector (`básico`, `otro obligado`, `financiero`), festivos, fecha de corte (por defecto hoy), exclusión de abandonos, cinco días hábiles.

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
| CA13 | Art. 11.1: `clave` vacía o repetida es hallazgo; el caso se sigue evaluando. |
| CA14 | 17.1: presentado el 04/12/2026 con festivos 08/12 y 25/12, resuelto el 29/12 está en plazo y el 30/12 fuera. Se aplica a todos los tipos. Un festivo mal escrito se señala, no se ignora en silencio. |
| CA15 | 17.2: solo sector básico y tipo continuidad; respuesta a las 2:00:00 en plazo, a las 2:00:01 fuera. En otros sectores se indica que no se evalúa. |
| CA16 | 17.3: facturación presentada el 01/12: respuesta el 06/12 en plazo, el 07/12 fuera (naturales). Con la opción de hábiles se aplica el calendario de CA14. |
| CA17 | Sin respuesta o resolución exigida: «vencido» solo si el final de la fecha de corte es posterior al plazo; si no, «pendiente». Un hecho posterior a la fecha de corte se trata como no ocurrido; un caso presentado después queda fuera y se cuenta aparte. |
| CA18 | Sector financiero: aviso visible del art. 2.5 (ley supletoria; normativa sectorial preferente). Cualquier sector: aviso de que puede haber plazos sectoriales distintos. |
| CA19 | Informe en pantalla e imprimible (con método, interpretaciones, opciones usadas, ficheros y filas rechazadas) y descarga CSV de indicadores y de hallazgos, protegida contra inyección de fórmulas. En ningún sitio se afirma que la empresa «cumple la ley». |
| CA20 | Ningún dato sale del equipo: CSP `default-src 'none'` y `connect-src 'none'`, comprobada en el recorrido; sin almacenamiento persistente; funciona abriendo `index.html` desde disco. El contenido de los ficheros nunca se interpreta como HTML. Límites documentados: 30 MB por fichero y 200 000 filas; 100 000 llamadas se revisan en menos de 2 s. |
| CA21 | Accesible: teclado, etiquetas, cabeceras de tabla, estado y errores anunciados, contraste AA, `lang="es"`, sin desbordamiento horizontal de página a 375 px. Listas largas recortadas diciendo cuánto falta. Cambiar una opción recalcula; borrar elimina los datos. |
| CA22 | Ejemplo con datos inventados cargable desde la interfaz. |

## Fuera de alcance

Conexión con centralitas o CRM, canales escritos y presenciales, horarios de atención,
idiomas, el resto de parámetros del capítulo II, contraste del margen de error del art. 22,
normativa sectorial, calendarios de festivos precargados, cuentas de usuario.

## Pendiente de verificar antes de vender

Cotejo literal con el BOE por una persona, revisión jurídica de las interpretaciones,
exportaciones reales de centralitas y demanda y precio (no demostrados).
