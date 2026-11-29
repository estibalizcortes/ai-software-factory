# Paridad Local

Registro retributivo e indicadores de brecha de género para empresas en España, **calculados en tu navegador**. La nómina no sale del equipo.

- Registro: media y mediana por sexo, anual y por hora, por grupo o puesto, por agrupación de igual valor y por concepto.
- Los siete indicadores del informe de brecha.
- Avisos del 5 % / 25 % según plantilla, con espacio para la justificación.
- Respuesta imprimible a solicitudes de información retributiva, con su plazo: retribución propia y medias por sexo, anuales y por hora, del total, el salario base y cada concepto, con el número de perceptores. Aviso interno (no se imprime) de los conceptos con una o dos personas de un sexo, también al descontar a quien solicita.
- Recordatorio de obligaciones según plantilla: registro, justificación, información anual a la plantilla sobre su derecho y periodo y destinatarios del informe de brecha.
- Exportación CSV e informe en PDF desde el navegador.

> Herramienta de apoyo, no asesoramiento jurídico. Referencia: Real Decreto-ley 39/2026 ([BOE-A-2026-24121](https://www.boe.es/boe/dias/2026/11/18/pdfs/BOE-A-2026-24121.pdf)), convalidado el 26/11/2026 por la Diputación Permanente del Congreso según la prensa ([Noticias Obreras](https://noticiasobreras.es/2026/11/aval-unanime-a-las-mejoras-salariales-y-los-nuevos-derechos-laborales-en-la-diputacion-permanente/)); publicación del acuerdo en el BOE sin verificar a 28/11/2026. Lee las [decisiones de interpretación](docs/SPEC.md#decisiones-de-interpretación-revisar-con-asesoría-laboral).

## Instalación
No hay instalación: copia la carpeta y abre `index.html` con un navegador actualizado. No necesita servidor ni conexión.

Recorrido automático en Chromium, Firefox y WebKit (CI). Safari real: sin probar.

## Uso
1. Pulsa **Probar con datos ficticios** para ver un ejemplo, o **Descargar plantilla CSV**.
2. Prepara tu nómina en Excel (`.xlsx`) o CSV con las columnas de la [especificación](docs/SPEC.md#formato-de-entrada). Sustituye nombres y DNI por códigos.
3. Carga el fichero. Si hay un dato dudoso no se calcula nada y se indica dónde está (línea del CSV o fila de Excel y columna).
4. Revisa la plantilla de la empresa (determina umbrales y plazos), escribe las justificaciones e imprime.

### Ficheros de Excel
- Se lee **solo la primera hoja visible**; se muestra su nombre y se avisa de las demás.
- Las filas (también las filtradas) y columnas ocultas **se incluyen** en el cálculo, con aviso.
- Bloquean el cálculo: errores de celda, VERDADERO/FALSO, fechas u horas, fórmulas sin valor guardado y celdas combinadas en los datos.
- Las fórmulas no se recalculan: se usa el último valor guardado. Si el libro usa cálculo manual, recalcula (F9) y guarda antes de cargarlo.

### Cómo se leen los números
Las celdas numéricas de Excel se usan con su valor exacto. En el CSV y en las celdas de texto: formato español (`1.234,56`). Se admite `1,234.56` y el cero contable `-`. Una cifra como `1,760` o `37,500` se rechaza por ambigua: usa `1760` o `37,50`.

### Limitaciones
- Las justificaciones no se guardan: imprime o guarda el PDF antes de cerrar.
- Sin auditoría retributiva, valoración de puestos ni brecha ajustada.
- Máximo 20 MB, 50 000 filas y 500 grupos; en `.xlsx`, además, [otros límites](docs/SPEC.md#lectura-de-xlsx).
- No se admiten `.xls`, `.xlsb`, `.ods`, libros con contraseña ni ZIP64. El `.xlsx` necesita un navegador con `DecompressionStream`.
- Un código con un formato de número distinto de ceros a la izquierda (`00000`) se lee sin ese formato.
- Probado con ficheros de openpyxl, XlsxWriter y LibreOffice; **no con ficheros guardados por Microsoft Excel**.

## Pruebas
Requiere Node 22 o posterior.

```bash
npm test                                   # unitarias, sin dependencias
npm install --no-save playwright@1.63.0 && npx playwright install chromium
npm run e2e                                # recorrido en navegador
```
Los ficheros de `test/fixtures/` (datos inventados) se generaron con openpyxl 3.1.5, XlsxWriter 3.2.9 y LibreOffice 24.2.7 mediante [generar.py](test/fixtures/generar.py); las pruebas no necesitan esos programas.
CI: [apps.yml](../../.github/workflows/apps.yml).

## Licencia
Todos los derechos reservados. Ver [LICENSE](../../LICENSE). Sin dependencias de terceros en la aplicación; Playwright (Apache-2.0) se usa solo para probar.
Negocio: [BUSINESS.md](docs/BUSINESS.md).
