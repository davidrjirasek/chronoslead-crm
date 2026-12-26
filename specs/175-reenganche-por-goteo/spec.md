# 175 — Reenganche por goteo

## El caso

Auditando Resultados de Cerritos el 24-dic-2026 apareció: **«en silencio más
de una semana: 1000»**. Mil tratos abiertos donde la familia no escribe hace
siete días o más.

## Lo que mostró medirlo

No son mil oportunidades. Son dos cosas distintas mezcladas:

| Etapa | Total | En frío |
|---|---|---|
| Nuevo | 644 | **635** |
| En conversación | 57 | 52 |
| Interesado | 366 | **298** |
| Inscripto | 1 | 1 |

Los **635 de «Nuevo»** escribieron una vez —casi todos desde un anuncio— y
nunca volvieron. Eso no es un lead enfriado, es ruido: el producto crea un
trato por conversación.

Los **298 de «Interesado»** son el hallazgo. A esa etapa el agente los movió
porque nombraron un producto o preguntaron precio, requisitos o cómo
inscribirse. Son familias con interés real que se enfriaron.

## Lo que YA existía (y por poco construyo de nuevo)

El dueño lo señaló antes de que empezara: **Contactos ya tiene el avioncito**
«Escribir primero (con plantilla)», que manda una plantilla aprobada al
contacto (`POST /api/contacts/:id/start-conversation`), y **ya filtra por
etapa del embudo**. Cerritos ya tiene `reenganche_generico` aprobada.

O sea: enviar ya se podía y segmentar por etapa también. **Lo único que
faltaba era ver a quiénes.**

## Lo que se cambia

Un filtro en Contactos: **«En silencio +7 días»** (`?silencio=7` en la API).

- El silencio se mide por la última vez que habló **el cliente**, igual que en
  el bloque de higiene. Mandarle tres seguimientos a alguien no lo vuelve
  activo, y contarlo así escondería justo a quien hay que recuperar.
- **Se excluye a quien ya recibió una plantilla nuestra en los últimos 30
  días.** Sin eso la misma persona reaparece mañana —enviarle no la hace
  hablar— y terminaríamos insistiéndole a quien ya nos ignoró.
- Se combina con el filtro de etapa, que es como se separan los 298 de los
  635.

No hizo falta columna nueva: «ya le escribimos» se deduce de los mensajes.
Se había empezado una columna `lead.reengagedAt` y **se revirtió** al ver que
el dato ya estaba.

## Por qué NO hay botón de «mandar a todos»

Mandar cientos de plantillas a gente que no habla hace días es el patrón que
Meta castiga: si unos pocos bloquean o reportan, baja la calificación del
número y lo pueden limitar. **Ese número es por donde Cerritos recibe todas
sus admisiones**, y perderlo en temporada cuesta mucho más que lo que se
recupera.

El goteo es a propósito: se ve la lista, se escribe de a uno, se mira qué
pasa. Empezar por 30 o 40 —los que se enfriaron hace poco, no los de hace un
mes— y ampliar solo si responde bien.

**Quién contesta:** el agente. En Cerritos responde el 98 % en 11 segundos y
solo el 3 % termina en una persona. No hace falta que haya alguien esperando;
esa objeción, que se planteó primero, era infundada.

## Cómo se comprueba

- Unitario sobre la regla: entra quien no habla hace más de una semana; no
  entra quien escribió ayer; quien nunca escribió se mide desde que se creó
  la conversación; no entra quien ya recibió plantilla este mes; sí quien la
  recibió hace más de un mes; y nuestros envíos NO sacan a nadie del silencio.
- En vivo: con 15 conversaciones frías y una ya contactada, el filtro devuelve
  14. En pantalla, combinado con «Interesado», deja la lista de trabajo con su
  avioncito en cada fila.

---

## Lo que sigue: desaguar los que nunca volvieron (decidido 24-dic)

El dueño: «no quiero que se me acumule ahí. Todo tiene que poder procesarse
para que los datos sean reales».

Hoy 635 leads viven en «Nuevo» sin haber vuelto nunca, y ensucian el embudo:
«40 % pasan de Nuevo a En conversación» se calcula sobre un denominador lleno
de fantasmas, así que no sirve para comparar un anuncio contra otro.

**Las piezas ya existen:** «Nunca contestó» es un motivo de pérdida del
producto, y los movimientos de etapa admiten `sistema` como autor. La regla
«a PERDIDO nunca por tu cuenta» es una instrucción **al agente**, y es
correcta: no puede juzgar en medio de una charla. Un barrido que constata
«escribió una vez hace 40 días y no volvió» no es un juicio, es un hecho.

**El criterio acordado.** Se da por perdido como «Nunca contestó» cuando se
cumplen las cuatro:

1. Sigue en la **primera etapa**: nunca avanzó.
2. El cliente no escribe hace **más de 30 días**.
3. Mandó **un solo mensaje** en toda su vida.
4. **Ya se intentó reenganchar**, o pasaron los 30 días sin intentarlo.

El punto 4 manda: primero se recupera, después se descarta. Tirar a alguien
que nunca intentamos recuperar sería perder plata por prolijidad.

