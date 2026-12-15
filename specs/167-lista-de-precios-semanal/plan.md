# Plan: La lista de precios semanal, cargada desde Ajustes (167)

**Rama**: `167-lista-de-precios-semanal` · **Spec**: [spec.md](spec.md)

## Decisiones técnicas

1. **Bandera de despliegue `LISTA_PRECIOS`** (patrón `agenda/flag.ts`, ADR-001):
   el código viaja en `main`; solo Blulory la enciende. Apagada: sin pestaña,
   ruta 404, nada en el prompt. Nueva variable → `.env.example` con guía y
   aviso en el chat.
2. **Sin biblioteca de Excel.** `.xlsx` es un ZIP con XML. Se escribe un lector
   mínimo en `src/server/lista-precios/xlsx.ts`: directorio central del ZIP
   leído a mano (firma `PK\x01\x02`), descompresión con `zlib.inflateRawSync`
   (métodos 0 y 8), `xl/sharedStrings.xml` + `xl/worksheets/sheet1.xml`,
   celdas `t="s"` (índice a strings), `t="inlineStr"` y numéricas. ~150 líneas,
   cero dependencias. SheetJS pesa 7,5 MB y su versión de npm quedó sin
   mantenimiento; exceljs 22 MB. Un lector propio que solo entiende lo que
   necesitamos es más chico que cualquiera de los dos y no trae superficie de
   ataque ajena. Se prueba contra los dos Excel reales (1-dic y 15-dic).
3. **El parser del formato de Blulory** (`src/server/lista-precios/blulory.ts`)
   es la traducción fiel de `clientes/blulory/lista-precios-a-bloques.py`:
   tres grupos de columnas (0-3, 5-8, 10-13), fila de sección = texto sin
   precios, filtro de movilidad por palabras. Devuelve `Modelo[]` normalizado
   (familia, color, potencia, batería, precio final, mayorista, stock, sección).
4. **Agrupado por familia** (`U2 BLACK/GREEN/WHITE/BLUE` → una línea con
   colores) con las mismas reglas que se usaron a mano: «pocas unidades» si la
   suma de stock ≤ 3, «mucho stock» si ≥ 80, «últimas unidades» si la sección
   lo dice, «AGOTADA, consultar reposición» si estaba en la vigente y no en
   la nueva. El texto de los dos bloques sale de un generador puro
   (`bloques.ts`) probado con snapshot contra el Excel del 15-dic.
5. **Dónde se guarda**: `organization.metadata.listaPrecios` (JSON, como la
   marca en `branding.ts`): `{ vigenteDesde, cotizacion, gastosUsd,
   cargadoPor, cargadoEn, kbEntryIds[], modelos[] }`. Las entradas generadas
   son `kb_entry` normales de tipo `block`; se reemplazan por id en una
   transacción. En la pantalla de Agente, las entradas cuyo id está en
   `kbEntryIds` se muestran con la marca «Generado por la lista de precios».
6. **Rutas** (`/api/settings/lista-precios`): `GET` estado; `POST /preview`
   multipart (archivo + cotización + gastos) → diff sin escribir; `POST
   /aplicar` con el mismo multipart → escribe; `POST /recalcular` con
   cotización y gastos → regenera desde `metadata.modelos`. Todas: `withAuth`,
   `canConfigure`, bandera, Zod, tamaño ≤ 5 MB (413), formato (422).
7. **Pantalla** `Ajustes → Lista de precios` (`settings/lista-precios/page.tsx`
   + `lista-precios-client.tsx`): estado actual, formulario de carga con los
   dos números precargados, vista previa en tres listas (altas, bajas,
   cambios) y botón «Aplicar» separado; sección «Recalcular».
8. **Sin guardar el archivo**: se lee en memoria y se descarta (FR-011).

## Lo que se reusa

- `withAuth`, `apiError`, `parseBody`, `canConfigure`, `scoped`.
- Lectura/escritura de `organization.metadata` (patrón de `branding.ts`).
- Alta/baja de `kb_entry` (mismas columnas que `/api/kb`).
- Patrón de pestaña condicionada por bandera (`settings/layout.tsx`).
- Multipart como en `settings/archivos/route.ts`.

## Pruebas

- Unitarias: lector ZIP/XML con los dos Excel reales (fixtures en
  `tests/fixtures/lista-precios/`); parser (secciones, duplicados, celdas
  vacías); regla de precio (4.865.000 → 4.900.000; 310+40 × 6.300 →
  2.300.000); diff (altas/bajas/cambios); generador de bloques (snapshot).
- Integración de ruta: 404 sin bandera, 403 con `member`, 413, 422, y el
  reemplazo sin duplicar en dos aplicaciones seguidas.
- `pnpm typecheck && lint && test && build`, y `test:e2e:aislamiento` con la
  bandera apagada (SC-004).
- En vivo, tras desplegar Blulory: subir el Excel del 15-dic con 6.300/40 y
  comprobar en el Ensayo que Blu da Gs 4.700.000 para la U2 y que «Las Vegas»
  sale como agotada (SC-001, SC-005).

## Riesgos

- El Excel cambia de forma (columnas movidas): la validación lo rechaza con
  mensaje; ajustar `blulory.ts`. No hay forma de adivinar columnas sin
  equivocarse en silencio.
- Un bloque supera los 8.000 caracteres: el generador parte por sección.
- Despliegue: compilar Blulory con el VPS ya en 8 GB; de a uno.
