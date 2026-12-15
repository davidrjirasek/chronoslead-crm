# Tasks: 167 — lista de precios semanal

- [ ] T01 Bandera `LISTA_PRECIOS` (`src/server/lista-precios/flag.ts`) + `.env.example` + test.
- [ ] T02 Lector `.xlsx` sin dependencias (`xlsx.ts`): ZIP central dir + inflateRaw + sharedStrings + sheet1 → `string|number|null[][]`. Tests con los dos Excel reales como fixtures.
- [ ] T03 Parser del formato Blulory (`blulory.ts`): grupos de columnas, secciones, filtro de movilidad, duplicados. Tests.
- [ ] T04 Regla de precio y agrupado por familia (`precios.ts`, `familias.ts`). Tests con los ejemplos del dueño.
- [ ] T05 Diff contra la lista vigente (altas, bajas, cambios). Tests.
- [ ] T06 Generador de los dos bloques (`bloques.ts`) + snapshot del Excel del 15-dic (SC-005).
- [ ] T06b Tabla `lista_precios_carga` en `schema.ts` + migración (`pnpm db:generate`), guardado del Excel en `/data` y del texto generado; rutas de historial y descarga. Tests de aislamiento entre organizaciones.
- [ ] T07 Persistencia: `metadata.listaPrecios` + reemplazo transaccional de `kb_entry` (`store.ts`). Test de doble aplicación sin duplicar.
- [ ] T08 Rutas `/api/settings/lista-precios` (`GET`, `preview`, `aplicar`, `recalcular`) con bandera, rol, Zod, 413/422. Tests de ruta.
- [ ] T09 Pestaña en `settings/layout.tsx` detrás de la bandera + página + cliente (carga, vista previa con texto completo desplegable, aplicar, recalcular, estado, **historial** con descarga y texto por carga).
- [ ] T10 Marca «Generado por la lista de precios» en las entradas de KB en la pantalla Agente.
- [ ] T11 Gate técnico completo + `test:e2e:aislamiento` con bandera apagada.
- [ ] T12 Despliegue en Blulory con `LISTA_PRECIOS=on` (OK del dueño), carga en vivo del Excel del 15-dic, Ensayo (SC-001). Bitácora, traspaso y `docs/alta-de-cliente.md` (nota: solo Blulory por ahora).
