# Plazo Claro

Recalcula **en tu navegador**, a partir de exportaciones CSV de llamadas y de casos, los tiempos de
espera y plazos de respuesta de la Ley 10/2025, de servicios de atención a la clientela, y señala la
fila que causa cada hallazgo. Para empresas obligadas y sus consultoras. Los ficheros no salen del equipo.

> **Herramienta de apoyo.** No certifica el cumplimiento de la ley, no es la auditoría del artículo 22,
> no envía nada y no es asesoramiento jurídico. Los artículos aplicados salen de una **lectura
> automatizada repetida por un revisor independiente, sin cotejo humano ni jurídico**.

## A quién se dirige la ley
Según esa lectura (la aplicación no decide si una empresa está obligada):

- Servicios básicos de interés general, incluidos los financieros (art. 2.1).
- Además, empresas cuyos bienes o servicios estén destinados principalmente a consumidores y que, de forma
  individual o en grupo, en el ejercicio económico anterior tuvieran 250 trabajadores o más, más de 50 M€ de
  volumen o más de 43 M€ de balance (art. 2.2).
- El art. 2.7 alcanza a la Administración General del Estado, sus organismos y empresas dependientes.
- La disposición transitoria única.2 aplaza la aplicación a ciertas entidades sin ánimo de lucro.

La frontera del 28/12/2026 es un cálculo propio: doce meses desde la entrada en vigor (DT única.1 y DF 8.ª).

## Instalación
No hay instalación: copia la carpeta y abre `index.html` con un navegador actualizado. No necesita
servidor ni conexión.

## Uso
1. Pulsa **Probar con ejemplo inventado** o elige (o arrastra) un CSV de llamadas, uno de casos o ambos.
2. Ajusta las opciones: sector (servicio básico no financiero, por defecto; servicio financiero u otra
   empresa obligada), fecha de corte (por defecto, hoy; vacía o incompleta, no se muestran cifras),
   festivos, exclusión de abandonos y cómputo de los cinco días de facturación. Cada cambio recalcula.
3. Revisa los avisos, las filas rechazadas, los indicadores, los plazos y los hallazgos.
4. Imprime el informe o descarga los CSV de indicadores y de hallazgos (este incluye todas las filas
   rechazadas).
5. Pulsa **Borrar datos** o cierra la pestaña.

Un fichero nuevo sustituye al anterior del mismo tipo. Si algún fichero de una selección se rechaza,
no se carga ninguno y se retiran los datos anteriores.

## Formato de entrada
CSV con cabecera. Separador `;`, `,` o tabulador; UTF-8 (con o sin BOM), UTF-16 con BOM o Windows-1252.
Las cabeceras no distinguen mayúsculas ni acentos. El tipo se detecta por la cabecera; las columnas
desconocidas se avisan y no se usan. Celda vacía: no ocurrió.

| Fichero | Columnas obligatorias | Opcionales |
|---|---|---|
| Llamadas | `id`, `inicio` | `atencion_efectiva`, `solicitud_agente`, `agente_conectado`, `fin`, `cortada_por` (`cliente` o `empresa`) |
| Casos | `clave`, `presentado`, `tipo` (`general`, `facturacion`, `continuidad`) | `respondido`, `resuelto` |

Fechas `AAAA-MM-DD HH:MM:SS` (también con `T`) o `DD/MM/AAAA HH:MM:SS`, años 2000 a 2099. Los segundos
son obligatorios en llamadas y opcionales en casos. Todas las marcas en la hora local de una misma zona.

```text
id;inicio;atencion_efectiva;solicitud_agente;agente_conectado;fin;cortada_por
LL-1;2027-01-04 10:00:00;2027-01-04 10:00:05;2027-01-04 10:00:20;2027-01-04 10:01:10;2027-01-04 10:06:00;cliente
```

```text
clave;presentado;tipo;respondido;resuelto
C-1;04/01/2027 10:00;facturacion;07/01/2027 09:30;
```

No incluyas nombres, teléfonos ni otros datos personales: no se necesitan. Usa identificadores que no
identifiquen a nadie por sí solos.

## Qué se calcula
Criterios completos en la [especificación](docs/SPEC.md).

- **I1 (art. 10.3) e I2 (art. 8.2)** por mes, año y total, con tres lecturas del «95 % de media en menos
  de tres minutos» y un veredicto. Sin las columnas necesarias o sin llamadas: «no evaluable».
- **Art. 8.4** y **art. 11.1** (clave vacía) en «revisar»; la clave repetida es una comprobación propia,
  no de la ley.
