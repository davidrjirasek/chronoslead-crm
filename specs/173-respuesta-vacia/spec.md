# 173 — Una respuesta que no dice nada no se manda

## El caso

Blulory, 23 de diciembre de 2026. Conversación con Javi:

```
Javi:  ¡Hola! Me gustaría conseguir más información sobre esto.
Blu:   ¡Hola! Soy Blu, de Blulory Asunción. Con gusto te paso la info del
       modelo del anuncio. ¿Qué te interesa saber…?
Javi:  Precio
Blu:   ...
```

Marcado como generado por IA. Después tuvo que entrar Florencia, del área de
ventas, a contestar a mano.

Pasó **una sola vez** en 438 conversaciones. No es frecuente; es barato de
tapar y caro de dejar abierto, porque quien pregunta un precio y recibe tres
puntos no vuelve a preguntar, y nadie se entera de que hay que atenderlo.

## Por qué pasa

Dos cosas, y la segunda es la que importa.

1. **El prompt usaba `"..."` como marcador.** En la lista de acciones, el
   ejemplo era literalmente `{"action":"reply","text":"..."}`. Los demás
   campos ya usaban marcadores descriptivos (`"<nombre exacto de etapa>"`);
   los de texto eran los únicos con puntos. Un modelo chico copia el
   marcador — y el de todas las cuentas es GLM.

2. **Nada miraba lo que salía.** `deliverReply()` enviaba a WhatsApp lo que
   viniera en `text`, fuese lo que fuese. El marcador fue el disparador de
   este caso, pero el agujero lo abre cualquier hipo del modelo.

## Qué se cambia

**A · Marcadores descriptivos.** Los 15 `"..."` de las acciones del agente
pasan a `"<tu respuesta>"`, `"<frase de entrada>"`, `"<tu confirmación>"`,
según el campo. Queda sin tocar el del juez del Laboratorio: no va a un
cliente.

**B · La red, en `deliverReply()`.** Una respuesta que al quitarle espacios y
signos no deja nada **no se envía**, y la conversación **pasa a una persona**.
Escalar y no descartar en silencio: sin eso, el cliente se queda esperando y
el equipo no se entera. Es lo que terminó haciendo una vendedora a mano.

Un emoji **sí** es una respuesta: «👍» contesta. Bloquearlo mandaría a
atención humana una respuesta legítima.

## Qué NO se cambia

- No se reintenta el turno. Un segundo intento con el mismo contexto puede
  devolver lo mismo y duplica el gasto; la persona resuelve seguro.
- No se toca el camino del motor de agenda, que compone sus propios textos y
  nunca manda vacío. Pasa por el mismo guardián porque es gratis.

## Cómo se comprueba

Unitario sobre `esRespuestaUtil`, con el caso real: «...», «…», vacío, solo
signos, y del otro lado «Sí», «Gs. 5.300.000» y un emoji suelto.
