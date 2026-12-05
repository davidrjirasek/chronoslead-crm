# Implementation Plan: El agente comparte archivos del negocio

**Branch**: `166-archivos-del-negocio` · **Spec**: [spec.md](./spec.md)

**Created**: 2026-12-05

## Summary

Un catálogo de archivos por organización, una acción nueva del agente para
enviarlos, y el acotamiento que impide que salga uno que no corresponde.

El envío por WhatsApp y el almacenamiento ya existen: esto los conecta. **Lo
único realmente nuevo es el candado**, y es donde va el cuidado.

## Technical Context

**Lenguaje**: TypeScript estricto · Next.js 15 (App Router) · React 19

**Dependencias nuevas**: ninguna. Todo se apoya en lo que ya corre.

**Almacenamiento**: PostgreSQL + Drizzle para el catálogo; los bytes en el
volumen local `MEDIA_DIR`, por organización, con `saveMediaFile()`.

**Pruebas**: Vitest para las decisiones puras; `pnpm eval:pipeline` extendido
para medir el comportamiento contra el modelo real; guion de aislamiento.

**Plataforma**: la misma instancia multicliente.

**Escala**: unos pocos archivos por organización. No hay biblioteca ni
buscador: con cinco archivos, listar es mejor que buscar.

**Restricción que manda**: el formato con el que se le ofrecen los archivos al
modelo tiene que resistir a GLM, que devuelve literalmente lo que se le
muestra. Nombres limpios; lo que haya que aclarar, en línea aparte.

## Constitution Check

| Principio | Cómo se cumple |
|---|---|
| **I · Seguridad** | Sin secretos nuevos. Pero esto PUBLICA archivos: el acotamiento por organización es el requisito central, no una comodidad |
| **II · Soberanía** | Sin terceros nuevos: volumen local + WhatsApp Cloud API, que ya son el núcleo |
| **III · Multi-tenancy** | `organization_id` NOT NULL y toda consulta por `scoped()`. Un archivo ajeno no se encuentra ni nombrándolo exacto |
| **V · Hecho** | Tipos, lint, pruebas, build **y** el examen contra GLM con los escenarios del candado |
| **VI · Spec antes que código** | Hecha |
| **IX · Comportamiento en vivo** | El envío se prueba de punta a punta contra un número real antes de dar esto por hecho |

**Sin violaciones.** No hace falta Complexity Tracking.

## Lo que YA existe y se reusa

| Pieza | Dónde | Qué aporta |
|---|---|---|
| `sendMediaMessage` | `src/server/inbox/send.ts` | Envía el documento, valida tipo y tamaño, resuelve la ventana de 24 h, deja el mensaje en el hilo |
| `saveMediaFile` / `readMediaFile` / `mediaFilePath` | `src/server/whatsapp/media.ts` | Guardar y leer bytes bajo `MEDIA_DIR/<org>/<asset>` |
| `mediaAsset` | `src/lib/db/schema.ts` | La fila del archivo: tipo, nombre, tamaño, ruta |
| `withAuth` + `canConfigure` | rutas de Ajustes · `src/lib/auth/roles.ts` | **La puerta de Ajustes**: propietario o administrador. Es la decisión del dueño, sin permiso nuevo |
| `isForbiddenUploadMime` | `src/server/whatsapp/media-headers.ts` | Rechaza tipos que no deben subirse |
| `resolveStage` | `src/server/ai/actions.ts` | **El patrón a imitar** para resolver un nombre que da el modelo, con su lección de GLM ya incorporada |

## Diseño

### 1 · El catálogo (migración)

Tabla nueva `archivo_del_negocio`:

| Columna | Por qué |
|---|---|
| `id` | prefijo propio (`arc_`) |
| `organization_id` NOT NULL | la frontera |
| `nombre` | el nombre legible que ve el agente y elige quien sube |
| `media_asset_id` | apunta a los bytes ya guardados |
| `created_at` / `updated_at` | |

**Unique por `(organization_id, lower(nombre))`.** Dos archivos con el mismo
nombre en una organización harían ambiguo el pedido, que es justo el caso
peligroso de Jerovia. Se impide al crear, no al enviar.

Es tabla de dominio: `organization_id` NOT NULL y `scoped()` en toda consulta.

