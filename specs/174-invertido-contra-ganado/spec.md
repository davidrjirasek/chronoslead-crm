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

## Decisiones del dueño, ya tomadas (23-dic)

**1 · Qué es «ganado».** En Cerritos, **la inscripción**: al inscribirse paga
la matrícula, y ahí queda inscrito. El recorrido es entrevista preadmisional →
al día siguiente le avisan que puede inscribirse → formulario web y pago, que
es proceso interno de ellos.

**Y no es igual para todos.** Cada cliente define lo suyo: para Jerovia o
Blulory «ganado» es otra cosa. Esto NO puede quedar como una constante en el
código: va configurado por organización, con su rótulo y su momento. Si no, el
mismo tablero significa cosas distintas en cada cliente y nadie puede
comparar.

**2 · Quién carga la inversión.** Alguien del equipo de la agencia —Sara, que
es la trafficker, o el dueño— y **también** alguien del equipo del cliente, si
ese cliente pauta por su cuenta. O sea: cualquier usuario habilitado.

**Acá hay que separar dos cosas que no son la misma**, y lo destrabó la propia
pregunta del dueño («si no cargó, no va a estar su nombre»):

- **Quién cargó cada fila**: sale solo de la sesión, nadie lo elige. Es
  histórico.
- **Quién es el RESPONSABLE de cargar**: se elige una vez, en Ajustes, de la
  lista de usuarios habilitados. **Es lo único que permite recordarle a
  alguien que NO cargó** — si no hay fila, no hay nombre de dónde deducirlo.

Sin el responsable designado, el recordatorio del punto 3 no tiene a quién
escribirle.

**3 · Cómo se recuerda.** Por **WhatsApp**, al responsable designado, además
del cartel en Resultados. El cartel solo se puede ignorar.

## Lo que se descubrió al mirar Resultados (23-dic)

El dueño preguntó dónde se ven los agendamientos. **Existen**: Resultados →
sección «El agente» → «Citas del periodo», con citas, realizadas, no
llegaron, canceladas y asistencia.

Pero mirando Cerritos a 30 días aparece el verdadero problema:

| | |
|---|---|
| Citas | 34 |
| **Sin desenlace todavía** | **24** |
| Realizadas | 0 |
| No llegaron | 0 |
| Asistencia | — |

**Nadie cierra el círculo.** El dato existe, la pantalla existe, y está vacía
porque después de la entrevista nadie vuelve a marcar qué pasó. Por eso la
asistencia no se puede calcular — y por eso tampoco se podría calcular el
retorno, aunque cargáramos la inversión mañana.

Dos consecuencias para esta spec:

- **El botón «¿Se inscribió?» no es una comodidad, es el cimiento.** Sin
  desenlace de la cita no hay ni asistencia ni ventas atribuibles.
- **Las citas tienen que salir de la sección del agente.** Hoy se presentan
  como «qué tal viene el agente»; son un escalón del embudo de la plata —
  conversación → agendado → asistió → inscrito— y ahí es donde el dueño las
  fue a buscar y no las encontró.

## Lo construido hasta ahora

**Paso 1 · Las citas sin desenlace, todas juntas (23-dic).** HECHO.

Lo que faltaba NO era poder marcarlas: el cajón de la cita tiene «Asistió» y
«No asistió» desde la 015, y hasta avisa «la hora ya pasó». Lo que faltaba era
**verlas**. Había que cazarlas una por una en el calendario, y con 24
pendientes nadie lo hace.

Ahora, arriba de Citas, un aviso plegado dice cuántas hay; al desplegarlo
están todas con sus dos botones en la misma fila. Se cierra una entrevista por
clic, sin abrir nada.

- `listPendingOutcome()` en `src/server/agenda/queries.ts` — mira el FINAL de
  la cita, no su comienzo: una de 11:20 a 11:50 no está pendiente a las 11:30.
- `GET /api/bookings?pendientes=1` — aparte del rango a propósito: lo que hay
  que cerrar no vive en el mes que se está mirando.
