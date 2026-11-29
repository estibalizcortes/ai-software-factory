# Remesa Clara — especificación y criterios de aceptación

Aplicación web estática, sin dependencias, que abre un fichero XML SEPA (pain.001 transferencias
o pain.008 adeudos) y lo revisa **en el navegador** antes de enviarlo al banco. **Solo lectura:**
nunca modifica el fichero. Usuarios: pymes, asociaciones y gestorías.

## Criterios de aceptación (definidos antes de programar)

| # | Criterio |
|---|----------|
| CA1 | Lector XML propio y pequeño: elementos, atributos, prefijos de espacio de nombres, texto, comentarios, CDATA, entidades predefinidas y numéricas. Rechaza DOCTYPE y entidades externas, XML mal formado (con número de línea), profundidad excesiva y ficheros de más de 20 MB. UTF-8 (con o sin BOM) e ISO-8859-1 declarada. |
| CA2 | Detecta tipo y versión: pain.001.001.03, pain.001.001.09, pain.008.001.02 y pain.008.001.08. Cualquier otra cosa se rechaza con un mensaje claro. Nunca se presenta como correcto algo que no se ha podido revisar. |
| CA3 | Errores: IBAN inválido (mod 97 y longitud por país); `NbOfTxs` y `CtrlSum` de cabecera y de lote que no cuadran (aritmética con `BigInt`); importe no positivo, con más de 2 decimales o en moneda distinta de EUR; `EndToEndId` ausente o repetido; campos obligatorios ausentes (`MsgId`, `CreDtTm`, nombre de ordenante/acreedor/deudor, cuentas y, en adeudos, `MndtId`, `DtOfSgntr` e identificador de acreedor); BIC con formato inválido si aparece; identificador de acreedor español (AT-02) con dígito de control incorrecto. La v0.2 lo amplía o matiza en CA8-CA12. |
| CA4 | Avisos (no errores): caracteres fuera del juego latino básico SEPA; longitudes superadas (`MsgId`/`EndToEndId`/`MndtId` 35, nombre 70); fecha de ejecución o cobro ya pasada; dirección solo no estructurada (`AdrLine` sin `TwnNm` y `Ctry`), indicando que el EPC decidió en septiembre de 2026 aplazar la exigencia de dirección estructurada o híbrida y que la nueva fecha está por fijar (texto según CA13). Lo dudoso es aviso y queda anotado abajo. No se afirma validación XSD ni aceptación del banco. |
| CA5 | Interfaz: cargar fichero o probar un ejemplo ficticio con errores a propósito; resumen (tipo, ordenante, número de operaciones, total, veredicto); hallazgos con ubicación (lote, operación, `EndToEndId`); tabla de operaciones paginada; exportación de operaciones y hallazgos a CSV (`;`, coma decimal, protegido contra inyección de fórmulas, también tras separadores internos); imprimir informe; borrar datos. Al cargar otro fichero o fallar no quedan resultados anteriores. |
| CA6 | Sin red ni almacenamiento (comprobado en E2E), el contenido del XML nunca se interpreta como HTML, teclado, etiquetas, cabeceras de tabla, errores anunciados, sin desbordamiento horizontal a 375 px, funciona desde `file://`. |
| CA7 | 10 000 operaciones se analizan en menos de 3 s; ningún fichero malicioso razonable cuelga el lector (sin expresiones regulares catastróficas ni recursión sin límite). |

### Cotejo con las guías del EPC (v0.2, definidos antes de programar)