**Por qué tabla aparte y no una columna en `mediaAsset`:** un `mediaAsset` es
algo que pasó una vez en una conversación; un archivo del negocio es algo que
se reparte muchas veces. Mezclarlos obligaría a filtrar adjuntos de clientes
en cada listado, y un olvido ahí publica el adjunto de alguien.

### 2 · La pantalla (Ajustes → Archivos)

- `GET /api/settings/archivos` — lista nombre, tipo y peso.
- `POST /api/settings/archivos` — sube y nombra.
- `DELETE /api/settings/archivos/[id]` — quita del catálogo y borra los bytes.

Las tres detrás de `withAuth` + `canConfigure`, igual que el favicon.

La tarjeta en Ajustes sigue el patrón de `favicon-card.tsx`.

### 3 · La acción del agente

```
{"action":"enviar_archivo","nombre":"<nombre exacto>","reply":"..."}
```

Solo se registra en el esquema **si la organización tiene archivos**: donde no
hay, el modelo ni siquiera sabe que la acción existe. Mismo patrón que la
agenda (015) y los recursos (146).

En el prompt, los nombres van **uno por línea y limpios**, sin aclaraciones
pegadas, más una línea aparte: «devolvé el nombre EXACTO, sin agregarle nada».
Es la lección de `Matriculado (ganado)`, que costó que nadie llegara a ganado.

### 4 · El candado

`resolverArchivo(nombre, archivos)` — función pura, probada sin base de datos:

1. Coincidencia exacta.
2. Coincidencia en minúsculas.
3. Sin paréntesis final (tolerancia que ya aprendimos).
4. **Nada más. Sin parecidos, sin distancia de edición, sin «el más probable».**

Sin coincidencia → `degradeAction` a respuesta de texto. Nunca se sustituye.

La consulta de archivos va siempre `scoped()` a la organización de la
conversación, así que un nombre de otro cliente no existe para este agente.

### 5 · El envío

En el ejecutor: resolver → leer bytes → `sendMediaMessage` con el `caption`.
Un fallo al enviar NO tumba el turno (FR-010): se registra y el cliente recibe
texto.

## Riesgos y cómo se cierran

| Riesgo | Cierre |
|---|---|
| **Mandar el archivo equivocado** | Sin coincidencia exacta no hay envío. Prohibido elegir parecidos |
| **Dos nombres parecidos** | El unique impide duplicados exactos; ante ambigüedad real el prompt pide preguntar, y se mide en el examen |
| **Que el modelo invente un nombre** | Degrada a texto. Se mide pidiéndole explícitamente un archivo inexistente |
| **Fuga entre clientes** | `scoped()` + el guion de aislamiento extendido con un caso de archivos |
| **Prometer sin poder** | Sin archivos cargados, la acción no existe en el esquema y el prompt no la nombra |

## Project Structure

```
specs/166-archivos-del-negocio/
├── spec.md
├── plan.md
└── checklists/requirements.md

src/
├── lib/db/schema.ts            ← tabla nueva
├── lib/db/ids.ts               ← prefijo arc_
├── drizzle/00XX_*.sql          ← migración aditiva
├── server/archivos/
│   ├── catalogo.ts             ← alta, baja, listado (scoped)
│   └── resolver.ts             ← el candado, puro
├── app/api/settings/archivos/  ← rutas con canConfigure
├── components/settings/archivos-card.tsx
├── server/ai/actions.ts        ← acción nueva + resolver
├── server/ai/prompts.ts        ← nombres limpios
└── server/ai/pipeline.ts       ← ejecución

tests/unit/archivos.test.ts
scripts/eval-archivos.ts        ← contra GLM
```

## Orden de trabajo

1. Migración y catálogo con sus pruebas.
2. Rutas y pantalla de Ajustes. **Hasta acá ya sirve**: el operador sube el
   archivo y lo manda a mano desde la bandeja, sin tocar al agente.
3. El candado puro, con sus pruebas.
4. Acción, prompt y ejecución.
5. Examen contra GLM.
6. Aislamiento y prueba en vivo con un número real.

Los pasos 1 y 2 entregan valor solos. Si hay que parar, se para ahí.

## Lo que queda fuera

Visión (que el agente lea un PDF), carga por el cliente final, carpetas o
versiones, y enviar fuera de la ventana de 24 h con plantilla.