- `src/components/bookings/pendientes-panel.tsx` — plegado de entrada, para no
  tapar el calendario, que es a lo que la gente entra.

Probado en vivo con seis citas vencidas sembradas: el aviso aparece solo, dice
cuántas son, marcar una la saca de la lista, y tras recargar sigue cerrada.

**Paso 2 · «¿Cómo terminó?», el puente a la plata (23-dic).** HECHO.

Una entrevista no termina en «asistió»: termina en venta o no. Ahora la fila
hace las DOS preguntas, una después de la otra, sin salir del panel. Al marcar
«Asistió», la misma fila pregunta cómo terminó y ofrece el monto.

**El botón lleva el nombre que cada negocio le puso a su etapa ganada.** No
hizo falta configuración nueva: el Pipeline ya es personalizable y cada
organización ya nombra su etapa. Lo que faltaba era usar ese nombre fuera del
tablero (`etapaGanadaDe()` en `src/server/leads/etapa-ganada.ts`). Eso cumple
el pedido del dueño —cada cliente con su sentido, no una constante— sin
agregar una pantalla de ajustes.

Se reusa `PATCH /api/pipeline/leads/:id`, que mueve de etapa y guarda el monto
en UN update: capturar la venta no puede dejar un estado a medias si el
segundo viaje falla.

**Una trampa que costó un rato:** al marcar «Asistió», la pantalla recargaba
la lista de pendientes y la fila desaparecía justo cuando tenía que hacer la
segunda pregunta. El panel ya NO pasa por `act()`; refresca el calendario pero
no su propia lista, y las filas resueltas se ocultan en memoria.

**Pendiente de producto, no de código:** Cerritos tiene su etapa ganada
llamada **«Cliente»**, el nombre por defecto. Para un colegio debería decir
«Matriculado» o «Inscripto» — se cambia en el Pipeline en diez segundos y
mejora este botón, el tablero y los avisos de una sola vez.

**Paso 3 · La carga de inversión (23-dic).** HECHO.

En **Ajustes → Anuncios**, debajo de lo de conversiones: desde, hasta (vacío =
sigue corriendo), monto y para qué campaña. La tabla muestra cada carga con
**quién la hizo**, que sale de la sesión y nadie elige.

Y aparte, el **responsable**: se elige una vez de la lista del equipo. Es lo
único que permite recordarle a alguien que NO cargó —sin fila no hay nombre
que deducir— y es la pieza que necesita el recordatorio del paso 4. «Nadie: no
recordar» es una opción legítima y es el valor por defecto.

- `ad_spend` + `organization.ad_spend_owner_id` (migración `0043`).
- `src/server/ads/inversion.ts` — el cruce de periodos es por solapamiento, no
  por pertenencia: una pauta del 1 al 31 cuenta cuando se miran «los últimos 7
  días». No se prorratea por días: daría un número más fino y menos
  comprobable a mano.
- Monedas distintas **no se suman**: se cuentan aparte para que el tablero
  pueda avisar en vez de mostrar un total que no significa nada.
- `GET/POST/PUT/DELETE /api/settings/inversion`.

Probado en vivo: cargar, ver la fila con «cargó David», elegir responsable y
que siga elegido tras recargar.

**Nota de acople:** la pantalla Ajustes → Anuncios solo existe con la bandera
`ATRIBUCION`. Los tres clientes con campaña activa la tienen encendida, así
que no estorba hoy; si algún día un cliente pauta sin atribución, la sección
de inversión habría que sacarla de esa pantalla.

**Paso 4 · Los dos recordatorios por WhatsApp (24-dic).** HECHO, a la espera
de que Meta apruebe la plantilla.

Un barrido por reloj, cada hora, que casi siempre no hace nada. Dos avisos a
dos personas distintas:

- **Citas sin cerrar** → al número de avisos del negocio (Samantha en
  Cerritos). «5 entrevistas ya pasaron y siguen sin desenlace cargado.»
