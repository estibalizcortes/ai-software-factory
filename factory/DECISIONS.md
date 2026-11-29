# Decisiones

| Fecha | Decisión | Motivo |
|---|---|---|
| 28/11/2026 | Primer producto: Paridad Local | Norma publicada 10 días antes, dato sensible que favorece procesar en local, cálculo acotado y comprobable |
| 28/11/2026 | Sin dependencias; HTML/JS clásico que abre desde disco | Registros bloqueados; menos superficie legal y de seguridad; distribución trivial |
| 28/11/2026 | Interpretaciones del cálculo en `apps/paridad-local/docs/SPEC.md` | El texto no las fija o no se ha podido verificar literalmente; elegidas en sentido prudente |
| 28/11/2026 | Licencia «Todos los derechos reservados» | Conservar valor comercial con repositorio público |
| 28/11/2026 | Avisos de Paridad Local sobre media **o** mediana | Art. 6.b RD 902/2020 según lectura del BOE |
| 28/11/2026 | Segundo producto: Remesa Clara, solo lectura | Alcance acabable y sin riesgo de alterar pagos; descartado el conversor de direcciones por el aplazamiento del EPC |
| 28/11/2026 | Un único flujo de CI con matriz por aplicación | Menos duplicación al añadir productos |
| 29/11/2026 | Tercer producto: Parcela Clara (lotes EUDR), a sabiendas de que la competencia es muy alta | Fecha de aplicación cercana, reglas verificables en fuentes oficiales y esfuerzo bajo; se descartó un validador suelto |
| 29/11/2026 | Solapes dentro de un `MultiPolygon` = error | Ninguna fuente lo menciona; sería inválido según OGC y puede ocultar un hueco. Confirmar en TRACES |
| 29/11/2026 | CI de recorridos también en Firefox y WebKit | Cierra un pendiente de las tres apps sin coste (repositorio público) |
| 29/11/2026 | No abrir un cuarto producto en la ejecución 2 | Consumo ya alto y tres productos sin demanda validada; elegirlo al empezar la siguiente |
