# Pendiente (por prioridad)

## Umbral Claro
- Actualizar `docs/SPEC.md` (B6) y que un revisor la coteje con la app.
- `XC` y `XL` figuran en la geonomenclatura como Ceuta y Melilla: valorar `ORIGEN_ANEXO_III` en vez de `DUDOSA` (cambia CA4).
- Limitar la regla del cero inicial a ficheros separados por comas (bajo).
- Ficheros con comas: rechaza filas correctas con una cifra junto a la masa; probar con exportaciones reales.
- Limitar la longitud de celda (entradas fabricadas de 8-20 MB); permitir confirmar importadores parecidos pero distintos; límites repetidos en pantalla (bajos).
- Homóglifos de otros alfabetos: documentados, no detectados.

## Paridad Local
- Mostrar «periodo del primer informe por confirmar» en todos los tramos, no solo en 150-249 (bajo).
- Confirmar en el BOE la convalidación del RDL 39/2026 ([Qué!](https://www.que.es/2026/11/28/reforma-laboral-transparencia-boe/) enlaza BOE-A-2026-25022, sin leer).
- Probar con ficheros guardados por Microsoft Excel.
- Adaptar a la herramienta oficial del Ministerio cuando se actualice.

## Remesa Clara
- Barras en `OrgnlCdtrSchmeId` y otros `Othr/Id`; máximo de decimales en `CtrlSum`; aviso si el identificador pasa de 35 caracteres solo por espacios; `DtTm` con `24:00:00` (bajos).
- Cotejar la tabla de IBAN y seguir la nueva fecha de dirección estructurada (sin fijar en EPC153-22 v2.2).

## Plazo Claro
- `id` repetido cuya primera fila es inválida descarta la segunda válida (bajo, a propósito).
- Lectura del campo de multilínea, fecha de corte y avisos con lector de pantalla.
- Informes comparables entre periodos (función de pago aún no construida).

## Parcela Clara
- CSV con coma: no se detecta si solo `lon` queda partida (`6.000125,-75,000125`); exige ampliar CA31.
- Revisión nativa del inglés y el francés.
- Memoria: con cientos de miles de incidencias usa más que la v0.1.
- Valorar un aviso sobre el cambio del anexo I (Reglamento Delegado (UE) 2026/2102) en la interfaz.
- CSV Windows-1252 legítimo con «Ã» seguida de comillas o espacio duro: se rechaza como mezcla de codificaciones (raro).

## Todas
- Probar en Safari real (la CI usa WebKit) y con lector de pantalla.