- **Inversión sin cargar** → al responsable designado, a su WhatsApp. «1
  conversación llegó por anuncio este mes y 2026-12 todavía no tiene
  inversión cargada.»

Tres reglas que los hacen creíbles:

1. **Solo si corresponde.** Sin citas vencidas o sin tráfico de anuncio no se
   manda nada. Comprobado midiendo: con todo al día, cero mensajes y cero
   marcas.
2. **Una vez por semana**, por cliente y por tipo. La marca va antes del
   envío y la unicidad la impone la base (`repaso_enviado`), igual que la 142.
3. **Si el envío falla, la marca se suelta** y se reintenta a la hora. Perder
   el aviso por toda la semana es peor que mandarlo dos veces — esto apareció
   probando, cuando el mock estaba caído y la marca quedó puesta igual.

**Faltan DOS plantillas aprobadas por cliente.** La primera versión usaba una
sola, genérica («quedó algo sin cargar»), y el dueño la frenó el 24-dic: un
aviso vago se ignora, y entonces el día que importa tampoco se lee. Quien
pauta y quien atiende tienen trabajos distintos, y el texto fijo tiene que
decirle a cada uno qué hacer y dónde.

`repaso_inversion_pendiente` (UTILITY, español):

```
Hola {{1}}: este mes {{2}} y la inversión en pauta todavía no está cargada.

Sin ese dato, Resultados no puede calcular el retorno. Se carga en
Ajustes → Anuncios de ChronosLead.
```

`repaso_citas_sin_cerrar` (UTILITY, español):

```
Hola {{1}}: {{2}} sin cerrar en ChronosLead.

Entrá a Citas y marcá si la persona asistió y cómo terminó. Con eso
Resultados puede medir la asistencia y lo que dejó la pauta.
```

Si una está aprobada y la otra no, **la aprobada igual sale**: se decide por
tipo, no todo o nada. Comprobado dejando una en «pendiente».

El cuerpo no empieza ni termina en variable (Meta lo rechaza) y el valor va
en UNA línea. Las variables son cláusulas —«quedaron 5 entrevistas», «llegó 1
conversación por anuncio»— para que el singular y el plural salgan bien
dentro de la frase fija.

Probado en vivo con el mock de WhatsApp: los dos mensajes salieron, cada uno
a quien le toca, la segunda vuelta no duplicó, y con todo al día no se mandó
nada.

**Paso 5 · El tablero (24-dic).** HECHO.

Arriba de todo en Resultados, antes de Ventas, porque es la pregunta con la
que se entra a esa pantalla: **Invertido · Ganado · Retorno**.

Va calculado DENTRO de `salesBlock` y no en su propio endpoint, para que no
pueda contradecir a lo ganado: los dos números salen de la misma cohorte y del
mismo rango.

Y la regla que da confianza, que es la mitad que importa: **si falta algo, el
retorno no se muestra como un dato**. Aparece un aviso que dice qué falta y
dónde taparlo —cargar la inversión en Ajustes → Anuncios, ponerle monto a las
ventas que no lo tienen, o que hay inversión en otra moneda que no se puede
sumar—. Se acumulan todas las causas, no solo la primera.

Probado en vivo con los dos casos: sin inversión cargada avisa y no inventa;
con todo completo muestra «14.0×» sobre Gs. 1.000.000 invertidos y
14.000.000 ganados.

**Lo que sigue:** sacar las citas de la sección del agente y ponerlas en el
embudo de la plata, que es donde el dueño las fue a buscar.

## Cómo se comprueba

- Unitario: el retorno con inversión faltante NO devuelve un número, devuelve
  el hueco; con ventas sin monto, avisa cuántas.
- Unitario: el recordatorio del trafficker no se dispara si no hubo tráfico de
  anuncio en el periodo.
- En vivo: cargar una inversión en Cerritos, marcar una inscripción desde una
  cita pasada y ver los tres números moverse.
