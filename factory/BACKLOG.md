# Pendiente (por prioridad)

## Siguiente producto
- Elegirlo con los criterios de `PORTFOLIO.md`: menos competencia y reglas o formato leídos en fuente primaria **antes** de programar.

## Plazo Claro
- Fichero de casos: unas comillas mal puestas pueden absorber casos y solo queda la nota de fichero; repetir el aviso en «Plazos» y «Hallazgos» (bajo).
- `id` repetido cuya primera fila es inválida descarta la segunda válida (bajo, a propósito).
- Lectura del campo de multilínea, fecha de corte y avisos con lector de pantalla.
- Informes comparables entre periodos (función de pago aún no construida).

## Parcela Clara
- CSV con coma: no se detecta si solo `lon` queda partida (`6.000125,-75,000125`); exige ampliar CA31.
- Revisión nativa del inglés y el francés.
- Memoria: con cientos de miles de incidencias usa más que la v0.1 (166-207 MB frente a 94-106 MB en las pruebas del revisor).
- Valorar un aviso sobre el cambio del anexo I (Reglamento Delegado (UE) 2026/2102) en la interfaz.
- CSV Windows-1252 legítimo con «Ã» seguida de comillas o espacio duro: se rechaza como mezcla de codificaciones (raro).
- Confirmar en TRACES (B4); leer el consolidado de 18/09/2026.

## Paridad Local
- Cotejar con el texto consolidado del BOE los arts. 10, 11 y las transitorias (bloqueo B2).
- Confirmar en el BOE la convalidación del RDL 39/2026 (el 29/11/2026 no se pudo leer; [Qué!](https://www.que.es/2026/11/28/reforma-laboral-transparencia-boe/) enlaza BOE-A-2026-25022, sin leer).
- Probar con ficheros guardados por Microsoft Excel.
- Adaptar a la herramienta oficial del Ministerio cuando se actualice.

## Remesa Clara
- Cotejar las reglas pendientes de `docs/SPEC.md` con las guías del EPC.
- Seguir la nueva fecha de dirección estructurada (el EPC debía fijarla antes de febrero de 2027, según EasyBankFlow).

## Todas
- Probar en Safari real (la CI usa WebKit) y con lector de pantalla.
