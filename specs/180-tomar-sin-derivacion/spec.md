# 180 — Tomar una conversación sin que nadie la haya derivado

**Estado:** implementada el 30-dic-2026, pendiente de despliegue.
**Origen:** el dueño, por pedido de los vendedores de Blulory.

## Qué pasaba

«La tomo yo» (119) solo aparecía cuando Blu había derivado la conversación.
Pero los vendedores de Blulory miran la bandeja como vigías e intervienen
cuando hace falta, sin derivación. Esa intervención no quedaba firmada: la
conversación no aparecía en «Mías» ni en «Tomadas por» (178), y el gerente no
veía que alguien la había atendido.

## Qué hace ahora

1. **El botón está siempre** que nadie tenga la conversación. Con derivación
   pendiente sigue en rojo («Esta conversación espera a una persona»); sin
   derivación, en un bloque neutro («Nadie la tomó todavía»).
2. **Escribir desde el CRM la toma.** `POST /api/conversations/{id}/messages`
   llama, después de enviar, a `tomarSiNadieLaTiene(org, conv, userId)`
   (`src/server/inbox/tomar.ts`): si `takenBy` está vacío, firma la
   conversación con quien escribió y publica `conversation.updated` para que
   la bandeja lo refleje. Si ya la tiene otra persona, no se la quita. Un
   fallo al firmar nunca hace fallar el envío.
3. `nombreDeUsuario` pasa a ese módulo y la ruta PATCH lo importa de ahí: un
   solo lugar que decide con qué nombre se firma (siempre el de la sesión).

No cambia nada del agente: tomar una conversación no apaga la IA (119), y el
silencio por respuesta humana sigue rigiéndose por la 112.

## Pruebas

`tests/unit/tomar-sin-derivacion.test.ts` (sobre el fuente, como los
vecinos). Pendiente de verificación humana en Blulory: un vendedor contesta
desde el CRM una conversación sin derivar → aparece «La tomó <nombre>» en el
panel y la conversación entra en «Mías»; otro vendedor que escriba después
no se la quita.