- **Art. 17.1 a 17.3** (plazos). El 17.2 se evalúa en servicios básicos, incluidos los financieros (estos, con
  la reserva de supletoriedad del art. 2.5), y no en otra empresa obligada.
- Con **filas de llamadas rechazadas** o **de varias líneas** en ese fichero, ningún resultado con alguna
  lectura favorable se da como veredicto: «no concluyente», con su motivo.
- Con **abandonos excluidos**, se muestra también el veredicto sin excluir.

Decisiones donde la especificación no llegaba, siempre sin dar nada por bueno ante la duda:

- Una atención o conexión posterior al `fin` de la llamada no cuenta; la llamada se lista en «revisar» y
  no se excluye como abandono. Una llamada con `agente_conectado` nunca se excluye.
- Con `id` repetido se conserva la primera aparición y se rechazan las siguientes.
- «Conexión sin solicitud» solo invalida la fila si el fichero tiene la columna `solicitud_agente`.
- Sin la columna `respondido` o `resuelto`, el plazo que la necesita queda «no evaluable».
- Art. 17.2 sin segundos: si el resultado depende de ellos, «revisar».
- Los plazos de respuesta (17.2 y 17.3) miran `respondido`; una resolución sin esa marca no cuenta como respuesta.
- Las filas en blanco no cuentan como filas de datos.
- Un periodo con datos a ambos lados del 28/12/2026 se rotula «incluye diagnóstico previo».

## Límites
- 30 MB y 200 000 filas por fichero; 200 columnas. Un fichero de llamadas y uno de casos a la vez.
- En pantalla y en papel se muestran 200 hallazgos y 200 filas rechazadas, y se dice cuántas faltan;
  los CSV las llevan todas.
- Sin corrección del cambio de hora: una espera que lo atraviese puede salir con una hora de diferencia,
  o rechazarse por parecer anterior a su origen.
- Los festivos los escribe el usuario; sin ellos solo se excluyen sábados y domingos.
- Un campo entre comillas con saltos de línea es CSV válido: unas comillas mal puestas pueden **absorber
  filas** dentro de un campo sin que se rechacen. Se avisa de las filas que ocupan varias líneas y, en
  llamadas, el resultado favorable queda «no concluyente»; revísalas.
- Un texto que parezca una fórmula se exporta con un apóstrofo delante. En una hoja de cálculo, un
  identificador formado solo por cifras puede mostrarse redondeado: importa la columna como texto.

## Qué NO hace
- No aplica los plazos propios de servicios financieros (DF 2.ª: Ley 44/2002, art. 29.5.b, un mes desde la
  presentación; servicios de pago, art. 69 del RDL 19/2018) ni los quince días «para dar respuesta a las
  reclamaciones» del art. 21.3 del TRLGDCU (DF 3.ª), cuya relación con el 17.1 debe ver un jurista.
- No aplica el art. 13.3 (consulta, queja, reclamación o incidencia incompleta: el plazo empieza con la
  subsanación y, sin ella, «se considerará resuelta»): cuenta siempre desde `presentado`.
  El inicio del cómputo en 17.2 y 17.3 y los días «naturales» son interpretación propia.
- No comprueba que el contrato sea de tracto sucesivo ni que la respuesta del 17.2 informe de las causas
  conocidas y del plazo estimado de restablecimiento, ni las excepciones del art. 11.1.
- No dice si una empresa cumple, ni si está obligada, ni sustituye a la auditoría del artículo 22 ni
  contrasta su margen de error.
- No comprueba que `atencion_efectiva` responda a la definición legal: depende de quien exporta.
- No se conecta a centralitas ni a CRM, no revisa canales escritos o presenciales, horarios, idiomas,
  el resto de parámetros del capítulo II ni normativa o plazos sectoriales.
- No trae calendarios de festivos, ni cuentas de usuario, ni guarda nada.

## Pruebas
Requiere Node 22 o posterior.

```bash
npm test                                   # unitarias, sin dependencias
npm run coverage                           # las mismas, con cobertura
npm install --no-save playwright@1.63.0 && npx playwright install chromium
npm run e2e                                # recorrido en navegador (E2E_BROWSER=firefox o webkit)
E2E_OUTPUT=/ruta/capturas npm run e2e      # además, capturas y PDF
```

Todos los datos de ejemplo y de prueba son inventados. La aplicación no tiene dependencias de terceros;
Playwright (Apache-2.0) se usa solo para probar. Negocio: [BUSINESS.md](docs/BUSINESS.md).

## Licencia
Todos los derechos reservados. Ver [LICENSE](../../LICENSE).
