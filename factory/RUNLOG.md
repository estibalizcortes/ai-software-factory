# Registro de ejecuciones

## 2026-11-28 · ejecución 1 (desde las 18:35 UTC)
- Arranque, bloqueo y memoria. Registros de paquetes bloqueados (B1).
- **Paridad Local v0.1**: `npm test` 21/21; `npm run e2e` 14/14. Dos rondas de revisión independiente: 9 hallazgos y 3 nuevos en el script de puntos de control, corregidos.
- **Remesa Clara v0.1**: `npm test` 34/34; `npm run e2e` 13/13. Revisión independiente: 6 hallazgos, cerrados y verificados por el revisor.
- `factory/checkpoint.test.sh`: 10/10.
- CI en verde sobre el código de ambas apps: [ejecución de f1a58a2](https://github.com/estibalizcortes/ai-software-factory/actions/runs/46180872373).
- Sin despliegues, publicaciones, gastos ni secretos publicados.
- Una segunda ejecución (19:35-19:49 UTC) subió Paridad Local v0.2 sin revisión y no liberó el bloqueo.

## 2026-11-29 · ejecución desde las 00:30 UTC
- Bloqueo anterior caducado. B1 sigue; CI heredada en verde.
- **Paridad Local v0.2**: revisión independiente, 6 hallazgos (2 medios, 4 bajos) y 1 regresión del arreglo, todos corregidos. `npm test` 37/37; `npm run e2e` 19/19.
- **Parcela Clara v0.1** (nueva): revisión independiente, 1 alto, 4 medios y 8 bajos; corregidos salvo B8 (aviso a propósito); la verificación halló 4 bajos, corregido uno. `npm test` 57/57; `npm run e2e` 16/16.
- Las tres apps: corregido un desbordamiento de pila en la exportación CSV. Remesa Clara: `npm test` 35/35; `npm run e2e` 13/13.
- CI en verde sobre c3edf3c, 9 trabajos: [ejecución](https://github.com/estibalizcortes/ai-software-factory/actions/runs/46215104130). La anterior falló en Firefox porque la prueba de CSP dependía del texto de consola de Chromium.
- Sin despliegues, publicaciones, gastos ni secretos publicados.
