# 179 — Marcar como perdido desde la bandeja pide el motivo

**Estado:** implementada el 28-dic-2026, pendiente de despliegue.
**Origen:** los vendedores de Blulory, en reunión con el gerente comercial.

## Qué pasaba

En el panel de la conversación (Bandeja → ficha del contacto → «Etapa del
pipeline»), tocar la etapa de perdidos marcaba el punto y al segundo lo
devolvía, sin pregunta ni error. En el tablero, en cambio, aparecía el
diálogo de motivo y el movimiento salía bien. Para marcar un perdido había
que ir al pipeline y buscar la tarjeta en la primera columna, entre cientos.

Causa: `PATCH /api/pipeline/leads/{id}` exige `lossReason` para una etapa
`kind: "lost"` y responde 422 `loss_reason_required` (spec 019). El tablero
abre `LossReasonDialog` antes de mover; el panel mandaba el cambio sin motivo,
el servidor lo rechazaba y el refresco en vivo restauraba la etapa anterior.
El panel además ignoraba la respuesta (`.catch(() => null)`), así que no
había mensaje.

## Qué hace ahora

`moveToStage` en `src/components/inbox/contact-panel.tsx` mira el `kind` de
la etapa destino: si es `lost` y no viene motivo, abre el mismo
`LossReasonDialog` del tablero (nombre del contacto, motivo, nota) y recién
al confirmar manda `lossReason` y `lossNote` junto con el cambio. Cancelar
no mueve nada. Las demás etapas siguen igual.

## Pruebas

`tests/unit/perdido-desde-la-bandeja.test.ts` (sobre el fuente, como los
tests vecinos): importa el mismo diálogo, chequea el `kind` antes del
`fetch`, y manda los campos con los nombres de la API. Pendiente de
verificación humana: en Blulory, abrir una conversación, tocar «Perdido»,
elegir motivo, y ver la tarjeta en la columna de perdidos del tablero.
