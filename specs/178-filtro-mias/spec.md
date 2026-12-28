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
