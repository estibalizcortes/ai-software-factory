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
| 29/11/2026 | Cuarto producto: Plazo Claro | Menos competencia que los anteriores en auditoría de ficheros y plazo a un mes. Nombre cambiado de «Espera Clara» porque «Espera» ya es una marca de software |
| 29/11/2026 | Plazo Claro muestra tres lecturas del «95 % de media» y nunca afirma cumplimiento | La norma no aclara el cómputo |
| 29/11/2026 | Con filas rechazadas o multilínea, ningún resultado favorable de llamadas se da como veredicto | La revisión obtuvo «cumple» con el 99 % de filas rechazadas |
| 29/11/2026 | `npm test` sin instrumentación de cobertura y en serie; cobertura aparte (`npm run coverage`) | Con ella las pruebas de rendimiento iban 3-4 veces más lentas y fallaban en CI. No se relajó ningún umbral |
| 29/11/2026 | No programar el quinto candidato (modelo 592) | Formato oficial del fichero no leído: habría sido adivinar |
| 29/11/2026 | No abrir otro producto en la ejecución 3 | Cuatro productos sin demanda validada y consumo alto; el candidato siguiente no tenía reglas verificables |
| 29/11/2026 | Reparar antes de crear: Paridad Local v0.3 y Remesa Clara v0.2 tras cotejar en fuente primaria | El cotejo mostró que la respuesta del art. 10 no desglosaba por conceptos y que Remesa daba avisos donde las guías EPC exigen el dato |
| 29/11/2026 | Remesa: las reglas de las guías 2025 son error solo en .09/.08; en .03/.02, aviso | Las guías leídas son de las versiones nuevas |
| 29/11/2026 | Quinto producto: Umbral Claro (CBAM), con potencial comercial débil | Único candidato con reglas leídas en fuente primaria y alcance acabable; no hay formato oficial de entrada, así que es propio y se declara |
| 29/11/2026 | Umbral Claro queda «en desarrollo» y la fábrica no edita su SPEC | Un control de permisos denegó la edición a un subagente; no se rodea (B6) |
| 29/11/2026 | No abrir un sexto producto en la ejecución 4 | Umbral Claro sin cerrar, consumo alto y cinco productos sin demanda validada |

