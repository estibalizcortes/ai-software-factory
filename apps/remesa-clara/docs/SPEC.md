# Remesa Clara — especificación y criterios de aceptación

Aplicación web estática, sin dependencias, que abre un fichero XML SEPA (pain.001 transferencias
o pain.008 adeudos) y lo revisa **en el navegador** antes de enviarlo al banco. **Solo lectura:**
nunca modifica el fichero. Usuarios: pymes, asociaciones y gestorías.

## Criterios de aceptación (definidos antes de programar)

| # | Criterio |
|---|----------|
| CA1 | Lector XML propio y pequeño: elementos, atributos, prefijos de espacio de nombres, texto, comentarios, CDATA, entidades predefinidas y numéricas. Rechaza DOCTYPE y entidades externas, XML mal formado (con número de línea), profundidad excesiva y ficheros de más de 20 MB. UTF-8 (con o sin BOM) e ISO-8859-1 declarada. |
| CA2 | Detecta tipo y versión: pain.001.001.03, pain.001.001.09, pain.008.001.02 y pain.008.001.08. Cualquier otra cosa se rechaza con un mensaje claro. Nunca se presenta como correcto algo que no se ha podido revisar. |
| CA3 | Errores: IBAN inválido (mod 97 y longitud por país); `NbOfTxs` y `CtrlSum` de cabecera y de lote que no cuadran (aritmética con `BigInt`); importe no positivo, con más de 2 decimales o en moneda distinta de EUR; `EndToEndId` ausente o repetido; campos obligatorios ausentes (`MsgId`, `CreDtTm`, nombre de ordenante/acreedor/deudor, cuentas y, en adeudos, `MndtId`, `DtOfSgntr` e identificador de acreedor); BIC con formato inválido si aparece; identificador de acreedor español (AT-02) con dígito de control incorrecto. |
| CA4 | Avisos (no errores): caracteres fuera del juego latino básico SEPA; longitudes superadas (`MsgId`/`EndToEndId`/`MndtId` 35, nombre 70); fecha de ejecución o cobro ya pasada; dirección solo no estructurada (`AdrLine` sin `TwnNm` y `Ctry`), indicando que el EPC aplazó el 9/9/2026 la exigencia de dirección estructurada o híbrida y que no hay fecha nueva publicada. Lo dudoso es aviso y queda anotado abajo. No se afirma validación XSD ni aceptación del banco. |
| CA5 | Interfaz: cargar fichero o probar un ejemplo ficticio con errores a propósito; resumen (tipo, ordenante, número de operaciones, total, veredicto); hallazgos con ubicación (lote, operación, `EndToEndId`); tabla de operaciones paginada; exportación de operaciones y hallazgos a CSV (`;`, coma decimal, protegido contra inyección de fórmulas, también tras separadores internos); imprimir informe; borrar datos. Al cargar otro fichero o fallar no quedan resultados anteriores. |
| CA6 | Sin red ni almacenamiento (comprobado en E2E), el contenido del XML nunca se interpreta como HTML, teclado, etiquetas, cabeceras de tabla, errores anunciados, sin desbordamiento horizontal a 375 px, funciona desde `file://`. |
| CA7 | 10 000 operaciones se analizan en menos de 3 s; ningún fichero malicioso razonable cuelga el lector (sin expresiones regulares catastróficas ni recursión sin límite). |

## Reglas aplicadas

