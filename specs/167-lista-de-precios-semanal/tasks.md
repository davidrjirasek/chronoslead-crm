# Tasks: 167 — lista de precios semanal

- [x] T01 Bandera `LISTA_PRECIOS` (`src/server/lista-precios/flag.ts`) + `.env.example` + test.
- [x] T02 Lector `.xlsx` sin dependencias (`xlsx.ts`): ZIP central dir + inflateRaw + sharedStrings + sheet1 → `string|number|null[][]`. Tests con los dos Excel reales como fixtures.
- [x] T03 Parser del formato Blulory (`blulory.ts`): grupos de columnas, secciones, filtro de movilidad, duplicados. Tests.
- [x] T04 Regla de precio y agrupado por familia (`precios.ts`, `modelos.ts`). Tests con los ejemplos del dueño.
- [x] T05 Diff contra la lista vigente (altas, bajas, cambios). Tests.
- [x] T06 Generador de los dos bloques (`bloques.ts`) + snapshot del Excel del 15-dic (SC-005).
- [x] T06b Tabla `lista_precios_carga` en `schema.ts` + migración (`pnpm db:generate`), guardado del Excel en `/data` y del texto generado; rutas de historial y descarga. Tests de aislamiento entre organizaciones.
- [x] T07 Persistencia: `metadata.listaPrecios` + reemplazo transaccional de `kb_entry` (`store.ts`). Test de doble aplicación sin duplicar.
- [x] T08 Rutas `/api/settings/lista-precios` (`GET`, `preview`, `aplicar`, `recalcular`) con bandera, rol, Zod, 413/422. Tests de ruta.
- [x] T09 Pestaña en `settings/layout.tsx` detrás de la bandera + página + cliente (carga, vista previa con texto completo desplegable, aplicar, recalcular, estado, **historial** con descarga y texto por carga).
- [x] T10 Marca «Generado por la lista de precios» en las entradas de KB en la pantalla Agente.
- [ ] T11 Gate técnico completo + `test:e2e:aislamiento` con bandera apagada.
- [ ] T12 Despliegue en Blulory con `LISTA_PRECIOS=on` (OK del dueño), carga en vivo del Excel del 15-dic, Ensayo (SC-001). Bitácora, traspaso y `docs/alta-de-cliente.md` (nota: solo Blulory por ahora).

## Cómo quedó (15-dic-2026, probado en local)

- Módulo en `src/server/lista-precios/`: `xlsx.ts` (lector sin dependencias), `blulory.ts`
  (formato: tres grupos de columnas, secciones, filtro de movilidad, accesorios chicos
  afuera), `modelos.ts` (familias y colores), `precios.ts` (regla Gs), `diff.ts`,
  `bloques.ts` (dos bloques, partidos si pasan 8.000), `store.ts` (historial +
  reemplazo transaccional de `kb_entry` + `metadata.listaPrecios`), `http.ts` (puerta).
- Tabla `lista_precios_carga` (migración 0040): guarda modelos, agotados, resumen y
  los bloques exactos; el Excel va a `MEDIA_DIR/{org}/{id}`. Un recálculo es una
  carga más, con `origen_id` al Excel que usó. No hay DELETE.
- Probado en vivo en `alfa.lvh.me`: carga del 1-dic (58 modelos), carga del 15-dic
  (49 modelos, 9 bajas, N8 620→680), recálculo a 6.500 (U2 4.700.000→4.900.000),
  descarga del Excel (200, 566 KB), marca en Agente sobre las 2 entradas.
- T11 y T12 siguen el orden: gate completo → despliegue solo con OK del dueño.