Fuentes leídas el 29/11/2026 por lectura automatizada y parcial, sin cotejo humano: guías de
implantación cliente-banco 2025 v1.0 (en vigor desde el 05/10/2025) de transferencias
([EPC132-08](https://www.europeanpaymentscouncil.eu/sites/default/files/kb/file/2025-10/EPC132-08%20SCT%20C2PSP%20IG%202025%20V1.0.pdf))
y adeudos básicos ([EPC130-08](https://www.europeanpaymentscouncil.eu/sites/default/files/kb/file/2025-10/EPC130-08%20SDD%20Core%20C2PSP%20IG%202025%20V1.0%20.pdf)),
y [EPC153-22 v2.2](https://www.europeanpaymentscouncil.eu/sites/default/files/kb/file/2026-09/EPC153-22%20v2.2%20EPC%20guidance%20document%20-%20Provision%20of%20Addresses%20under%20the%20EPC%20Payment%20Schemes.pdf)
de direcciones. Las guías corresponden a pain.001.001.09 y pain.008.001.08: en .03 y .02 las
reglas nuevas son avisos y nada que antes fuera aviso pasa a error.

| # | Criterio |
|---|----------|
| CA8 | En .09/.08, la ausencia de `NbOfTxs` o `CtrlSum`, en cabecera o lote, es error. |
| CA9 | En .09/.08, `ReqdExctnDt` / `ReqdColltnDt` ausente o ilegible es error; una fecha pasada sigue siendo aviso. En .08, `ReqdColltnDt` es una fecha (ISODate), sin hora ni elementos dentro; en .09, `ReqdExctnDt` lleva exactamente un hijo, `Dt` (ISODate) o `DtTm` (ISODateTime). En .03/.02 nada de esto es error. |
| CA10 | `MsgId`, `PmtInfId`, `InstrId`, `EndToEndId`, `MndtId` y `OrgnlMndtId` que empiecen o acaben en «/» o contengan «//»: error en .09/.08 y aviso en .03/.02. |
| CA11 | Identificador de acreedor: no distingue mayúsculas ni espacios (se quitan antes de validar, con aviso si los había) y los signos de la parte nacional (posición 8 en adelante) se ignoran al calcular el dígito de control. Cualquier carácter no alfanumérico (aparte de los espacios, con aviso propio) da aviso, al final de los demás; la longitud española es 7 más la parte nacional sin signos, y se avisa si no es 16. Más de 35 caracteres sin contar espacios: error en .08 y aviso en .02. Si empieza o acaba en «/» o contiene «//»: aviso propio en .08 y .02. |
| CA12 | Importe superior a 999999999,99: error en .09/.08 y aviso en .03/.02. |
| CA13 | Dirección híbrida (`TwnNm` y `Ctry` con `AdrLine`) con más de dos `AdrLine` o alguna de más de 70 caracteres: aviso. El texto sobre el aplazamiento dice «en septiembre de 2026», cita EPC153-22 v2.2 y no menciona el día 9. |

Antes de programar cada regla se lee su texto en la fuente; si no la respalda, no se endurece y
se anota aquí.

#### Resultado del cotejo (29/11/2026)

| # | Texto de la fuente | Aplicación |
|---|--------------------|------------|
| CA8 | `NbOfTxs` (1.4, 2.4) y `CtrlSum` (1.5, 2.5): multiplicidad 1..1 en ambas guías; «1..1 element is mandatory and must be present exactly once» (§1.3) | Como está escrito |
| CA9 | `ReqdExctnDt` (EPC132-08, 2.17): 1..1, `DateAndDateTime2Choice` (xs:choice) con `Dt` ISODate (2.18) o `DtTm` ISODateTime (2.19). `ReqdColltnDt` (EPC130-08, 2.18): 1..1, ISODate | Como está escrito |
| CA10 | §1.4, referencias e identificadores: «Content must not start or end with a '/'», «Content must not contain '//'s». [EPC230-15 v2.0](https://www.europeanpaymentscouncil.eu/sites/default/files/kb/file/2023-02/EPC230-15%20v2.0%20Clarification%20Paper%20on%20the%20Use%20of%20Slashes%20in%20References%20Identifications%20and%20Identifiers.pdf) marca «YES» en esos elementos (`InstrId`: 2.80 en pain.001 y 2.83 en pain.008; `OrgnlMndtId`: 2.106) | Como está escrito |
| CA11 | EPC130-08, §1.5.2: «The data element is case and space insensitive»; «Take the country-specific part, positions 8 to 35, and delete all non-alphanumeric characters» | «Espacio» es solo U+0020 (tabuladores y saltos de línea no se quitan). Los signos en las posiciones 1 a 7 siguen siendo error, como antes. En .02 no pasa a error nada que antes fuera aviso. El máximo de 35 sale de «Positions 8 up to 35 contain the country-specific identifier» y se cuenta sin espacios. **Barras, solo aviso:** EPC230-15 v2.0 se contradice, fila 2.78 «NO (doc EPC262-08 'Creditor Identifier Overview': CI does not contain slashes.)» y fila 2.140 «YES» |
| CA12 | `InstdAmt` (EPC132-08, 2.95; EPC130-08, 2.98): «Amount must be 0.01 or more and 999999999.99 or less» | Como está escrito |
| CA13 | `AdrLine` de ordenante/beneficiario y acreedor/deudor: 0..2, 1..70, «Up to two occurrences are allowed»; EPC153-22 v2.2, híbrida: «up to two occurrences of 70 characters»; aplazamiento: «the EPC decision taken in September 2026 to delay the planned November 2026 end date» | **Recortado:** el límite solo se aplica a la dirección de `Dbtr` y `Cdtr`; no se ha encontrado respaldo para `UltmtDbtr`, `UltmtCdtr`, `InitgPty` ni entidades |

## Reglas aplicadas

«.09/.08» son pain.001.001.09 y pain.008.001.08; «.03/.02», pain.001.001.03 y pain.008.001.02.
Cuando la gravedad depende de la versión se indica como «.09/.08 · .03/.02».

| Comprobación | Gravedad |
|--------------|----------|
| IBAN (todo elemento `IBAN`): formato, dígitos de control 02–98, mod 97 y longitud del país | Error |
| IBAN de un país que no está en la tabla de longitudes | Aviso |
| Falta el IBAN de la cuenta del ordenante/acreedor (lote) o de la contraparte (operación) | Error |
| BIC (`BIC`, `BICFI`, `BICOrBEI`, `AnyBIC`) con formato inválido | Error |
| `NbOfTxs` de cabecera ausente | Error |
| `NbOfTxs` de cabecera o lote distinto del recuento | Error |
| `CtrlSum` presente que no cuadra, no es un número o no se puede comprobar | Error |
| `CtrlSum` de cabecera o lote, o `NbOfTxs` de lote, ausente (CA8) | Error · Aviso |
| Importe ausente, ilegible, ≤ 0, con más de 2 decimales o sin `Ccy="EUR"` | Error |
| Importe superior a 999999999,99 (CA12) | Error · Aviso |
| `EndToEndId` ausente o repetido en el fichero | Error |
| `EndToEndId` repetido con valor `NOTPROVIDED` | Aviso |
| `MsgId`, `PmtInfId`, `InstrId`, `EndToEndId`, `MndtId` u `OrgnlMndtId` que empieza o acaba en «/» o contiene «//» (CA10) | Error · Aviso |
| `MsgId`, `CreDtTm`, nombres y, en adeudos, `MndtId`, `DtOfSgntr` e identificador de acreedor ausentes | Error |
| `CreDtTm` o `DtOfSgntr` que no son una fecha válida | Error |
| Fecha de ejecución o cobro ausente o ilegible (CA9) | Error · Aviso |
| `ReqdColltnDt` con hora o elementos dentro (.08); `ReqdExctnDt` sin un único `Dt` fecha o `DtTm` fecha y hora (.09) | Error (en .03/.02 se admiten como antes) |
| Fecha de ejecución o cobro pasada | Aviso |
| Identificador de acreedor `ES…`: posiciones 1 a 7 que no son «ES», dos cifras y tres letras o cifras, parte nacional sin letras ni cifras o dígito de control incorrecto (CA11) | Error (en .02, aviso si solo se reconoce como `ES` tras quitar espacios) |
| Identificador de acreedor con espacios (se quitan antes de validar) o con otros caracteres no alfanuméricos; `ES…` cuyas 7 primeras posiciones más la parte nacional sin signos no suman 16; de otro país (dígito no comprobado) | Aviso |
| Identificador de acreedor de más de 35 caracteres sin contar espacios (CA11) | Error · Aviso |
| Identificador de acreedor que empieza o acaba en «/» o contiene «//» (CA11) | Aviso |
| Caracteres fuera de `a-z A-Z 0-9 / - ? : ( ) . , \' +` y espacio | Aviso |
| Longitudes máximas superadas | Aviso |
| Dirección con `AdrLine` sin `TwnNm` y `Ctry` | Aviso |
| Dirección híbrida de `Dbtr` o `Cdtr` con más de dos `AdrLine` o alguna de más de 70 caracteres (CA13) | Aviso |
| Elemento repetido en un campo que se revisa | Error |
| Lote o fichero sin operaciones; falta `GrpHdr` | Error |
| Lote u operación fuera de su sitio, elemento de otro espacio de nombres o inesperado junto a los lotes | Error |
| Texto suelto en `Document`, bloque principal, `GrpHdr`, lote, operación o cualquier elemento con hijos | Error |
| `IBAN` o BIC con elementos dentro en lugar de un valor | Error |
| `CtrlSum`, `NbOfTxs` o identificador de acreedor presentes pero vacíos o con elementos dentro | Error |
| Elemento no reconocido como hijo directo de un lote, o `SplmtryData` | Aviso |

## Pendiente de verificar contra las guías del EPC / ISO 20022

El cotejo de la v0.2 se limita a las reglas CA8-CA13. Contrastar antes de endurecer o relajar:

1. **Lectura de las fuentes:** automatizada, parcial y sin cotejo humano. De EPC132-08 se leyeron los primeros 100 000
   caracteres de unos 337 000, y de EPC130-08, 200 000 de unos 214 000; las citas conviene cotejarlas en el PDF.
2. **Tabla de longitudes de IBAN** (países SEPA, en `src/sepa.js`): contrastar con el IBAN Registry de SWIFT y la lista de países del EPC.
3. **Patrón de BIC:** se aplica el de ISO 9362:2014 a todas las versiones; el de los esquemas antiguos es más estricto.
4. **Versiones .03/.02:** no se han leído sus guías ni su esquema; la ausencia de `CtrlSum`, `NbOfTxs` de lote o fecha sigue siendo aviso.
5. **`NOTPROVIDED`** repetido: aviso, por ser el valor convencional cuando no hay referencia.
6. **Unicidad de `EndToEndId`:** se exige en todo el fichero (criterio del producto); el esquema no lo impone.
7. **Decimales:** las guías limitan `InstdAmt` a dos decimales; que `10.000` (cero céntimos) sea error es criterio del producto.
8. **Identificador de acreedor:** la longitud española de 16 no está cotejada. La guía da un algoritmo general, pero el dígito de otros países no se comprueba. «The Creditor Business Code cannot contain spaces» convive con «case and space insensitive»: se quitan todos los espacios, también en las posiciones 5 a 7, y se avisa.
9. **Juego de caracteres y longitudes:** aviso, porque cada banco puede admitir caracteres adicionales.
10. **Fecha de la dirección estructurada o híbrida:** las guías 2025 v1.0 aún dicen «As of 22 November 2026, only the use of structured and hybrid addresses will be allowed»; se sigue EPC153-22 v2.2, posterior, que deja la fecha por fijar. Revisar cuando el EPC la publique.
11. **Versiones .03/.02 frente a .09/.08:** no se comprueba que cada elemento corresponda a la versión declarada (por ejemplo `BIC` frente a `BICFI`).

## No se comprueba

Esquema XSD (orden, tipos, cardinalidades ni elementos no reconocidos dentro de operaciones o bloques
internos, tampoco en la cabecera; los elementos vacíos solo en los campos que se revisan), presencia,
longitud y unicidad de `PmtInfId` (solo caracteres y barras), longitud de `InstrId` y `OrgnlMndtId`,
barras en otros identificadores que EPC230-15 también marca (`Othr/Id` de organizaciones y personas,
entre ellos el del identificador de acreedor original), máximo de dos decimales escritos en `CtrlSum`, límite de líneas de dirección
fuera de la dirección híbrida de `Dbtr` y `Cdtr`, `PmtMtd`, `ChrgBr`, `SvcLvl`, `LclInstrm`, `SeqTp`,
fecha de firma frente a fecha de cobro, plazos de presentación, datos del presentador, titularidad o
existencia de las cuentas ni reglas propias de cada banco.
