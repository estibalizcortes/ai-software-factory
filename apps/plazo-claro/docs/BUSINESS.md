# Plazo Claro — negocio

Estado: prototipo técnico v0.1, sin validar con exportaciones reales ni con clientes. **No se vende ni se
publica todavía.** Consultas del investigador: 29/11/2026.

## Cliente
- Empresas obligadas por la Ley 10/2025: servicios básicos (incluidos los financieros) y, además, empresas
  cuyos bienes o servicios estén destinados principalmente a consumidores y que, de forma individual o en
  grupo, en el ejercicio económico anterior tuvieran 250 trabajadores o más, más de 50 M€ de volumen o más de
  43 M€ de balance. El art. 2.7 alcanza además a la Administración General del Estado, sus organismos y
  empresas dependientes. La DT única.2 aplaza la aplicación a ciertas entidades sin ánimo de lucro. (Lectura
  automatizada repetida por un revisor independiente, sin cotejo humano ni jurídico; ver [SPEC](SPEC.md).)
- Consultoras que les preparan la adaptación. **Hipótesis:** son el comprador más accesible.

Los obligados incluyen empresas grandes cuyas centralitas **quizá ya calculan niveles de servicio**. No se
ha comprobado qué calculan ni con qué definiciones.

## Propuesta de valor
- Segundo cálculo independiente de la centralita, con la fila que causa cada hallazgo.
- Muestra juntas tres lecturas del «95 % de media en menos de tres minutos»: hay dudas de cómputo señaladas
  por [Clifford Chance](https://www.cliffordchance.com/content/dam/cliffordchance/briefings/2026/04/Ley-servicio-de-atencion-a-la-clientela.pdf)
  y [Legal Today](https://www.legaltoday.com/portada-2/portada-4/cuenta-atras-para-adaptarse-a-la-ley-de-servicios-de-atencion-a-la-clientela-2026-10-13/).
- Los ficheros no salen del equipo: sin red por CSP, sin cuenta ni instalación.

No promete cumplimiento ni sustituye a la auditoría del artículo 22.

## Contexto
Adaptación hasta el 28/12/2026: cálculo propio (doce meses desde la entrada en vigor, DT única.1 y DF 8.ª),
sin cotejo humano ni jurídico. Antes de esa fecha los resultados son diagnóstico previo.

## Competencia y precios

| Oferta | Precio visto | Fuente |
|---|---|---|
| Likeik | Sin precio específico en la página abierta | [Web](https://www.likeik.com/ley-sac/) |
| Enterprise Bot | Sin precio específico en la página abierta | [Web](https://www.enterprisebot.ai/resources/sac-2026) |
| Callspace | Sin precio específico en la página abierta | [Web](https://callspace.io/recursos/ley-atencion-clientela-2026) |
| Open Sistemas | Sin precio específico en la página abierta | [Web](https://opensistemas.com/ley-10-2025-atencion-cliente-contact-center/) |
| Masip | Sin precio específico en la página abierta | [Web](https://www.masip.es/blog/ley-10-2025-atencion-clientela-contact-center/) |
| QueueMetrics (informes de colas) | Desde 8 CHF por usuario y mes | [Capterra](https://www.capterra.com/p/151411/QueueMetrics/) |

QueueMetrics es el único precio comparable visto, y es un producto distinto. No hay cifras de mercado.

## Modelo y precios (hipótesis sin validar)
**La disposición a pagar no está demostrada.**

| Hipótesis | Precio | Base |
|---|---|---|
| Comprobación básica de un fichero de llamadas y uno de casos | Gratuita | Entrada para conseguir ficheros y entrevistas |
| Licencia de consultora o empresa (informes comparables entre periodos; **función aún no construida**) | 8 € por usuario y mes | Misma cifra que el «desde» de QueueMetrics, en otra moneda y sin conversión |
| Revisión acompañada de una exportación | Sin cifra | No se ha visto ningún comparable |

Hoy la aplicación no tiene control de licencias ni cobro.

## Costes
Alojamiento 0 € (ficheros estáticos). Sin presupuesto estimado para revisión jurídica, adaptación a
exportaciones reales, cobro, soporte ni marca; la revisión jurídica es previa a cualquier venta.

## Riesgos
| Riesgo | Mitigación |
|---|---|
| Que la lectura de la norma sea errónea | Cotejo con el BOE por una persona y revisión jurídica antes de vender |
| Tomar un veredicto como prueba de cumplimiento | Tres lecturas, avisos visibles y ninguna afirmación de cumplimiento |
| La centralita o la consultora ya lo resuelven | Entrevistas antes de invertir más |
| Las exportaciones reales no tienen las marcas necesarias (atención efectiva, solicitud de agente) | Pedir ficheros reales seudonimizados; «no evaluable» cuando faltan |
| Datos incompletos o filtrados antes de cargar | Filas rechazadas visibles; no se puede detectar lo que no se exporta |
| Normativa sectorial con otros plazos | Aviso en pantalla e informe; no se evalúa |
| Repositorio público | La licencia prohíbe el uso, pero no lo impide técnicamente |

## Hipótesis por validar
1. Las empresas o consultoras quieren un cálculo independiente de su centralita — 10 entrevistas.
2. Las centralitas exportan las marcas necesarias — 5 exportaciones reales seudonimizadas.
3. Las tres lecturas ayudan a decidir — revisión con una persona jurista.
4. Alguien paga la licencia propuesta — 3 pilotos con precio acordado por escrito.

## Cuestiones legales
- **RGPD:** las exportaciones de llamadas y casos pueden contener datos personales (identificadores o claves
  vinculables a una persona, fechas y horas; teléfonos o nombres si no se quitan). La empresa es responsable
  del tratamiento y la aplicación trabaja solo en el equipo del usuario.
- **Minimización:** no necesita teléfonos ni nombres; las columnas desconocidas no se usan ni se muestran sus
  valores, aunque el fichero se lee entero en memoria. Pedir exportaciones sin esas columnas.
- Los informes y CSV descargados llevan identificadores, claves y nombres de fichero: quien los genera debe
  custodiarlos y borrarlos según sus plazos.
- Si el soporte o la consultora reciben ficheros, hará falta contrato de encargado del tratamiento (art. 28
  RGPD) y revisar la seguridad y la conservación.
- Condiciones de venta con limitación de responsabilidad; «Plazo Claro» es nombre de trabajo sin búsqueda de
  marca.