| Comprobación | Gravedad |
|--------------|----------|
| IBAN (todo elemento `IBAN`): formato, dígitos de control 02–98, mod 97 y longitud del país | Error |
| IBAN de un país que no está en la tabla de longitudes | Aviso |
| Falta el IBAN de la cuenta del ordenante/acreedor (lote) o de la contraparte (operación) | Error |
| BIC (`BIC`, `BICFI`, `BICOrBEI`, `AnyBIC`) con formato inválido | Error |
| `NbOfTxs` de cabecera ausente o distinto del recuento; el de lote, si está, distinto | Error |
| `CtrlSum` presente que no cuadra, no es un número o no se puede comprobar | Error |
| `CtrlSum` de cabecera o lote, o `NbOfTxs` de lote, ausente | Aviso |
| Importe ausente, ilegible, ≤ 0, con más de 2 decimales o sin `Ccy="EUR"` | Error |
| `EndToEndId` ausente o repetido en el fichero | Error |
| `EndToEndId` repetido con valor `NOTPROVIDED` | Aviso |
| `MsgId`, `CreDtTm`, nombres y, en adeudos, `MndtId`, `DtOfSgntr` e identificador de acreedor ausentes | Error |
| `CreDtTm` o `DtOfSgntr` que no son una fecha válida | Error |
| Identificador de acreedor `ES…` con espacios o signos, o con dígito de control incorrecto | Error |
| Identificador de acreedor `ES…` de longitud distinta de 16, o de otro país (dígito no comprobado) | Aviso |
| Fecha de ejecución o cobro ausente, ilegible o pasada | Aviso |
| Caracteres fuera de `a-z A-Z 0-9 / - ? : ( ) . , ' +` y espacio | Aviso |
| Longitudes máximas superadas | Aviso |
| Dirección con `AdrLine` sin `TwnNm` y `Ctry` | Aviso |
| Elemento repetido en un campo que se revisa | Error |
| Lote o fichero sin operaciones; falta `GrpHdr` | Error |
| Lote u operación fuera de su sitio, elemento de otro espacio de nombres o inesperado junto a los lotes | Error |
| Texto suelto en `Document`, bloque principal, `GrpHdr`, lote, operación o cualquier elemento con hijos | Error |
| `IBAN` o BIC con elementos dentro en lugar de un valor | Error |
| `CtrlSum`, `NbOfTxs` o identificador de acreedor presentes pero vacíos o con elementos dentro | Error |
| Elemento no reconocido como hijo directo de un lote, o `SplmtryData` | Aviso |

## Pendiente de verificar contra las guías del EPC / ISO 20022

No se han podido consultar fuentes externas al programar. Contrastar antes de endurecer o relajar:

1. **Tabla de longitudes de IBAN** (países SEPA, en `src/sepa.js`): contrastar con el IBAN Registry de SWIFT y la lista de países del EPC.
2. **Patrón de BIC:** se aplica el de ISO 9362:2014 a todas las versiones; el de los esquemas antiguos es más estricto.
3. **`CtrlSum` y `NbOfTxs` opcionales:** su ausencia es aviso.
4. **`ReqdExctnDt` / `ReqdColltnDt` ausentes o ilegibles:** aviso, aunque el esquema ISO probablemente los exige.
5. **`NOTPROVIDED`** repetido: aviso, por ser el valor convencional cuando no hay referencia.
6. **Unicidad de `EndToEndId`:** se exige en todo el fichero (criterio del producto); el esquema no lo impone.
7. **Decimales:** `10.000` se marca como error aunque su valor tenga cero céntimos.
8. **Identificador de acreedor:** algoritmo mod 97-10 sin las posiciones 5–7 y longitud española de 16; los de otros países no se comprueban.
9. **Juego de caracteres y longitudes:** aviso, porque cada banco puede admitir caracteres adicionales.
10. **Aplazamiento de la dirección estructurada (9/9/2026):** dato facilitado en el encargo, no comprobado en la fuente.
11. **Versiones .03/.02 frente a .09/.08:** no se comprueba que cada elemento corresponda a la versión declarada (por ejemplo `BIC` frente a `BICFI`).

## No se comprueba

Esquema XSD (orden, tipos, cardinalidades ni elementos no reconocidos dentro de operaciones o bloques
internos, tampoco en la cabecera), `PmtInfId`, `PmtMtd`, `ChrgBr`, `SvcLvl`, `LclInstrm`, `SeqTp`, importe máximo, fecha de
firma frente a fecha de cobro, plazos de presentación, datos del presentador, titularidad o existencia
de las cuentas ni reglas propias de cada banco.
