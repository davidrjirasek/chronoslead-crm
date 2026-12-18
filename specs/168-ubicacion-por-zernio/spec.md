# 168 — La ubicación que manda el cliente por WhatsApp (Zernio)

**Estado:** implementada el 18-dic-2026, pendiente de despliegue.
**Origen:** un administrador de Blulory, por intermedio del dueño: «cuando
envían su ubicación por WhatsApp, en el CRM no aparece y hay que abrir el
WhatsApp Business del teléfono para verla».

## Qué pasaba

Por la Cloud API directa la ubicación entra bien (spec 008: `media_asset`
de tipo `location`, con la tarjeta y el enlace al mapa en la bandeja). Por
Zernio, no: Zernio no la entrega como adjunto sino en
`message.metadata.location` (`name`, `address`, `latitude`, `longitude`) y
con un texto «📍 Nombre del lugar». El normalizador de WhatsApp por Zernio
nunca miraba `metadata`, así que la ubicación entraba como texto con un pin
(sin mapa), como «mensaje no soportado» (spec 158) o no entraba.

Forma real, leída del inbox de Zernio el 18-dic (conversación de Blulory):

```json
"message": "📍 Chusco's Hotel y Spa de Mascotas",
"metadata": { "source": "whatsapp_business_app",
  "location": { "name": "Chusco's Hotel y Spa de Mascotas",
    "address": "Capitán Aveiro 127, Mariano Roque Alonso, 2040, Central, PY",
    "latitude": -25.21243038, "longitude": -57.52417187 } }
```

## Qué hace ahora

- `ubicacionDe(evt, text)` en `src/server/whatsapp/zernio-ingest.ts`: si hay
  `metadata.location` con coordenadas, o el texto es «📍 …», el mensaje entra
  con `type: "location"`, sin texto, y un adjunto `{ kind: "location",
  location }`. La ubicación manda sobre el marcador de no soportado.
- `mediaDeZernio` la convierte en un `media_asset` de tipo `location` ya
  disponible (no hay nada que descargar), con la ubicación como `payload`:
  la misma forma que produce la Cloud API, así que la bandeja la dibuja con
  la tarjeta existente (nombre, dirección, «abrir mapa»).
- Vale para el entrante y para el eco (la que manda el dueño desde el
  teléfono). Sin coordenadas (solo el «📍 Nombre»), entra igual con el nombre
  y sin enlace al mapa.
- Instagram y Messenger no cambian: sus adjuntos siguen siendo binarios
  (`AdjuntoBinarioDeZernio`).

## Lo que no hace

- El agente sigue viendo «una ubicación» (spec 112), sin el nombre ni la
  dirección. Si hace falta que Blu responda «¿esa es la dirección de
  entrega?», es otra spec: hay que pasarle el `payload` al historial.

## Pruebas

`tests/unit/whatsapp-por-zernio.test.ts` (168): con texto y metadata, con el
marcador, sin texto, solo con el pin, texto normal con otra metadata, el eco,
y `mediaDeZernio`. Verificación en vivo: pendiente de que un cliente de
Blulory mande una ubicación después del despliegue.
