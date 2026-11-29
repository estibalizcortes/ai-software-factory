# Parcela Clara — negocio

Estado: producto técnico listo para validar. **No se vende ni se publica todavía.** Consultas:
29/11/2026, mediante lectura automatizada de las páginas citadas, sin confirmar con los proveedores.

## Contexto
El Reglamento (UE) 2023/1115 (EUDR) se aplica desde el **30/12/2026** con carácter general y desde
el 30/06/2027 a personas físicas y micro o pequeñas empresas establecidas a 31/12/2024 (30/12/2027 a
los productos añadidos por el Reglamento Delegado (UE) 2026/2102), con
excepciones ([consolidado a 26/12/2025](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX%3A02023R1115-20251226),
art. 38). Ha sufrido aplazamientos: confirmar la fecha antes de anunciarla. La geolocalización de las
parcelas se entrega como GeoJSON con reglas propias
([descripción oficial](https://eudr.webcloud.ec.europa.eu/tracesnt/help/eudr-documentation/operator/geojson-description.html)).

## Cliente (hipótesis)
1. Importadores y comercializadores españoles de café, cacao o madera (también caucho, soja, palma o
   ganado) que reciben ficheros de parcelas de muchos proveedores.
2. Consultoras que preparan declaraciones para varios clientes.
3. Cooperativas que agrupan productores.

## Propuesta de valor
- **Lote por proveedor:** muchos ficheros a la vez, un informe y un mensaje listo para devolver a cada uno.
- Las parcelas con error no se exportan y siempre se dice cuántas quedan fuera; cada cambio se registra.
- Los datos **no salen del equipo** (sin red por CSP), sin cuenta ni instalación. Interfaz en español;
  mensaje al proveedor en español, inglés o francés (traducciones propias, **sin revisar por un hablante
  nativo**).

## Competencia y precios publicados

| Producto | Precio publicado | Fuente |
|---|---|---|
| DDSpass | Núcleo gratuito local; Pro 39 €/mes o 19 € el pase de un día; Agency 149 € (periodo no indicado), con lotes | [Comparativa del propio proveedor](https://www.ddspass.com/guide/eudr-geojson-tools-compared/) |
| eudrplot | Comprobador gratuito; 29 € por una presentación; 39, 99 y 199 €/mes | [Precios](https://eudrplot.com/pricing) |
| plotdossier (servicio) | 99 € por 25 parcelas; planes de 3.990 y 4.800 €/año | [Precios](https://plotdossier.com/en/pricing) |
| GeoRoots (con el European Forest Institute) | Código abierto, local | [EFI](https://efi.int/news/georoots-editor-accessible-secure-and-eudr-ready-geodata-editing-directly-your-browser-2026-02) |
| eudrgeolocation.com | Gratuito, local, convierte varios formatos | [Web](https://www.eudrgeolocation.com/) |
| eudrperu | Validador gratuito local | [Web](https://eudrperu.com/en/eudr-geojson-validator) |

**La competencia es muy alta y en parte gratuita.** Un validador suelto no se puede cobrar. La única
diferencia plausible es el flujo de lotes por proveedor en español, y ya existe al menos una opción de
pago con lotes.

## Modelo y precios (hipótesis sin validar)

| Plan | Precio | Comparable |
|---|---|---|
| Revisión de un fichero | 0 € | Opciones gratuitas de la tabla |
| Pase de campaña (30 días, lotes) | 39 € | 39 €/mes de DDSpass Pro y eudrplot |
| Equipo o consultora, anual | 149 € | Agency de DDSpass (149 €, periodo no indicado) |

Hoy **no hay separación entre versión gratuita y de pago, cobro ni control de licencias**.

**Valoración:** oportunidad con fecha cercana pero hueco estrecho. No invertir más sin hablar con
al menos cinco importadores; si ninguno pagaría por el lote, dejarla como herramienta de captación.

## Costes
Alojamiento 0 € (se distribuye como carpeta); sin servicios externos. Cobro, soporte, marca, revisión
jurídica y mantenimiento ante cambios de las reglas oficiales: sin presupuesto estimado.

## Riesgos
| Riesgo | Mitigación |
|---|---|
| Dar por bueno un fichero que TRACES rechace | Aviso de que no garantiza la aceptación; **pendiente una carga real en el entorno de aceptación** |
| Rechazar parcelas que TRACES admitiría (solapes en `MultiPolygon`, puntos repetidos, límite de cálculo) | Decisiones prudentes señaladas en la [especificación](SPEC.md); confirmarlas en TRACES |
| Alterar el terreno declarado | Sin reproyección ni borrado de huecos; truncado sobre el texto; registro de cambios |
| Un CSV mal formado desplaza columnas | Error por celdas sobrantes y aviso si `lat` y `lon` quedan sin decimales; queda sin detectar si el número de celdas coincide y alguna conserva decimales |
| Una traducción errónea confunde al proveedor | Traducciones propias en inglés y francés sin revisar por un hablante nativo: revisarlas antes de vender |
| Aplazamiento o cambio de reglas | Fuentes y fecha de consulta en la especificación |
| Interpretarse como certificado de cumplimiento | La interfaz y la documentación lo niegan; condiciones de venta que lo repitan |
| Repositorio público | La licencia prohíbe el uso, pero no lo impide técnicamente |

## Hipótesis por validar (con cómo medirlo)
1. Quien importa recibe ficheros defectuosos con frecuencia — pedir 20 ficheros anonimizados a 5 empresas.
2. Devolver el informe al proveedor ahorra trabajo — medir el tiempo actual en esas empresas.
3. 39 € / 149 € son aceptables frente a las opciones gratuitas — ofrecerlo a 15 contactos.
4. Los proveedores necesitan el mensaje en inglés o francés (disponible desde la v0.2) — preguntar a
   esas empresas qué idiomas usan sus proveedores.

## Cuestiones legales
- **RGPD:** la ubicación de una parcela y el nombre de un productor persona física son datos
  personales. Se tratan solo en el equipo del usuario, que es el responsable; si el proveedor del
  programa no recibe datos, en principio no actúa como encargado. Si el soporte recibe ficheros,
  hará falta contrato de encargo y valorar transferencias internacionales.
- No es asesoramiento jurídico ni análisis de deforestación o legalidad; no sustituye la diligencia debida.
- «Parcela Clara» es un nombre de trabajo; falta búsqueda en OEPM/EUIPO.
- «EUDR» y «TRACES» se citan solo de forma descriptiva, sin vínculo con la Comisión Europea.

## Antes de vender
Carga real en TRACES · revisión nativa del inglés y el francés · texto consolidado vigente · prueba en Safari real · búsqueda de marca ·
condiciones y facturación · decidir si el repositorio debe seguir siendo público.
