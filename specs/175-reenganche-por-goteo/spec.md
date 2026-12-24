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
