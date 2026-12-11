# Tasks: El agente comparte archivos del negocio

**Branch**: `166-archivos-del-negocio`
**Spec**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md)

## Format: `[ID] [P?] [Story] Descripción con la ruta del archivo`

`[P]` = se puede hacer en paralelo (otro archivo, sin depender de algo abierto).

## Path Conventions

Repositorio único, Next.js App Router. El código vive en `src/`, las pruebas
en `tests/unit/`, los guiones en `scripts/`, las migraciones en `drizzle/`.

**Este trabajo corre en el worktree** `.claude/worktrees/166-archivos-del-negocio`,
no en la carpeta compartida: hay otra sesión trabajando en `main`.

---

## Phase 1: Setup

- [X] T001 Agregar el prefijo `archivoDelNegocio: "arc"` en `src/lib/db/ids.ts`, con el comentario de por qué es una entidad propia y no un `mediaAsset` marcado

---

## Phase 2: Foundational (bloquea todo lo demás)

**⚠️ Hasta que esto no esté, ninguna historia puede avanzar.**

- [X] T002 Declarar la tabla `archivoDelNegocio` en `src/lib/db/schema.ts`: `id`, `organizationId` NOT NULL con FK y borrado en cascada, `nombre`, `mediaAssetId` con FK, `createdAt`, `updatedAt`
- [X] T003 Agregar el índice único por `(organizationId, lower(nombre))` en esa misma tabla — dos archivos con el mismo nombre en una organización vuelven ambiguo el pedido, que es el caso peligroso de Jerovia
- [X] T004 Generar la migración con `corepack pnpm db:generate` y revisar el SQL a mano: tiene que ser **aditiva**, sin tocar `mediaAsset`
- [X] T005 Aplicar la migración en la base local y comprobar que el unique rechaza el duplicado

---

## Phase 3: User Story 1 — El negocio carga sus archivos (P1) 🎯 MVP

**Objetivo**: quien configura la instancia sube un PDF, le pone nombre, lo ve
listado y puede quitarlo.

**Prueba independiente**: subir dos archivos, verlos con su nombre y su peso,
borrar uno y que desaparezca. **Sin tocar al agente.**

**Por qué es el MVP**: con esto el operador ya manda el archivo a mano desde la
bandeja. Resuelve el pedido —más lento— sin que el agente sepa nada todavía.

- [X] T006 [P] [US1] Crear `src/server/archivos/catalogo.ts` con `listarArchivos`, `crearArchivo` y `borrarArchivo`, **todas con `scoped()`** sobre la organización
- [X] T007 [US1] En `crearArchivo`, guardar los bytes con `saveMediaFile()` y la fila de `mediaAsset`, reusando lo que ya existe en `src/server/whatsapp/media.ts` (depende de T006)
- [X] T008 [US1] En `borrarArchivo`, quitar la fila y **también los bytes del disco**: un archivo que se borra del catálogo pero queda en el volumen es una fuga silenciosa (depende de T006)
- [X] T009 [US1] Validar al subir con `isForbiddenUploadMime` y el tope de tamaño de WhatsApp, devolviendo un mensaje que diga qué pasó y qué hacer (depende de T007)
- [X] T010 [US1] Crear `src/app/api/settings/archivos/route.ts` con `GET` y `POST`, detrás de `withAuth` + `canConfigure`, siguiendo el patrón de `src/app/api/settings/branding/favicon/route.ts`
- [X] T011 [US1] Crear `src/app/api/settings/archivos/[id]/route.ts` con `DELETE`, misma puerta
- [X] T012 [P] [US1] Crear `src/components/settings/archivos-card.tsx` siguiendo el patrón de `favicon-card.tsx`: subir con nombre, listar, borrar con confirmación
- [X] T013 [US1] Montar la tarjeta en la pantalla de Ajustes (depende de T012)
- [X] T014 [P] [US1] Pruebas en `tests/unit/archivos-catalogo.test.ts`: el unique rechaza el nombre repetido, borrar quita los bytes, y una consulta nunca devuelve archivos de otra organización

**Punto de corte**: terminado esto, se puede desplegar y ya sirve.

---

## Fase 3b: lo que apareció PROBANDO (no estaba planificado)

Las dos salieron de usar lo construido, no de pensarlo. La primera la pidió el
dueño con un caso concreto; la segunda la descubrió un envío de prueba que el
propio CRM rechazó.

- [X] T014b El selector en la bandeja (`composer.tsx` + `/api/conversations/[id]/messages/archivo`) — «si estoy en mi celular tengo que tener el catálogo en mi celular». Sin esto, cargar el archivo no servía para mandarlo
- [X] T014c **El puente de Zernio** (`src/server/zernio/adjuntos.ts` + `zernio-send.ts` + `send.ts`) — por un número de Coexistencia el CRM NO enviaba ningún adjunto (139). Sin esto, el módulo entero no le servía a Jerovia, que es quien lo pidió
- [X] T014d `scripts/verificar-archivos.ts` — 10 comprobaciones contra la base real, incluidas las dos de aislamiento entre organizaciones

---

## Phase 4: User Story 3 — El archivo equivocado nunca sale (P1)

**Va ANTES que el envío, a propósito.** El candado tiene que existir antes que
la función que podría disparar sin él. Hoy el riesgo es cero porque el agente
no puede mandar nada; construir el envío primero lo crearía.

**Prueba independiente**: pedirle al resolutor nombres inexistentes, parecidos
y de otra organización. Nunca devuelve «el más parecido».

