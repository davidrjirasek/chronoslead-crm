# 178 — Filtro «Mías» en la bandeja

## El pedido

Los vendedores de Blulory, el 28-dic-2026: cada uno quiere llegar rápido a
las conversaciones que tomó. Hoy, para encontrar las suyas, recorren la
bandeja entera leyendo el rótulo verde «La tomó Fulano» renglón por renglón.

## Lo que YA existía

- **«La tomo yo»** (119): la conversación guarda quién la tomó
  (`conversation.taken_by`, `taken_by_name`, `taken_at`) y la lista pinta el
  rótulo «La tomó X».
- Los filtros de la bandeja: «Todas», «No leídas» y, si hay, «Anuncios»
  (018), cada uno con su contador.
- La página de la bandeja ya resuelve la sesión del que mira
  (`getSessionOrNull()`) para decidir si enseña «Eliminar» (026).

Faltaba una sola cosa: el DTO decía quién la tomó **solo por nombre**, y con
el nombre no se puede filtrar —dos personas pueden llamarse igual, y el nombre
guardado es el de aquel momento (es historia, 119)—.

## Lo que se cambia

- `ConversationDto.tomadaPor` lleva además `id` (el `taken_by`). Lo demás
  queda igual; `null` sigue significando «nadie todavía».
- La página pasa `session.userId` a `InboxClient`, y este a
  `ConversationList` (`currentUserId`, opcional).
- En la lista, un filtro **«Mías»** —al lado de «Todas» y «No leídas», antes
  de «Anuncios»— con las conversaciones cuyo `tomadaPor.id` es el del
  usuario. La regla vive en `esMia()` (`src/components/inbox/helpers.ts`).
- **Se muestra siempre que se sepa quién mira, aunque cuente 0.** Al revés
  que «Anuncios», que se esconde en 0: acá el cero dice algo («todavía no
  tomaste ninguna») y es la única forma de enterarse de que el filtro
  existe. Sin sesión resuelta no se pinta.
- Mismo patrón visual que los otros botones. Se combina con la bandeja por
  canal y la etapa igual que ellos: cuenta **dentro** de la bandeja elegida.

## Dónde

| Qué | Archivo |
|---|---|
| DTO | `src/lib/types.ts` |
| Serialización | `src/server/inbox/queries.ts` (`serializeConversation`) |
| Regla «es mía» | `src/components/inbox/helpers.ts` (`esMia`) |
| Botón y filtro | `src/components/inbox/conversation-list.tsx` |
| Quién mira | `src/app/(app)/inbox/page.tsx` → `src/components/inbox/inbox-client.tsx` |

## Cómo se comprueba

- Unitario (`tests/unit/filtro-mias.test.ts`): el DTO viaja con el id; sin
  tomar sigue null; `esMia` deja solo las del usuario actual, compara por id
  y no por nombre, y sin usuario nada es de nadie; la lista filtra con
  `esMia`, muestra el botón con contador 0 y el usuario llega desde la
  sesión de la página.
- **Pendiente de verificación humana** en vivo: entrar como dos vendedores
  distintos en Blulory, que cada uno tome una conversación, y comprobar que
  «Mías» cuenta 1 para cada uno y muestra solo la suya.

---

## Ampliación (28-dic-2026): «Tomadas por», el selector por asesor del gerente

### El pedido

El gerente comercial de Blulory, el mismo día: «Mías» le sirve al vendedor,
pero él necesita ver las conversaciones de **cada** vendedor para saber
cuántas tomó cada uno. Hoy, para contarlas, recorre la bandeja leyendo el
rótulo «La tomó Fulano» renglón por renglón —el mismo problema que tenían los
vendedores, multiplicado por el equipo—.

### Lo que se cambia

- La página ya decide con `canConfigure(session?.role)` si se enseña
  «Eliminar» (026). Esa misma respuesta viaja ahora también como
  `puedeFiltrarPorAsesor` a `InboxClient` → `ConversationList`. Solo quien
  administra (propietario o administrador) lo ve; el vendedor sigue teniendo
  «Mías» y le alcanza.
- En la lista, un selector **«Tomadas por»** en la misma barra y con el mismo
  control y patrón visual que el de etapa («Toda etapa»). Opción por defecto
  «Tomadas por: todas»; luego **cada persona** que aparezca en `tomadaPor` de
  las conversaciones cargadas, únicas por id, ordenadas por nombre y con su
  contador entre paréntesis: «Kevin Leguizamon (7)». Al elegir una, la lista
  deja solo las que esa persona tomó.
- **Compone igual que la etapa**: filtra *antes* de contar, así que los
  botones «Todas» / «No leídas» / «Mías» / «Anuncios» y las bandejas por
  canal cuentan dentro del asesor elegido.
- Si nadie ha tomado nada, el selector no se pinta (no hay a quién elegir).
  Cuando `puedeFiltrarPorAsesor` es falso, no se pinta ni se calcula la lista.
- La lógica pura vive en `helpers.ts`, para probarla sin React:
  `asesoresDe(conversaciones)` → `{ id, nombre, count }[]` (ignora `tomadaPor`
  null o sin id; si la misma persona aparece con dos nombres porque se
  renombró, gana el de la toma más reciente) y `tomadaPorAsesor(c, id)`
  (por id, nunca por nombre, como `esMia`).

### Dónde

| Qué | Archivo |
|---|---|
| Quién puede | `src/app/(app)/inbox/page.tsx` (`administra`) → `src/components/inbox/inbox-client.tsx` (`puedeFiltrarPorAsesor`) |
| Lista de asesores y filtrado | `src/components/inbox/helpers.ts` (`asesoresDe`, `tomadaPorAsesor`) |
| Selector | `src/components/inbox/conversation-list.tsx` |

### Cómo se comprueba

- Unitario (`tests/unit/filtro-mias.test.ts`): `asesoresDe` da una entrada por
  persona con su contador, ordena por nombre, ignora null y sin id, y se queda
  con el nombre más reciente; `tomadaPorAsesor` filtra por id y los contadores
  coinciden con lo que deja el filtro; por regex sobre el fuente, el selector
  solo se pinta bajo `puedeFiltrarPorAsesor`, filtra antes de contar como la
  etapa, cada opción lleva «nombre (contador)», y el permiso llega desde la
  página por el cliente.
- **Pendiente de verificación humana** en vivo: Lucas (gerente) entra en
  Blulory, elige «Kevin» en «Tomadas por» y ve solo las de Kevin, con el
  contador entre paréntesis igual al número de filas que quedan. Un vendedor
  entra y no ve el selector.
