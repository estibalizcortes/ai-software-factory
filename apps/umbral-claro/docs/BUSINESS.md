# Umbral Claro — negocio

Estado: prototipo técnico v0.1, sin validar con ficheros reales ni con clientes. **No se vende ni se publica
todavía.**

**Aviso principal: el potencial comercial es débil y la demanda no está validada.** Ya se ha visto un
comprobador del umbral gratuito y planes gratuitos de terceros. No hay entrevistas, pilotos, usuarios ni
cifras de mercado.

## Cliente (hipótesis)
- Importadores de mercancías del anexo I que no saben si en el año pasarán de 50 t.
- Gestorías y representantes aduaneros que lo controlan para varios importadores a la vez. **Hipótesis:** son
  el comprador menos improbable, porque repiten el control y ya tienen los datos de despacho.

## Propuesta de valor (hipótesis)
- Un CSV con muchas líneas y varios importadores, en lugar de teclearlas a mano.
- Separa masa segura y dudosa, y no da «NO SUPERA» si hay filas rechazadas o de varias líneas.
- Señala la fecha y la línea en que se pasa del umbral y exporta cada fila con su motivo.
- El fichero no sale del equipo: sin cuenta, sin instalación y sin red por CSP.

No se ha comprobado que las otras ofertas carezcan de estas funciones.

## Competencia y precios vistos
Localizados el **29/11/2026** y **leídos por otro agente como resumen de página**; ese mismo día se releyó el
comparador, también como resumen automatizado. Salvo CBAM Pulse, cuya fuente es su propia página, vienen de un
comparador de terceros, que **declara los precios comprobados el 23/10/2026**, y no se han cotejado con cada
proveedor. No se sabe qué incluye cada plan, sus impuestos ni sus condiciones.

| Oferta | Lo visto | Fuente (29/11/2026) |
|---|---|---|
| CBAM Pulse | Comprobador gratuito del umbral, con líneas introducidas a mano | <https://cbampulse.com/tools/cbam-threshold-checker> |
| Carbon Glance | Gratis por debajo de 50 t; Core 2 500 €/año | <https://cbamguide.com/software/> |
| CbamTrack | Plan gratuito; 79 y 199 €/mes | <https://cbamguide.com/software/> |
| Perennova | «Free for one file; Pro EUR 99 a month». Funciona en el navegador sobre ficheros xlsx/CSV y verifica ficheros de emisiones de proveedores, no el umbral | <https://cbamguide.com/software/> |
| CBAMDesk | Desde 145 €/mes | <https://cbamguide.com/software/> |

## Contexto
La Comisión publicó el 30/09/2026 su
[evaluación del umbral de minimis](https://taxation-customs.ec.europa.eu/news/cbam-de-minimis-threshold-assessment-2026-09-30_en)
(leída el 29/11/2026 como resumen automatizado de la página, sin cotejo humano). Según ese resumen, entre el
01/04/2025 y el 31/03/2026 el umbral de 50 t dejaría fuera el 0,87 % de las emisiones implícitas, por debajo
del límite del 1 %; la página cita actos delegados para cambiar el umbral si el valor recalculado se desvía
en más de 15 t y no anuncia ningún cambio.

## Modelo y precios (hipótesis sin validar)
**La disposición a pagar no está demostrada.** Con un comprobador gratuito disponible, no parece razonable
cobrar por comprobar el umbral una vez.

| Hipótesis | Precio | Base |
|---|---|---|
| La herramienta actual: un fichero cada vez | Gratuita | CBAM Pulse, Carbon Glance (bajo 50 t) y CbamTrack ofrecen algo sin coste. Perennova también (un fichero), aunque para otra tarea |
| Licencia de gestoría: comparar cargas y seguir a cada importador durante el año (**no construida**) | 290 €/año por despacho profesional | Cifra propia. Queda muy por debajo de Core de Carbon Glance (2 500 €/año) y del plan de pago mensual más bajo visto (79 €/mes, 948 €/año) porque solo cubriría el umbral |
| Adaptar la exportación de un cliente al formato | Sin cifra | No se ha visto ningún comparable |

Hoy la aplicación no tiene control de licencias ni cobro.

## Costes
- Alojamiento: no hace falta (ficheros estáticos que se abren desde disco).
- Sin presupuesto estimado: revisión jurídica, mantenimiento de la tabla de códigos y de las reglas,
  adaptación a exportaciones reales, soporte, cobro y marca.
- La revisión jurídica es previa a cualquier venta.

## Riesgos
| Riesgo | Mitigación |
|---|---|
| Nadie paga: hay opciones gratuitas, y quien supere las 50 t quizá busque una plataforma completa | Entrevistas antes de invertir más; abandonar si no hay disposición a pagar |
| Lectura errónea de la norma o de la tabla de códigos | Cotejo humano con el consolidado oficial de EUR-Lex y revisión jurídica |
| Cambios del umbral, del reglamento o de la Nomenclatura Combinada (no revisada tras el 20/10/2025) | Fecha de las reglas visible; revisar antes de cada año y de cada venta |
| Tomar «NO SUPERA con estas filas» como respuesta definitiva con datos incompletos (varios representantes, envíos sin cargar) | El texto dice «con estas filas»; límites en pantalla, impresión y CSV |
| Separador decimal o de miles mal interpretado | Se elige a la vista; los valores como «45,000» no permiten «NO SUPERA» si como miles se podría pasar, salvo confirmación expresa; las comas que parten un número rechazan la fila (no se detecta todo caso) |
| Orígenes o códigos que el CSV no permite decidir | Se marcan como dudosos o se rechaza la fila |
| Las exportaciones reales no traen estas columnas | Probar con ficheros reales seudonimizados antes de prometer nada |
| Repositorio público | La licencia prohíbe el uso, pero no lo impide técnicamente |

## Hipótesis por validar
1. Las gestorías controlan hoy el umbral a mano o en hojas de cálculo y les cuesta — 10 entrevistas.
2. Sus exportaciones se convierten al formato sin trabajo manual relevante — 5 ficheros reales seudonimizados.
3. Separar masa segura, dudosa e indeterminada les ayuda a decidir — revisión con 2 profesionales de aduanas.
4. Alguien paga la licencia propuesta — 3 pilotos con precio acordado por escrito. Sin ellos, no construirla.

## RGPD y cuestiones legales (pendientes de revisión jurídica)
- Un EORI, un código de importador, una referencia o el nombre del fichero pueden identificar a una persona
  física (por ejemplo, un empresario individual).
- La aplicación trabaja solo en el equipo del usuario: no envía ni guarda el fichero. Las columnas
  desconocidas no se usan ni se muestran sus valores, aunque el fichero se lee entero en memoria.
- Los informes y CSV descargados llevan códigos de importador y referencias: quien los genera debe
  custodiarlos y borrarlos según sus plazos.
- Si el soporte o el proveedor llegan a recibir ficheros, hay que determinar antes los papeles de cada parte
  conforme al RGPD, los contratos necesarios, la seguridad y la conservación.
- Pendiente: condiciones de venta y limitación de responsabilidad; revisión de cómo afecta la figura del
  representante aduanero indirecto, que la herramienta no evalúa.
- **Búsqueda de marca pendiente:** «Umbral Claro» es un nombre de trabajo; no se ha buscado marca ni dominio.
