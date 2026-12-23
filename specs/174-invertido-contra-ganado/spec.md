# 174 — Invertido contra ganado, y que nadie se olvide de cargarlo

## Lo que pidió el dueño (23-dic-2026)

> «Lo que más le importa a los empresarios es cuánta plata invirtió y cuánta
> plata ganó.»

Tres cosas, en sus palabras:

1. Un lugar donde **quien pauta** cargue cuánto se está invirtiendo en Meta y
   cuándo arrancó la campaña.
2. Un lugar donde, después de la entrevista, **quien atiende** marque que ese
   cliente se inscribió o que se cerró la venta.
3. Que las dos cosas se vean juntas en Resultados — y que el sistema
   **recuerde cargarlas**, para que no dependa de que alguien se acuerde.

Urgente para **Colegio Cerritos, Jerovia Ediciones y Blulory**, que son los
que tienen campaña activa. Después, para todos.

## Qué ya existe (antes de construir nada)

| Pieza | Dónde | Estado |
|---|---|---|
| Monto y moneda de cada trato | `lead.amount_cents`, `lead.currency` | **existe** |
| Etapa Ganado y desenlaces | `src/server/analytics/sales.ts` | **existe** |
| Ganado del periodo, ticket promedio, embudo, motivos de pérdida | `salesBlock()` | **existe** |
| Cuántos tratos no tienen monto cargado | `salesBlock()`, `withoutAmount` | **existe** |
| De qué anuncio vino cada conversación | specs 016/018/158 | **existe** |
| Conteos por origen y por anuncio | `src/server/analytics/ads.ts` | **existe** |
| Trabajo disparado por reloj | spec 142, `resumeRecordatorios()` | **existe** |
| Ajustes → Anuncios | `src/app/(app)/settings/ads` | **existe** |
| **La inversión** | — | **NO existe** |

Lo último no es un olvido: la **spec 019 (D1-D2) la dejó fuera a propósito**,
porque el gasto pedía la API de Marketing de Meta y el producto no quería esa
dependencia. El comentario sigue en `ads.ts`. Esta spec no la contradice: trae
el dato **a mano**, sin terceros, y deja el conector para después.

Conclusión del inventario: **la mitad de lo que pide ya está construida.** Lo
que falta es la inversión, el atajo para marcar lo ganado, y los recordatorios.

## El diseño

### A · Dónde se carga la inversión

En **Ajustes → Anuncios**, que ya existe y es donde vive lo de pauta. Una
tabla simple: *desde*, *hasta* (vacío = sigue corriendo), *monto*, *moneda*.

**Por periodo, no por campaña.** La pregunta que el dueño quiere responder es
«invertí X este mes, gané Y». Cargar campaña por campaña multiplica el trabajo
del trafficker y solo hace falta para el retorno **por anuncio** — que se puede
agregar después sin romper nada, porque la atribución por anuncio ya está.
Empezar por lo simple y crecer; al revés no se puede.

### B · Dónde se marca lo ganado

**Ya se puede**: mover el lead a Ganado y ponerle el monto. Lo que falta es el
atajo **donde la persona está parada**. Hoy, después de una entrevista, hay que
ir al Pipeline y buscar a esa familia — y por eso no se hace.

Propuesta: en una cita ya pasada, un botón **«¿Se inscribió?»** que mueva el
lead a Ganado y pida el monto en el mismo paso. La cita ya conoce al contacto;
el salto a buscarlo es el que se pierde.

### C · Los recordatorios

Sobre el barrido por reloj que ya existe (spec 142), **una vez por semana**:

1. **A quien pauta** — «este mes entraron N conversaciones por anuncio y no hay
   inversión cargada». Solo si de verdad hay tráfico de anuncio: recordar algo
   que no corresponde enseña a ignorar los avisos.
2. **A quien recibe las derivaciones** (Samantha en Cerritos) — «hubo N
   entrevistas hace más de una semana y sus fichas siguen sin desenlace: ¿se
   inscribieron?».

Por dónde: el **aviso de WhatsApp al número de avisos**, que ya existe y ya se
usa para citas y derivaciones. Y además un **cartel en Resultados**, que es
donde uno va a mirar los números y donde el hueco se nota.

### D · El tablero

Arriba de Resultados, tres números del periodo elegido: **Invertido ·
Ganado · Retorno**.

Con una regla que no se negocia: **si falta inversión cargada, o hay ventas sin
monto, el retorno no se muestra como si fuera un dato.** Se muestra el hueco y
qué falta para taparlo. Un retorno calculado sobre datos incompletos es peor que
no mostrarlo: se toman decisiones de plata con él.

## Lo que NO haría ahora

**Tirar el gasto automáticamente de la API de Marketing de Meta.** Se puede —el
dato existe del lado de Meta— pero es un conector de terceros: va detrás de una
bandera y apagado por defecto (ADR-001), y necesita permiso `ads_read` sobre la
cuenta publicitaria **de cada cliente**, que hoy la app no pide. Es la fase 2,
y no bloquea nada: el número cargado a mano responde la pregunta del dueño hoy
mismo. Cuando el conector exista, reemplaza la carga manual sin cambiar el
tablero.

## Decisiones que son del dueño

1. **¿Inversión por periodo o por campaña?** Mi recomendación: por periodo
   ahora. Por campaña habilita retorno por anuncio, pero carga al trafficker.
2. **¿Quién la carga: la agencia o el cliente?** Cambia qué rol ve la pantalla.
3. **¿El recordatorio va por WhatsApp, o alcanza el cartel en Resultados?** El
   de WhatsApp llega seguro y molesta; el cartel no molesta y se puede ignorar.
4. **¿Qué cuenta como «ganado» en un colegio?** ¿La inscripción firmada, o la
   primera cuota cobrada? ¿Y el monto es el plan anual o solo la matrícula?
   Esto define TODOS los números: sin acordarlo, cada cliente carga distinto y
   la comparación entre clientes no significa nada. **Es la decisión que más
   pesa y la que hay que tomar primero.**

## Cómo se comprueba

- Unitario: el retorno con inversión faltante NO devuelve un número, devuelve
  el hueco; con ventas sin monto, avisa cuántas.
- Unitario: el recordatorio del trafficker no se dispara si no hubo tráfico de
  anuncio en el periodo.
- En vivo: cargar una inversión en Cerritos, marcar una inscripción desde una
  cita pasada y ver los tres números moverse.
