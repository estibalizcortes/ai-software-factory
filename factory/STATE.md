# Estado

Actualizado el 29/11/2026 (ejecución 3). CI [`apps`](https://github.com/estibalizcortes/ai-software-factory/actions/workflows/apps.yml): cuatro apps en Chromium, Firefox y WebKit (12 trabajos).

| Proyecto | Estado | Siguiente paso |
|---|---|---|
| [Paridad Local](../apps/paridad-local/) | Terminada (v0.2, importa `.xlsx`) según criterios. No vender sin revisión laboralista (B2) | Confirmar la convalidación en el BOE; probar con ficheros de Excel real |
| [Remesa Clara](../apps/remesa-clara/) | Terminada (v0.1) según criterios. No vender sin ficheros reales y cotejo EPC (B3) | Cotejar reglas con las guías EPC |
| [Parcela Clara](../apps/parcela-clara/) | Terminada (v0.2, mensaje al proveedor en ES/EN/FR) según criterios. No vender sin carga real en TRACES (B4) | Validar demanda antes del 30/12/2026 |
| [Plazo Claro](../apps/plazo-claro/) | Terminada (v0.1) según criterios. No vender sin revisión jurídica ni exportaciones reales (B5). Quedan hallazgos bajos | Validar demanda antes del 28/12/2026 |

Comercialización: [plan de validación](../docs/PLAN-VALIDACION.md) (depende de la propietaria).

## Próxima ejecución
1. Comprobar que la CI sigue en verde.
2. Plazo Claro: aviso local de filas multilínea en casos (`BACKLOG.md`).
3. Resolver lo que se pueda de B2-B5 si hay fuentes o ficheros nuevos.
4. Siguiente producto: solo con reglas o formato leídos en fuente primaria antes de programar.
