# 172 — «¿Puede ser otro día?» y el agente repite el mismo

## El caso

Dos conversaciones de Colegio Cerritos, en plena temporada de inscripciones.

**Lau, 14-dic.** El agente ofrece tres horarios del martes 15. La madre
responde *«Puede ser otro día de la semana?»*. El agente vuelve a ofrecer
**martes 15, 14:10 · 15:30 · 16:10**. Ella insiste; el agente repite el martes
15 por tercera vez.

**Laura, 17-dic.** *«Dime las fechas q tienen disponibles»*. El agente contesta
*«Te comparto **todas** las fechas y horarios disponibles»* y lista
**martes 22, 10:00 · 10:40 · 11:20** — un solo día. Esa semana el colegio
atendía martes, miércoles y jueves.

Las dos conversaciones terminaron en atención humana.

## Por qué pasa

Tres causas encadenadas, ninguna en el modelo:

1. **El menú de tres siempre sale de un día.** `spreadByDay` reparte hasta 12
   huecos tomando 3 por día, pero `offerSlots` muestra los **primeros tres**
   del reparto (`SHOWN = 3`, `perDay = 3`). Si el primer día tiene tres libres
   —lo normal—, los tres que ve la familia son de ese día. El reparto por días
   existe y se tira a la basura en la última línea.

2. **No hay forma de pedir otro día.** `offer_slots` acepta `reply` y
   `resource`, nada más. Y el prompt instruye el bucle: *«Si el cliente pide
   otro, vuelve a ofrecer con offer_slots»* — que recalcula lo mismo y repite.

3. **La capacidad ya existía, desconectada.** `armarHuecos` acepta una fecha y
   distingue `available` / `closed` / `full` / `past` / `beyond_horizon`. Se
   escribió por este mismo fallo con Nea en septiembre de 2026 (el comentario
   en `spread.ts` lo cuenta). La usa solo `/api/bot/availability`; el agente
   incluido nunca pasó por ahí.

Y el *«todas las fechas»* lo escribió el modelo: el motor pega la lista, la
frase de entrada la redacta él, y nada le prohibía afirmar que estaba completa.

## Qué se cambia

**A · El menú cubre días distintos.** De los huecos repartidos se elige uno por
día antes de repetir día. Con agenda en martes, miércoles y jueves, el primer
mensaje ofrece los tres. Si solo hay un día con huecos, se muestran tres de ese
día, como antes.

**B · `offer_slots` acepta `date` y `desde`.** `date` para un día concreto
(«¿tienen el miércoles?»), `desde` para correr la ventana («la próxima
semana»). Ambas en `YYYY-MM-DD`, y el motor pasa por `armarHuecos`, así que un
día cerrado, lleno, pasado o fuera del horizonte se responde con la verdad en
vez de repetir la misma lista.

Para que el modelo pueda calcular una fecha hay que decirle **qué día es hoy**
en la zona del negocio: hasta ahora el prompt no lo decía.

**C · Reglas de prompt.** Si el cliente pide otro día, va `date` o `desde`, no
una llamada pelada. Y queda prohibido afirmar que la lista es completa: son
algunos horarios, no todos.

**D · El motor cierra invitando.** Cuando quedan más días disponibles de los
que se muestran, el motor agrega *«Si ninguno te sirve, decime qué día te queda
mejor»*. Lo escribe el motor, no el modelo, porque es una afirmación sobre la
agenda real.

## Qué NO se cambia

- El modelo sigue **sin redactar horarios**: pide ofrecer y el motor pega las
  etiquetas reales. Esa garantía del 015 no se toca.
- `book_slot` sigue aceptando solo un instante que el sistema ofreció en esta
  conversación.
- Una consulta por un día concreto que no encuentra nada **no borra la oferta
  vigente**: quien preguntó por el sábado y oyó «ese día no abrimos» conserva
  el viernes que ya le habían dado. Es la misma regla que ya aplica
  `/api/bot/availability`.

## Cómo se comprueba

- Unitario sobre la elección del menú: con tres días disponibles salen tres
  días distintos; con uno solo, tres horas de ese día; con dos, no se pierde
  ninguno de los dos.
- Unitario sobre los estados de `date`: cerrado, lleno, pasado y fuera de
  horizonte dan textos distintos y ninguno repite la lista anterior.
- En vivo: pedir horarios, pedir «otro día» y comprobar que la segunda
  respuesta NO es igual a la primera.
