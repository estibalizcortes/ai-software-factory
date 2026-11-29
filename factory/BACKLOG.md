# Pendiente (por prioridad)

## Siguiente producto
- Elegirlo con los criterios de `PORTFOLIO.md`, priorizando menos competencia que los actuales.

## Parcela Clara
- Mensaje al proveedor en inglés y francés.
- CSV con coma: una fila con decimales partidos y el mismo número de celdas que la cabecera no se detecta (avisar si `lat` y `lon` no tienen decimales).
- `MultiPolygon` de miles de polígonos apilados en la misma longitud: se rechaza por límite de cálculo; barrer por el eje más largo.
- CSV Windows-1252 legítimo con «Ã» seguida de comillas o espacio duro: se rechaza como mezcla de codificaciones (raro).
- Confirmar en TRACES (B4); leer el consolidado de 18/09/2026.

## Paridad Local
- Cotejar con el texto consolidado del BOE los arts. 10, 11 y las transitorias (bloqueo B2).
- Confirmar en el BOE la convalidación del RDL 39/2026.
- Probar con ficheros guardados por Microsoft Excel.
- Adaptar a la herramienta oficial del Ministerio cuando se actualice.

## Remesa Clara
- Cotejar las reglas pendientes de `docs/SPEC.md` con las guías del EPC.
- Seguir la nueva fecha de dirección estructurada (el EPC debía fijarla antes de febrero de 2027, según EasyBankFlow).

## Las tres
- Probar en Safari real (la CI usa WebKit) y con lector de pantalla.
