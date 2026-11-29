# Registro de ejecuciones

## Ejecuciones 1 a 3 (28 y 29/11/2026, resumen)
- Paridad Local v0.2, Remesa Clara v0.1, Parcela Clara v0.2 y Plazo Claro v0.1, revisadas y con CI en verde (12 trabajos sobre 2ef8c48). B1 desde el principio.
- Incidencias: un bloqueo sin liberar (ej. 2); dos fallos intermitentes por medir rendimiento con cobertura (reparados); un `git merge` denegado a un subagente (no se reintentó).

## 2026-11-29 · ejecución desde las 08:30 UTC
- Sin bloqueo previo. B1 sigue. CI y pruebas heredadas en verde (176 unitarias, 65 en navegador).
- **Paridad Local v0.3** (CA22-CA24): medias del art. 10 por concepto. Revisión: 1 medio y 2 bajos, corregidos; queda 1 bajo. `npm test` 41/41; `npm run e2e` 23/23.
- **Remesa Clara v0.2** (CA8-CA13): reglas de las guías EPC. Revisión: 1 medio y 2 bajos, corregidos y verificados. `npm test` 48/48; `npm run e2e` 13/13.
- **Plazo Claro v0.1.1** (CA27), revisado. `npm test` 36/36; `npm run e2e` 17/17.
- **Umbral Claro v0.1** (nueva): primera ronda 1 crítico, 3 altos, 3 medios y bajos; segunda 1 alto, 2 medios; tercera sin críticos ni altos, quedan bajos. `npm test` 37/37; `npm run e2e` 18/18. En desarrollo por B6.
- Parcela Clara sin cambios: 68/68 y 17/17.
- CI: f123ef0 falló en Umbral Claro en los tres navegadores (tabla a 375 px con fuentes más anchas); reparado. En verde sobre d3dc9e7, 15 trabajos: [ejecución](https://github.com/estibalizcortes/ai-software-factory/actions/runs/46250645465).
- Descartados: depósito de arrendamientos de corta duración y validador DORA.
- Incidencias de permisos: denegadas a un subagente la edición de la SPEC (B6) y una orden de lectura; bloqueadas órdenes con borrado de temporales; algunas páginas web quedaron sin permiso. No se reintentaron por otra vía. Un subagente probó `curl` con unos PDF públicos, recibió 403 del proxy y no insistió: en adelante los encargos lo prohíben expresamente.
- Sin despliegues, publicaciones, gastos ni secretos publicados.
