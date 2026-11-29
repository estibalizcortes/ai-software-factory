# Remesa Clara — negocio

Estado: producto técnico listo para validar con ficheros reales. **No se vende ni se publica todavía.** Consultas: 28/11/2026 (EPC153-22: 29/11/2026).

## Cliente
Pymes, asociaciones, colegios y gestorías que envían remesas SEPA generadas por su programa y quieren revisarlas antes de subirlas al banco.

## Propuesta de valor
- El fichero (IBAN, nombres, importes) **no sale del equipo**: sin red por CSP, sin cuenta ni instalación.
- Solo lectura: no puede alterar una orden de pago.
- Hallazgos en lenguaje comprensible, con lote y operación.

## Contexto
El EPC decidió en septiembre de 2026 aplazar la exigencia de dirección estructurada o híbrida, prevista para noviembre de 2026, y a 30/09/2026 la nueva fecha estaba por fijar ([EPC153-22 v2.2](https://www.europeanpaymentscouncil.eu/sites/default/files/kb/file/2026-09/EPC153-22%20v2.2%20EPC%20guidance%20document%20-%20Provision%20of%20Addresses%20under%20the%20EPC%20Payment%20Schemes.pdf)). No hay urgencia regulatoria que sostenga la venta; no se debe anunciar un plazo.

## Competencia y precios publicados

| Producto | Precio | Dónde procesa | Fuente |
|---|---|---|---|
| ConversorSEPA, validador pain.008 | Gratuito | Servidor | [Web](https://www.conversorsepa.es/utilidades) |
| EasyBankFlow | 0 € (3 conversiones/mes); 9 €/mes o 79 €/año; 29 y 79 €/mes | No indica proceso en navegador | [Precios](https://easybankflow.com/es/pricing) |
| SEPA Generator | Gratis (solo pain.001); 119 €/año | Escritorio, local | [Precios](https://sepa-xml-generator.com/pro/) |

## Modelo y precios (hipótesis sin validar)
- Revisión básica gratuita como entrada.
- Licencia de despacho: 59 €/año por informes en lote y comparación entre remesas (**funciones aún no construidas**). Por debajo de EasyBankFlow anual (79 €) y SEPA Generator (119 €).
- Alternativa: incluirlo como complemento de [Paridad Local](../../paridad-local/docs/BUSINESS.md) para despachos.

**Valoración:** disposición a pagar débil frente a opciones gratuitas. No invertir más sin entrevistas.

## Costes
Alojamiento 0 €. Sin presupuesto estimado para cobro, soporte, marca y revisión jurídica.

## Riesgos
| Riesgo | Mitigación |
|---|---|
| Dar por bueno un fichero que el banco rechace o que tenga errores | Aviso visible; no hay validación XSD ni de las guías completas; probar con ficheros reales |
| Rechazar ficheros correctos de algún programa | Las reglas dudosas son avisos; recoger casos reales anonimizados |
| Reglas EPC / ISO 20022 cotejadas solo en parte | Lista de pendientes en [SPEC](SPEC.md) |
| Repositorio público | La licencia prohíbe el uso, pero no lo impide técnicamente |

## Hipótesis por validar
1. La privacidad local pesa frente a un validador gratuito en servidor — 10 entrevistas.
2. Los rechazos bancarios son frecuentes y los detectan estas reglas — 20 ficheros reales con su respuesta del banco.

## Cuestiones legales
- **RGPD:** el fichero contiene datos personales; se tratan solo en el equipo del usuario. Si el soporte recibe ficheros, hará falta contrato de encargo.
- No es un servicio de pagos: no inicia, transmite ni modifica órdenes (confirmar el encuadre antes de vender).
- Condiciones de venta con limitación de responsabilidad; «Remesa Clara» es nombre de trabajo sin búsqueda de marca.
