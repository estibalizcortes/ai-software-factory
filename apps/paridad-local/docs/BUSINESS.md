# Paridad Local — negocio

Estado: producto técnico listo para validar con clientes. **No se vende ni se publica todavía.** Fecha de las consultas: 28/11/2026.

## Contexto
El RDL 39/2026 (BOE de 18/11/2026, en vigor el 19/11/2026) amplía el registro retributivo (cómputo por hora, todos los conceptos), baja el umbral de justificación al 5 % desde 100 personas y crea un informe de brecha para empresas de 50 o más, con primeras entregas antes del 8/6/2027 (150 o más) y del 8/6/2031 (50-149). Fuentes: [BOE](https://www.boe.es/boe/dias/2026/11/18/pdfs/BOE-A-2026-24121.pdf), [PKF Attest](https://www.pkf-attest.es/noticias/real-decreto-ley-39-2026-transparencia-salarial/).

## Cliente
1. **Gestorías y consultoras laborales** que preparan registros para varias pymes (objetivo principal).
2. Responsables de RR. HH. o administración en empresas de 50 a 249 personas.
3. Pymes de menos de 50, que también deben llevar registro, con poca disposición a pagar.

## Propuesta de valor
- La nómina no sale del equipo: sin alta, sin encargado del tratamiento en la nube (hipótesis a confirmar) y comprobable (sin red por CSP).
- Del CSV al informe en minutos, con los indicadores nuevos y respuesta a solicitudes.
- Sin instalación.

## Competencia y precios publicados

| Producto | Precio publicado | Datos en servidor | Fuente |
|---|---|---|---|
| Herramienta del Ministerio | Gratuita. Su actualización a la norma nueva no consta | No consta | [Guía](https://www.mites.gob.es/ficheros/ministerio/herramienta_registro_retributivo/Guia_Uso_Herramienta_Registro_Retributivo.pdf) |
| Cumpleo, registro retributivo | 2 €/mes en oferta (4 € sin ella) | No indicado | [Web](https://cumpleo.com/servicios/registro-retributivo/) |
| PayGapCheck | Informe 199 € (≤ 249 personas), 699 € (250-999) | Sí | [Web](https://paygapcheck.com/) |
| Parmetra | Desde 149 €/mes (< 100 personas) | Sí | [Web](https://parmetra.com/en) |
| Cleira | Análisis gratuito; profesional desde 3.000 €/año | En planes de pago | [Web](https://cleira.eu/) |

La competencia gratuita y de bajo coste es real: el producto no puede venderse como «una calculadora». Se diferencia por privacidad, flujo para gestorías y actualización a la norma.

## Modelo y precios propuestos (hipótesis sin validar)

| Plan | Precio | Para quién | Comparable |
|---|---|---|---|
| Demostración | 0 € (datos ficticios y plantilla) | Evaluación | Cleira |
| Empresa | 149 € por año de referencia | Una empresa | Por debajo de PayGapCheck (199 €), por encima de Cumpleo |
| Despacho | 490 € al año, empresas ilimitadas | Gestorías | Frente a 149 €/mes de Parmetra para una sola empresa |

## Costes
- Alojamiento: 0 € (se distribuye como carpeta). Sin servicios externos.
- Pendientes y no cubiertos hoy: revisión jurídica, pasarela de cobro, entrega y licencias, soporte, marca. No hay presupuesto estimado: pedir ofertas.

## Riesgos
| Riesgo | Mitigación |
|---|---|
| Cambios normativos posteriores a la convalidación del 26/11/2026 ([prensa](https://noticiasobreras.es/2026/11/aval-unanime-a-las-mejoras-salariales-y-los-nuevos-derechos-laborales-en-la-diputacion-permanente/); BOE del acuerdo sin verificar) | Confirmarlo en el BOE antes de vender; la obligación de registro es anterior (RD 902/2020) |
| El Ministerio publica una herramienta gratuita actualizada | Centrarse en gestorías: lote, comparativas, flujo de solicitudes |
| Error de interpretación del cálculo | Decisiones documentadas, pruebas, revisión por laboralista |
| Repositorio público: cualquiera puede leer el código (la licencia no lo impide técnicamente) | Valor en actualizaciones, soporte y marca; decidir si el repositorio debe seguir público antes de vender |
| Sin control técnico de licencias | Aceptado en la primera versión |

## Hipótesis por validar (con cómo medirlo)
1. Las gestorías prefieren tratamiento local a subir nóminas — 10 entrevistas.
2. Pueden obtener un CSV con horas efectivas desde su programa de nóminas — 3 exportaciones reales anonimizadas.
3. 149 € / 490 € son aceptables — oferta a 20 despachos y medir respuestas.

## Cuestiones legales
- **RGPD / LOPDGDD:** los salarios por persona son datos personales aun con código (seudonimización). La empresa es responsable; si el proveedor no recibe datos, en principio no actúa como encargado (confirmar, en especial si da soporte con ficheros). El informe en grupos pequeños puede identificar salarios: limitar acceso y aplicar minimización.
- **Art. 28.2 ET y art. 10 RD 902/2020:** la posible identificación no anula el derecho de información; el uso de datos ajenos se limita a la igualdad retributiva. El aviso de «menos de tres personas» (contando o sin contar a quien solicita), en la comparación total y en cada concepto, es un criterio prudente propio, no legal.
- **Responsabilidad:** condiciones de venta con alcance de «herramienta de apoyo» y limitación de responsabilidad, redactadas por un profesional.
- **Marca:** «Paridad Local» es un nombre de trabajo; falta búsqueda en OEPM/EUIPO.
- **Verificación pendiente:** los arts. 5, 6, 10, 11 y las transitorias se cotejaron mediante lectura automatizada del PDF del BOE; falta revisión humana. En particular, que las medias por sexo deban desglosarse por complemento (art. 10.1) y qué periodo cubre el primer informe son interpretaciones por confirmar.

## Antes de vender
Revisión laboralista · publicación en el BOE del acuerdo de convalidación · búsqueda de marca · condiciones y facturación · canal de entrega · prueba en Safari real y con ficheros de Excel real.