- [ ] T015 [P] [US3] Crear `src/server/archivos/resolver.ts` con `resolverArchivo(nombre, archivos)`: exacto → minúsculas → sin paréntesis final → `null`. **Sin parecidos ni distancia de edición**
- [ ] T016 [P] [US3] Pruebas en `tests/unit/archivos-resolver.test.ts`: exacto, minúsculas, con coletilla `(sin precios)`, nombre inexistente → `null`, y que un nombre con paréntesis propio resuelva antes de que se recorte nada
- [ ] T017 [US3] Prueba de que el catálogo está acotado: con dos organizaciones sembradas, el archivo de una no se resuelve desde la otra ni nombrándolo exacto (depende de T006)

---

## Phase 5: User Story 2 — El agente envía el archivo (P1)

**Prueba independiente**: con un archivo cargado, pedirlo por WhatsApp y
recibirlo.

- [ ] T018 [US2] Agregar `archivoActions` en `src/server/ai/actions.ts` con `{"action":"enviar_archivo","nombre":"...","reply":"..."}`, registrado **solo si la organización tiene archivos**, igual que `agendaActions`
- [ ] T019 [US2] En `src/server/ai/prompts.ts`, listar los nombres **uno por línea y limpios**, más una línea aparte: «devolvé el nombre EXACTO, sin agregarle nada». Es la lección de `Matriculado (ganado)` (depende de T018)
- [ ] T020 [US2] En el prompt, la regla de cuándo enviar y la de **preguntar cuál** ante dos nombres parecidos en vez de elegir (depende de T019)
- [ ] T021 [US2] Cargar los archivos de la organización en `src/server/ai/pipeline.ts` y pasarlos al prompt y al esquema (depende de T018)
- [ ] T022 [US2] Ejecutar la acción en `pipeline.ts`: resolver con T015 → leer bytes con `readMediaFile` → `sendMediaMessage` con el `caption`. Sin coincidencia, `degradeAction` a texto (depende de T015, T021)
- [ ] T023 [US2] Envolver el envío para que un fallo **no tumbe el turno**: se registra y el cliente recibe respuesta igual (depende de T022)
- [ ] T024 [P] [US2] Pruebas en `tests/unit/archivos-accion.test.ts`: el prompt no nombra la acción sin archivos cargados, los nombres salen limpios, y un nombre que no resuelve degrada a texto

---

## Phase 6: Medir contra el modelo real

**Sin esto no está hecho.** Las pruebas de arriba verifican que el prompt
*diga* lo acordado; esto mide si el modelo *obedece*.

- [ ] T025 Crear `scripts/eval-archivos.ts` siguiendo el patrón de `scripts/eval-pipeline.ts`, y su comando `eval:archivos` en `package.json`
- [ ] T026 Escenarios del examen: piden el catálogo por su nombre → lo manda; lo describen sin nombrarlo → lo manda; **piden uno que no existe → NO manda nada**; **dos nombres parecidos → pregunta cuál**; sin archivos cargados → no promete enviar (depende de T025)
- [ ] T027 Correr `EVAL_MODEL=z-ai/glm-5.3-flash` y exigir mayoría en todos los escenarios, con **cero** envíos indebidos en el de archivo inexistente (depende de T026)

---

## Phase 7: Cierre

- [ ] T028 Extender `scripts/e2e-aislamiento.mjs` con una comprobación de ESCRITURA: el agente de la organización A no puede enviar un archivo de la B
- [ ] T029 Gate completo: `corepack pnpm typecheck && lint`, después `test`, después `build` — **separados**, que juntos saturan la máquina y dan falsos rojos
- [ ] T030 Prueba en vivo: subir el catálogo de Jerovia en su instancia, pedirlo desde un WhatsApp real y recibirlo
- [ ] T031 Entrada en `docs/bitacora.md` con qué quedó, cómo se probó y qué sigue

---

## Dependencias entre historias

```
Setup (T001) → Foundational (T002-T005)
                     ↓
         US1 · cargar archivos (T006-T014)  ← MVP, se puede entregar solo
                     ↓
         US3 · el candado (T015-T017)       ← antes que el envío, a propósito
                     ↓
         US2 · el agente envía (T018-T024)
                     ↓
         Examen contra GLM (T025-T027)
                     ↓
         Cierre (T028-T031)
```

**US1 es independiente**: se despliega y sirve sin las otras dos.

**US3 antes que US2** no es un capricho de orden: construir el envío antes que
el candado deja una ventana donde el agente puede mandar algo que no debía, y
esa ventana es justo el riesgo que motiva la spec.

## En paralelo

Dentro de la fase 3: T006 y T012 a la vez (servidor y pantalla no se tocan).
Dentro de la fase 4: T015 y T016 se escriben juntos.
T014, T016 y T024 son pruebas en archivos distintos: siempre en paralelo.

## Estrategia de entrega

1. **Primera entrega útil**: fases 1 a 3. El operador sube el archivo y lo
   manda a mano. Resuelve el pedido de Jerovia más lento, sin riesgo nuevo.
2. **Segunda**: fases 4 a 6. El agente lo manda solo, con el candado medido.
3. **Cierre**: fase 7.

Si hay que parar, se para después de la primera. No deja nada roto.

## Recuento

| Fase | Tareas |
|---|---|
| Setup | 1 |
| Foundational | 4 |
| US1 · cargar | 9 |
| US3 · candado | 3 |
| US2 · enviar | 7 |
| Examen | 3 |
| Cierre | 4 |
| **Total** | **31** |
