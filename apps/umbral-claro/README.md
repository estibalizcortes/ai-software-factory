# Umbral Claro

Suma **en tu navegador**, a partir de un CSV de importaciones, la masa neta que cuenta para el umbral anual
de **50 toneladas** del Mecanismo de Ajuste en Frontera por Carbono (CBAM), por importador y año natural, y
señala la fila que hace pasarlo. Para importadores, gestorías y representantes aduaneros. El fichero no sale
del equipo.

> **Herramienta de apoyo.** Solo dice cuánta masa computable suman las filas aportadas. Nunca dice «exento»
> ni «cumple», no consulta TARIC ni autorizaciones, no calcula emisiones, certificados ni sanciones y no es
> asesoramiento jurídico. Las reglas salen de una **lectura automatizada por fragmentos, sin cotejo humano ni
> jurídico**, del 29/11/2026; no se ha leído el consolidado oficial de EUR-Lex ni cambios de la Nomenclatura
> Combinada posteriores al 20/10/2025. Fuentes en la [especificación](docs/SPEC.md#fuentes) y en
> [Fuentes añadidas](#fuentes-añadidas).

**La especificación está pendiente de actualizar** con las correcciones de la revisión del 29/11/2026
(territorios y códigos de país, importes ambiguos, comas que parten números, importadores casi iguales y
límites nuevos). Donde difieran, este README describe lo que hace la aplicación.

## Instalación
No hay instalación: copia la carpeta y abre `index.html` con un navegador actualizado. No necesita servidor
ni conexión.

## Uso
1. Pulsa **Probar con ejemplo ficticio**, o **Descargar plantilla CSV**, rellénala y elígela (o arrástrala).
2. Comprueba el **separador decimal** (coma por defecto). Cambiarlo vuelve a leer y calcular el fichero. Ojo:
   con coma, `45,000` son 45 kg; si tu fichero usa la coma para los miles, expórtalo sin separador de miles
   (véase [Valores ambiguos](#valores-ambiguos)).
3. Revisa los avisos, el resultado de cada importador y año, las filas rechazadas, las referencias repetidas
   y el estado de cada fila (de 100 en 100).
4. Imprime el informe o descarga el resumen y el detalle en CSV. En papel solo sale la página visible de
   filas; el CSV de detalle las lleva todas, también las rechazadas.
5. Pulsa **Borrar datos** (también devuelve el separador decimal a coma) o cierra la pestaña.

Se carga un fichero cada vez y sustituye al anterior. Si se rechaza, no queda ningún resultado. Para sumar
bien, **todas las importaciones de cada importador y año deben ir en el mismo fichero**.

## Formato de entrada
Es propio de esta herramienta (no existe uno oficial). CSV con cabecera; separador `;`, `,` o tabulador;
comillas dobles; UTF-8 (con o sin BOM), UTF-16 con BOM o, si no es UTF-8 válido, Windows-1252 con aviso. Las
cabeceras no distinguen mayúsculas ni acentos; las columnas desconocidas se avisan y no se usan.

| Columna | Obligatoria | Contenido |
|---|---|---|
| `importador` | sí | EORI o código propio; ver [cómo se agrupa](#importadores) |
| `fecha_despacho` | sí | `AAAA-MM-DD` o `DD/MM/AAAA`; fecha real, desde 2000 y no posterior a hoy |
| `codigo_nc` | sí | 8 o 10 cifras; admite espacios y puntos. **No se comprueba que el código exista** |
| `pais_origen` | sí | dos letras ISO 3166-1, o `EU`, `XI`, `XC`, `XL`, `EA`, `XS` (Serbia), `XK` (Kosovo) |
| `masa_neta_kg` | sí | de 0 a menos de 1 000 000 000, máximo 3 decimales, sin separador de miles |
| `referencia` | no | documento y partida |

```text
importador;fecha_despacho;codigo_nc;pais_origen;masa_neta_kg;referencia
FICTICIO-A;2026-03-02;72085120;TR;1250,500;DOC-1/1
```

Límites: 20 MB, 100 000 filas de datos y 200 columnas. No incluyas nombres ni otros datos personales que no
hagan falta.

**Ficheros separados por comas: escribe la masa entre comillas** (o usa `;`). Una masa entre comillas está
entera y no se rechaza por sus vecinas. Sin comillas, la fila se rechaza («posible número partido por la
coma») si una celda vecina, también sin comillas, puede ser parte del número:

- cualquiera de las dos son solo 1 a 3 cifras (`…,TR,60,000`);
- la posterior, que no sea fecha, código ni país, empieza por 3 cifras (`60,000.00`, `60,000kg`) o son cifras
  solas o seguidas de una unidad de peso habitual (`50000,0005`, `50000,5 kg`), y la masa son cifras (o
  cifras con puntos de millares);
- la anterior, que no sea fecha, código ni país, son cifras (o con puntos de millares) y la masa son solo
  cifras (`referencia,masa_neta_kg` con `50000,5000`).

A cambio se rechazan filas correctas, por ejemplo con una referencia numérica junto a una masa entera sin
comillas. No se detecta una cola seguida de texto que no sea una de esas unidades (salvo que empiece por 3
cifras). Además, con cualquier separador, una masa que empiece por un cero seguido de otra cifra (`000.00`,
`007`) se rechaza.

### Importadores
- **Se suman juntos** los que solo difieren en mayúsculas (según Unicode: `ß` equivale a `SS`), en forma NFC
  (cómo se codifica un mismo acento), en caracteres de formato (invisibles y controles bidireccionales, que
  tampoco se muestran) o en espacios repetidos o en los extremos.
- **Solo se avisa**: si en un mismo año quedan iguales al quitar además espacios, signos, acentos y otras
  marcas (`COMPAÑIA`/`COMPANIA`), formas de compatibilidad (NFKD: ancho completo) y caracteres ignorables
  (`U+3164`), y juntos podrían pasar de 50 000 kg, no se unen: ambos llevan el aviso y ninguno se da como
  «NO SUPERA».
- **Ni se suman ni se avisan** las letras parecidas de otros alfabetos (homóglifos, como la `А` cirílica) ni
  las que Unicode no descompone (`ø`, `ł`). Revisa los códigos de importador.

### Valores ambiguos
Es ambigua la masa de 1 a 3 cifras (sin cero inicial), el separador decimal elegido y exactamente 3 cifras:
`45,000`. Se lee como decimal y se avisa. Si leyendo esos valores como miles el importador podría pasar de
50 000 kg (segura más dudosa), no se da «NO SUPERA» salvo que marques **En mi fichero la coma es decimal, no
de miles** (o el punto). La casilla empieza desmarcada y vuelve a estarlo al cargar, borrar o cambiar de
separador.

## Estados y resultados
Cada fila válida recibe un estado, por este orden:

| Estado | Cuándo | Suma |
|---|---|---|
| `ANTERIOR_A_2026` | despacho anterior a 2026 | no (no genera resultado) |
| `FUERA_ANEXO_I` | el código no computa según la [tabla](docs/SPEC.md#anexo-i-códigos-que-computan-se-compara-por-prefijo) | no |
| `ORIGEN_ANEXO_III` | origen `IS`, `LI`, `NO` o `CH` | no |
| `ELECTRICIDAD_HIDROGENO` | `27160000` o `28041000` | no; se avisa aparte |
| `DUDOSA` | `25070080`; origen de un Estado miembro, `EU` o `XI`; `XC`, `XL` o `EA`; `MC`, `RE`, `GP`, `MQ`, `GF`, `YT`, `MF`, `AX` o `SJ` | como masa dudosa |
| `COMPUTA` | el resto del anexo I | como masa segura |

Por importador y año, entre todos los sectores y en gramos enteros:

- **SUPERA**: la masa segura pasa de 50 000 kg (exactamente 50 000 kg no lo supera). Se muestran la primera
  fecha y línea en que el acumulado seguro, ordenado por fecha y línea, pasa.
- **NO SUPERA con estas filas**: segura más dudosa no pasa de 50 000 kg (con los valores ambiguos leídos
  como miles si no los has confirmado), el fichero no tiene filas rechazadas ni de varias líneas y no hay aviso
  de importadores casi iguales.
- **INDETERMINADO**: lo demás.

Desde 40 000 kg seguros (80 %) hay un aviso: es un **criterio propio, no legal**. Un par `importador` +
`referencia` repetido se avisa y sus filas siguen contando. Si un importador supera solo gracias a filas
repetidas, su tarjeta lo dice y da la masa segura que quedaría contando una por referencia (la menor) o, sin
referencia, una de cada grupo de filas idénticas en importador, fecha, código, origen y masa.

## Decisiones donde la especificación no llegaba
- Un código de país que no esté en ISO 3166-1 ni en la lista de arriba (por ejemplo `EL` o `UK`) rechaza la
  fila.
- Fechas anteriores a 2000 y masas de 1 000 000 000 kg o más por fila se rechazan como erratas.
- Las filas de varias líneas por comillas conservan su estado y su masa; impiden cualquier «NO SUPERA».
- Una fila rechazada impide «NO SUPERA» para todos los importadores y años del fichero.
- Las líneas en blanco no cuentan; las que solo tienen separadores se avisan.
- La referencia se compara distinguiendo mayúsculas.
- Un fichero que mezcla UTF-8 y otra codificación se rechaza.

## Límites de pantalla y de las hojas de cálculo
- Se muestran 200 resultados (primero los que superan), 200 filas rechazadas y 200 referencias repetidas, y
  se dice cuántos faltan; los CSV llevan todo.
- Un texto que parezca una fórmula se exporta con un apóstrofo delante. Un código formado solo por cifras
  puede mostrarse alterado en una hoja de cálculo: importa la columna como texto.

## Qué NO hace
- No comprueba que las filas estén completas ni que sean despachos a libre práctica por cuenta del importador
  indicado: lo presupone.
- No evalúa la figura del representante aduanero indirecto.
- No distingue las mercancías para actividades militares, a las que el Reglamento no se aplica (art. 2.3): las
  suma.
- Puede omitir el perfeccionamiento activo: el Reglamento alcanza a productos transformados en ese régimen
  (art. 2.1) y es importador también quien presenta su liquidación, «bill of discharge» (art. 3.15).
- No comprueba que `pais_origen` sea el origen no preferencial, que es el que cuenta (art. 2.5).
- No declara nada: quien se acoge al umbral debe declarar la exención en la declaración en aduana
  (art. 2 bis.1).
- Aplica 50 t a todos los años, aunque la Comisión evalúa el umbral cada año y puede modificarlo por acto
  delegado, con efecto desde el 1 de enero siguiente (art. 2 bis.3).
- No consulta TARIC ni autorizaciones; no calcula emisiones, certificados ni sanciones.
- No guarda nada, no envía nada y no tiene cuentas de usuario.

## Fuentes añadidas
Leídas el 29/11/2026 como resumen o extracto automatizado de la página, sin cotejo humano ni jurídico.

- Arts. 2.1, 2.3, 2.5, 2 bis.1, 2 bis.3 y 3.15 del Reglamento (UE) 2023/956: en la
  [copia de terceros del consolidado de 20/10/2025](https://cdn.climatepolicyradar.org/navigator/EUR/2023/regulation-eu-2023-956-establishing-a-carbon-border-adjustment-mechanism-amended-by-regulation-eu-2025-2083-cbam_4cc762319b9a9fd0e05ea0a09973768c.pdf).
- Territorio aduanero de la Unión (`MC`, `RE`, `GP`, `MQ`, `GF`, `YT`, `MF`, `AX`): art. 4 del
  [Reglamento (UE) 952/2013](https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=celex%3A32013R0952),
  versión original, no consolidada.
- Códigos `SJ` (englobado en `NO`), `XS`, `XK` y agrupación en `FR` y `FI`:
  [Geonomenclature de Eurostat, edición 2026](https://ec.europa.eu/eurostat/documents/3859598/23532096/KS-01-26-020-EN-N.pdf/db644144-6a01-6dc3-217f-b1e65c4ccf8e?download=true&version=1.0).

## Pruebas
Requiere Node 22 o posterior.

```bash
npm test                                   # unitarias, sin dependencias
npm run coverage                           # las mismas, con cobertura
npm install --no-save playwright@1.63.0 && npx playwright install chromium
npm run e2e                                # recorrido en navegador (E2E_BROWSER=firefox o webkit)
E2E_OUTPUT=/ruta/capturas npm run e2e      # además, capturas y PDF
```

Todos los datos de ejemplo y de prueba son inventados. La aplicación no tiene dependencias de terceros;
Playwright (Apache-2.0) se usa solo para probar. Negocio: [BUSINESS.md](docs/BUSINESS.md).

## Licencia
Todos los derechos reservados. Ver [LICENSE](../../LICENSE).
