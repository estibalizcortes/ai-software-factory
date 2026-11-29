# Registro de ejecuciones

## Ejecuciones 1 y 2 (28/11/2026, resumen)
- Paridad Local v0.1 y Remesa Clara v0.1, con revisión independiente y CI en verde. Registros de paquetes bloqueados (B1).
- La segunda subió Paridad Local v0.2 sin revisión y no liberó el bloqueo.

## 2026-11-29 · ejecución desde las 00:30 UTC
- Bloqueo anterior caducado. B1 sigue; CI heredada en verde.
- **Paridad Local v0.2**: revisión independiente, 6 hallazgos (2 medios, 4 bajos) y 1 regresión del arreglo, todos corregidos. `npm test` 37/37; `npm run e2e` 19/19.
- **Parcela Clara v0.1** (nueva): revisión independiente, 1 alto, 4 medios y 8 bajos; corregidos salvo B8 (aviso a propósito); la verificación halló 4 bajos, corregido uno. `npm test` 57/57; `npm run e2e` 16/16.
- Las tres apps: corregido un desbordamiento de pila en la exportación CSV. Remesa Clara: `npm test` 35/35; `npm run e2e` 13/13.
- CI en verde sobre c3edf3c, 9 trabajos: [ejecución](https://github.com/estibalizcortes/ai-software-factory/actions/runs/46215104130). La anterior falló en Firefox porque la prueba de CSP dependía del texto de consola de Chromium.
- Sin despliegues, publicaciones, gastos ni secretos publicados.

## 2026-11-29 · ejecución desde las 04:30 UTC
- Sin bloqueo previo. B1 sigue (npm, pip, Maven, crates y Go inaccesibles). CI heredada en verde.
- **Parcela Clara v0.2**: mensaje al proveedor en ES/EN/FR, CA31 y CA32. Revisión independiente: 4 bajos; corregidos 3 y verificados. `npm test` 68/68; `npm run e2e` 17/17.
- **Plazo Claro v0.1** (nueva): tres rondas del mismo revisor. Primera: 1 crítico, 2 altos, 5 medios y 10 bajos; segunda: 2 medios y 2 bajos nuevos; tercera: sin críticos ni altos, CA1-CA26 cumplidos en lo comprobado, quedan bajos. Después se corrigió una cita (probado, sin otra revisión). `npm test` 36/36; `npm run e2e` 16/16.
- Reparado: dos ejecuciones de CI fallidas (be52fb7 y 12caa78) por pruebas de rendimiento medidas con cobertura. Paridad Local 37/37 y 19/19; Remesa Clara 35/35 y 13/13.
- CI en verde sobre 2ef8c48, 12 trabajos: [ejecución](https://github.com/estibalizcortes/ai-software-factory/actions/runs/46231314831).
- Incidencia: el control de permisos denegó a un subagente un `git merge` en su worktree; no se reintentó. El director integró sus cambios con un parche, tras comprobar que la base coincidía con `main`.
- Quinto candidato (modelo 592) investigado y no programado. [Plan de validación](../docs/PLAN-VALIDACION.md) preparado.
- Sin despliegues, publicaciones, gastos ni secretos publicados.
