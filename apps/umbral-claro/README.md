# Umbral Claro

Suma **en tu navegador**, a partir de un CSV de importaciones, la masa neta que cuenta para el umbral anual
de **50 toneladas** del Mecanismo de Ajuste en Frontera por Carbono (CBAM), por importador y año natural, y
señala la fila que hace pasarlo. Para importadores, gestorías y representantes aduaneros. El fichero no sale
del equipo.

> **Herramienta de apoyo.** Solo dice cuánta masa computable suman las filas aportadas. Nunca dice «exento»
> ni «cumple», no consulta TARIC ni autorizaciones, no calcula emisiones, certificados ni sanciones y no es
> asesoramiento jurídico. Las reglas salen de una **lectura automatizada por fragmentos, sin cotejo humano ni
> jurídico**, del 29/11/2026; no se ha leído el consolidado oficial de EUR-Lex ni cambios de la Nomenclatura
> Combinada posteriores al 20/10/2025. Fuentes en la [especificación](docs/SPEC.md#fuentes).

## Instalación
No hay instalación: copia la carpeta y abre `index.html` con un navegador actualizado. No necesita servidor
ni conexión.

## Uso
1. Pulsa **Probar con ejemplo ficticio**, o **Descargar plantilla CSV**, rellénala y elígela (o arrástrala).
2. Comprueba el **separador decimal** (coma por defecto). Cambiarlo vuelve a leer y calcular el fichero. Ojo:
   con coma, `1,000` es 1 kg; si tu fichero usa la coma para los miles, expórtalo sin separador de miles.
3. Revisa los avisos, el resultado de cada importador y año, las filas rechazadas, las referencias repetidas
   y el estado de cada fila (de 100 en 100).
4. Imprime el informe o descarga el resumen y el detalle en CSV. En papel solo sale la página visible de
   filas; el CSV de detalle las lleva todas, también las rechazadas.
5. Pulsa **Borrar datos** o cierra la pestaña.

Se carga un fichero cada vez y sustituye al anterior. Si se rechaza, no queda ningún resultado. Para sumar
bien, **todas las importaciones de cada importador y año deben ir en el mismo fichero**.

## Formato de entrada
Es propio de esta herramienta (no existe uno oficial). CSV con cabecera; separador `;`, `,` o tabulador;
comillas dobles; UTF-8 (con o sin BOM), UTF-16 con BOM o, si no es UTF-8 válido, Windows-1252 con aviso. Las
cabeceras no distinguen mayúsculas ni acentos; las columnas desconocidas se avisan y no se usan.

| Columna | Obligatoria | Contenido |
|---|---|---|
| `importador` | sí | EORI o código propio; agrupa tal cual, sin distinguir mayúsculas |
| `fecha_despacho` | sí | `AAAA-MM-DD` o `DD/MM/AAAA`; fecha real, desde 2000 y no posterior a hoy |
| `codigo_nc` | sí | 8 o 10 cifras; admite espacios y puntos |
| `pais_origen` | sí | dos letras ISO 3166-1, o `EU`, `XI`, `XC`, `XL`, `EA` |
| `masa_neta_kg` | sí | de 0 a menos de 1 000 000 000, máximo 3 decimales, sin separador de miles |
| `referencia` | no | documento y partida |

```text
importador;fecha_despacho;codigo_nc;pais_origen;masa_neta_kg;referencia
FICTICIO-A;2026-03-02;72085120;TR;1250,500;DOC-1/1
```

Límites: 20 MB, 100 000 filas de datos y 200 columnas. No incluyas nombres ni otros datos personales que no
hagan falta.

## Estados y resultados
Cada fila válida recibe un estado, por este orden:

| Estado | Cuándo | Suma |
|---|---|---|
| `ANTERIOR_A_2026` | despacho anterior a 2026 | no (no genera resultado) |
| `FUERA_ANEXO_I` | el código no computa según la [tabla](docs/SPEC.md#anexo-i-códigos-que-computan-se-compara-por-prefijo) | no |
| `ORIGEN_ANEXO_III` | origen `IS`, `LI`, `NO` o `CH` | no |
| `ELECTRICIDAD_HIDROGENO` | `27160000` o `28041000` | no; se avisa aparte |
| `DUDOSA` | `25070080`; origen de un Estado miembro, `EU` o `XI`; `XC`, `XL` o `EA` | como masa dudosa |
| `COMPUTA` | el resto del anexo I | como masa segura |

Por importador y año, entre todos los sectores y en gramos enteros:

- **SUPERA**: la masa segura pasa de 50 000 kg (exactamente 50 000 kg no lo supera). Se muestran la primera
  fecha y línea en que el acumulado seguro, ordenado por fecha y línea, pasa.
- **NO SUPERA con estas filas**: segura más dudosa no pasa de 50 000 kg y el fichero no tiene filas
  rechazadas ni de varias líneas.
- **INDETERMINADO**: lo demás.

Desde 40 000 kg seguros (80 %) hay un aviso: es un **criterio propio, no legal**. Un par `importador` +
`referencia` repetido se avisa y sus filas siguen contando.

## Decisiones donde la especificación no llegaba
- Un código de país que no esté en ISO 3166-1 ni en la lista de arriba (por ejemplo `EL`, `UK` o `XK`)
  rechaza la fila.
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
- No consulta TARIC ni autorizaciones; no calcula emisiones, certificados ni sanciones.
- No guarda nada, no envía nada y no tiene cuentas de usuario.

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
