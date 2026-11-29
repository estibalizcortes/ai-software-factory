# Cómo trabaja la fábrica

La autorización y las fronteras están en la instrucción de la tarea programada; este documento no las amplía.

## Ciclo de una ejecución
1. Clonar en un directorio nuevo y leer `factory/` (la memoria es este repositorio).
2. Tomar `factory/lock.json` (si `heartbeat_at` tiene < 90 min, salir sin escribir).
3. Reparar lo roto → terminar lo empezado → mejorar → empezar algo nuevo.
4. Criterios de aceptación (`docs/SPEC.md`) antes de programar y subidos antes que el código.
5. Verificar con pruebas reales; revisa alguien que no escribió el código.
6. Punto de control: `RUN_ID=<uuid> factory/checkpoint.sh "mensaje"` (comprueba el bloqueo, busca secretos, renueva heartbeat, hace push y verifica).
7. Cerrar: actualizar memoria y `checkpoint.sh "mensaje" --release`.

Los pies de commit se pasan en `COMMIT_TRAILER`. El script no sustituye a la revisión del diff.

## Entorno conocido
- Registros npm, PyPI, Maven y crates **bloqueados** en la sesión (28/11/2026: sin DNS directo y 403 por el proxy). No insistir ni rodear.
- Disponibles: Node 22 (`node:test`), Python 3.13 (pytest), TypeScript y Playwright globales con Chromium, Java, Rust, PostgreSQL 16.
- Preferir productos sin dependencias de ejecución; GitHub Actions solo para compilar y probar.
- Hay un control previo («Fact-Forcing Gate») que pide justificar el primer comando y archivos nuevos: responder con los datos que pide y reintentar.

## Mejoras
- 28/11/2026: creado `checkpoint.sh` para no repetir a mano las comprobaciones de cada push.
- 28/11/2026: el reparto «un subagente programa su carpeta, otro revisa, el director integra» funcionó; los revisores hallaron defectos graves que las pruebas propias no veían. Mantenerlo siempre.
- 28/11/2026: `checkpoint.test.sh` comprueba el control de secretos; ejecutarlo si se toca `checkpoint.sh`.
- Lectura de normas: pedir al subagente web que lea el PDF por tramos (offset) y distinga texto literal de resumen.
- 29/11/2026: cada programador en un worktree propio; así `checkpoint.sh` (usa `git add -A`) no recoge trabajo a medias.
- 29/11/2026: devolver los arreglos al mismo revisor encontró una regresión que las pruebas no veían.
- 29/11/2026: en cada encargo a un subagente, prohibir expresamente las herramientas de memoria y los conectores.
- 29/11/2026: en una ejecución anterior el bloqueo quedó sin liberar: subir trabajo a medias como «pendiente de revisión» permitió retomarlo.
- 29/11/2026 (ej. 3): consultar la CI tras cada push, también los de solo documentación: dos fallos intermitentes pasaron una hora sin verse.
- 29/11/2026 (ej. 3): las pruebas de rendimiento se miden sin instrumentación de cobertura y con los ficheros en serie.
- 29/11/2026 (ej. 3): si el producto aplica una norma, el encargo de revisión incluye cotejar citas y excepciones en la fuente: así apareció el fallo crítico de Plazo Claro.
- 29/11/2026 (ej. 3): antes de elegir producto, comprobar que el formato de entrada se puede leer en fuente primaria.
- 29/11/2026 (ej. 3): no encargar órdenes de git a los subagentes (un `git merge` encargado fue denegado por el control de permisos y no se reintentó); integra solo el director.
- Los caracteres invisibles en pruebas se escriben como escapes y se comprueba el fichero: la herramienta puede convertirlos en literales.
- 29/11/2026 (ej. 4): cotejar en fuente primaria lo ya «terminado» encontró fallos funcionales; compensa antes de abrir producto.
- 29/11/2026 (ej. 4): en herramientas que dan un veredicto sobre un umbral, encargar al revisor expresamente los falsos «no supera» (separadores, agrupación, miles): ahí salieron los defectos graves.
- 29/11/2026 (ej. 4): las pruebas de maquetación a 375 px se hacen también con una fuente ancha; las del runner difieren de las locales.
- 29/11/2026 (ej. 4): fijar en la SPEC solo lo que el criterio necesita (la tabla de formato contradijo arreglos de la revisión) y si un control deniega editarla, registrar el bloqueo: no editarla por otra vía.
- 29/11/2026 (ej. 4): en los encargos web, prohibir `curl` y descargas por programa.

