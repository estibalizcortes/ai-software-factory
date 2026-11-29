# Remesa Clara

Revisa un fichero XML SEPA de **transferencias (pain.001)** o **adeudos (pain.008)** antes de enviarlo
al banco, **en tu navegador**. Para pymes, asociaciones y gestorías. El fichero no sale del equipo y no
se modifica.

> **Herramienta de apoyo.** No valida contra el esquema XSD, no sustituye las validaciones de tu banco
> y no garantiza que el fichero se acepte, ni que las cuentas, los importes o los mandatos sean los
> correctos. Un resultado sin errores solo significa que no se han detectado en lo que se comprueba.
> Contrasta con las especificaciones de tu entidad antes de enviar. No es asesoramiento jurídico ni financiero.

## Instalación
No hay instalación: copia la carpeta y abre `index.html` con un navegador actualizado. No necesita
servidor ni conexión.

Recorrido automático en Chromium, Firefox y WebKit (CI). Safari real: sin probar.

## Uso
1. Pulsa **Probar con ejemplo ficticio** (trae 3 errores y 2 avisos a propósito) o elige tu fichero XML.
2. Lee el veredicto y la lista de hallazgos. Cada uno indica lote, operación y `EndToEndId`.
3. Corrige el fichero **en el programa que lo generó** y vuelve a cargarlo.
4. Si lo necesitas, imprime el informe o exporta operaciones y hallazgos a CSV (`;` y coma decimal).
5. Pulsa **Borrar datos** o cierra la pestaña.

Qué se comprueba, con qué gravedad y qué queda pendiente de verificar: [especificación](docs/SPEC.md).

Versiones admitidas: pain.001.001.03, pain.001.001.09, pain.008.001.02 y pain.008.001.08.

Algunas reglas tomadas de las guías del EPC (sumas de control y recuento de lote, fecha, barras en
referencias e importe máximo) son error en .09/.08 y aviso en .03/.02.

## Limitaciones
- No comprueba el esquema XSD: un fichero con elementos mal ordenados, o desconocidos en la cabecera
  (`GrpHdr`), dentro de una operación o en cualquier bloque interno, puede pasar sin hallazgos. Tampoco `PmtMtd`, `ChrgBr`, `SeqTp` ni plazos; de `PmtInfId` solo los caracteres y las barras.
- La longitud del IBAN solo se comprueba para los países SEPA de la tabla; en el resto se avisa.
- Solo se comprueba el dígito de control de identificadores de acreedor españoles.
- La tabla de IBAN y varias reglas no se han contrastado con las guías del EPC, y el cotejo hecho es parcial ([pendientes](docs/SPEC.md#pendiente-de-verificar-contra-las-guías-del-epc--iso-20022)).
- Codificaciones: UTF-8 e ISO-8859-1. Máximo 20 MB, 1 500 000 elementos y 64 niveles; no se admite DOCTYPE.
- Se listan hasta 50 000 errores y 50 000 avisos (el recuento sigue siendo exacto). El informe impreso
  muestra hasta 2 000 filas por tabla.
- Al abrir un CSV en una hoja de cálculo, una referencia formada solo por cifras puede mostrarse
  redondeada: importa esa columna como texto.
- Un texto que parezca una fórmula se exporta con un apóstrofo delante.

## Pruebas
Requiere Node 22 o posterior.

```bash
npm test                                   # unitarias, sin dependencias
npm install --no-save playwright@1.63.0 && npx playwright install chromium
npm run e2e                                # recorrido en navegador
E2E_OUTPUT=/ruta/capturas npm run e2e      # además, capturas y PDF
```

Todos los datos de ejemplo y de prueba son ficticios. La aplicación no tiene dependencias de terceros;
Playwright (Apache-2.0) se usa solo para probar.

CI: [apps.yml](../../.github/workflows/apps.yml). Negocio: [BUSINESS.md](docs/BUSINESS.md).

## Licencia
Todos los derechos reservados. Ver [LICENSE](../../LICENSE).