**Confirmación manual la primera vez.** Se muestra la lista —«estos 635
cumplen»— y una persona aprieta el botón. Son 635 tratos: si el criterio
tiene un error, un barrido silencioso borra del tablero gente que valía y
nadie se entera hasta que falta. Cuando el criterio demuestre que acierta,
pasa a correr solo, semanal, como el repaso de la 174.

**Van a Perdido con motivo «Nunca contestó»**, no a una etapa nueva: el motivo
ya los separa en el informe de pérdidas. Se evaluó crear «No calificado» y se
descartó — una etapa más es una columna más que mantener para distinguir algo
que el motivo ya distingue.

**Resuelto el 24-dic, y lo planteó el dueño:** «si es porque nunca contestó,
en perdido va a inflar el número. No es un perdido porque no le gustó la
oferta, sino probablemente un curioso más».

Tiene razón, y por eso la separación **no se hace con una etapa nueva**. El
producto clasifica por TIPO de etapa, no por nombre: un «No calificado» de
tipo perdido inflaría los mismos indicadores. Mover la etiqueta no mueve el
número.

La separación va donde se lee el número, y toca tres lugares —uno grave:

1. **«Tratos perdidos»** saltaría de 0 a 635.
2. **La tasa de cierre** es ganados ÷ (ganados + perdidos). Hoy marca 100 %;
   con los 635 adentro caería a 0,2 %. Esa sí es una mentira redonda: esa
   gente nunca estuvo en juego. **Es el indicador que más se daña y el que
   más se mira.**
3. **El informe de motivos** quedaría dominado por «Nunca contestó» y taparía
   los que sí informan: precio, se fue con otro, sin presupuesto.

**Decisión:** van a Perdido con motivo «Nunca contestó» —el dato es correcto,
no van a comprar— y el informe los aparta:

- «Tratos perdidos» cuenta solo pérdidas reales (precio, no es perfil, sin
  presupuesto, eligió otro, otro).
- La **tasa de cierre los excluye**.
- Un indicador propio al lado, con su nombre («Curiosos» / «Nunca
  arrancaron»), para verlos sin que contaminen nada.

## El informe, arreglado (26-dic). HECHO

Antes de desaguar nada, el informe aprendió a distinguirlos. Ese orden es a
propósito: si se desagua primero, el tablero de Cerritos diría por unas horas
que la tasa de cierre es 0,2 % y que perdieron 635 tratos.

- `clasificarCierres()` separa `descartados` (motivo «nunca contestó») de
  `lost`. La **tasa de cierre** sale de `won / (won + lost)`, así que los
  descartados quedan fuera por construcción.
- `motivosDePerdida()` tampoco los lista: dominarían la tabla y taparían los
  motivos que sí dicen qué corregir.
- En pantalla, un indicador propio **«Curiosos»**, que solo aparece si hay
  alguno: *nunca contestaron · no cuentan como pérdida*. Y «Tratos perdidos»
  ahora aclara *evaluaron y dijeron que no*.

**Una pérdida SIN motivo registrado sigue contando como pérdida.** Suponer que
es un curioso escondería pérdidas reales que alguien no se tomó el trabajo de
explicar.

Probado en vivo con 9 curiosos y 1 pérdida por precio: «Tratos perdidos» marca
1, «Curiosos» 9, la tasa de cierre se calcula sobre 1 trato y no sobre 10, y
el informe de motivos solo lista «Le pareció caro».

## El desagüe (26-dic). HECHO

En Pipeline, **«Limpiar los que nunca arrancaron»**. Abre la lista, dice
cuántos son y a dónde van, y recién entonces hay un botón.

**El criterio final son tres condiciones**, no cuatro. La cuarta que se habló
—«solo si ya se intentó reengancharlos»— venía con un «o pasaron los 30 días»
que no excluía a nadie; y aplicada sola, nunca se descartaría nada mientras
nadie reenganche. En su lugar **cada fila dice si se le escribió o no**, y el
diálogo avisa «a N nunca se les escribió para recuperarlos» antes de
confirmar. La intención se cumple donde se decide, no en un filtro que no
filtraba.

1. Sigue en la **primera etapa abierta**.
2. Mandó **un solo mensaje** en toda su vida. Con dos ya hubo conversación.
3. Ese mensaje es de hace **más de 30 días**.

Y no se tocan los archivados ni los que nunca escribieron nada —un contacto
cargado a mano no se descarta solo—.

**Dos cuidados que no se ven:**

- El POST **revalida el criterio** y solo mueve lo que todavía lo cumple: si
  alguien contestó entre que se dibujó la lista y se apretó el botón, no se lo
  lleva puesto. El resultado lo dice («N quedaron donde estaban porque
  contestaron mientras mirabas»).
- Cada lead va en su propio intento: con cientos, que uno falle no deja el
  trabajo a medias.

**No le reporta nada a Meta.** `reportStageChange` solo emite para la etapa
ganada o la marcada como «lead calificado»; una perdida no dispara nada.
Comprobado leyendo el código antes de construir, no después.

Probado en vivo de punta a punta: 4 candidatos detectados, movidos con autor
`sistema` y motivo «nunca contestó», y el tablero de Resultados los muestra
como **Curiosos (13)** sin tocar **Tratos perdidos (1)** ni la tasa de cierre,
que se sigue calculando sobre 1 trato.
