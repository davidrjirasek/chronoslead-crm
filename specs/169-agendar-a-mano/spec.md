# Feature Specification: Agendar una cita a mano

**Feature Branch**: `169-agendar-a-mano`

**Created**: 2026-12-18

**Status**: Draft

**Input**: Samantha Cler, de Colegio Cerritos, le preguntó al dueño el 18-dic
cómo carga una cita a mano. No se puede: la pantalla de Citas solo deja
bloquear horarios.

**Carril**: acotado. La API ya acepta una cita con contacto
(`POST /api/bookings` con `kind: "session"`); falta la pantalla. No hay tabla
nueva, ni migración, ni endpoint nuevo.

## Contexto

Hoy una cita nace de una sola forma: la familia elige un horario en la
conversación y el agente la agenda. Si la persona llama por teléfono, se
presenta en la puerta o escribe a otro número, **no hay forma de cargarla**.

Lo que hay en Citas es «Bloquear horario», y tocar un hueco vacío abre ese
mismo diálogo. Quien busca agendar encuentra un bloqueo, que es otra cosa:
tapa el horario pero no tiene contacto, no avisa a nadie, no manda
recordatorio y no cuenta en Resultados.

Que falte la pantalla y no la capacidad se nota en los datos: en Cerritos hay
dos citas con `source: "manual"` —Ana Ibarra y Fernando Benítez— que entraron
por una importación desde Google Calendar, no por el panel.

**El rodeo que usa el equipo hoy** es bloquear el horario y escribir el nombre
en el motivo: «Entrevista · familia Ramírez, 0981 123456». Funciona para que
nadie más tome ese hueco y falla en todo lo demás.

## User Scenarios & Testing *(mandatory)*

### Historia 1 — Samantha carga una cita que llegó por teléfono (prioridad P1)

Llama una mamá y pide la entrevista para el martes a las 09:20. Samantha abre
**Citas**, toca el hueco de ese día y esa hora, y la pantalla le pregunta qué
quiere hacer ahí. Elige **Agendar cita**, busca el contacto por nombre o por
teléfono, lo elige y confirma. La cita queda igual que cualquier otra: le
llega el aviso a quien corresponde, sale el recordatorio una hora antes y
cuenta en Resultados.

**Prueba en vivo**: cargar una cita a mano, ver que aparece en el calendario,
que el aviso sale a los destinatarios de esa agenda y que figura en Citas con
origen manual.

### Historia 2 — El contacto todavía no existe (prioridad P1)

La mamá que llamó nunca escribió por WhatsApp, así que no está en Contactos.
Desde el mismo diálogo, Samantha escribe el nombre y el teléfono y **lo crea
sin salir de la pantalla**. Sin esto, la historia 1 falla en el caso más
común: quien llama por teléfono justamente no escribió nunca.

### Historia 3 — Bloquear sigue estando a un toque (prioridad P1)

El equipo bloquea feriados y actos seguido —catorce bloqueos cargados en
Cerritos—. Esa acción **no se vuelve más larga**: el botón de la barra sigue
igual, y en el diálogo del hueco «Bloquear horario» está al lado de
«Agendar cita».

### Historia 4 — Elegir con quién, cuando hay varias agendas (prioridad P2)

En una cuenta con agenda por persona, el diálogo deja elegir de quién es la
cita. Si hay una sola, no se pregunta nada. Sin esto, una cita cargada a mano
en Cerritos no sabría si es de la agenda de admisiones y el aviso saldría
incompleto.

### Historia 5 — El horario ocupado se avisa, no se pisa (prioridad P2)

Si el hueco ya está tomado o cae fuera del horario de atención, el sistema lo
dice con todas las letras y no guarda. La comprobación ya existe del lado del
servidor; acá solo hay que mostrar el motivo.

## Requirements *(mandatory)*

- **FR-001**: Se puede crear una cita con contacto desde Citas, indicando día,
  hora y —si la cuenta tiene varias agendas— de quién es.
- **FR-002**: La duración sale de la configuración de la agenda
  (`slotMinutes`), igual que una cita agendada por el agente. No se pregunta.
- **FR-003**: El contacto se busca por nombre o teléfono entre los que ya
  existen, y se puede crear uno nuevo desde el mismo diálogo.
- **FR-004**: La cita creada a mano dispara **los mismos avisos** que
  cualquier otra: el aviso al equipo al agendar y el recordatorio una hora
  antes.
- **FR-005**: El día y la hora son los del **negocio**, no los del navegador
  de quien carga. Ya mordió una vez en el bloqueo y se arregló ahí mismo
  (`blockStartUtc`).
- **FR-006**: Un horario ocupado, fuera de atención o pasado se rechaza con el
  motivo a la vista. No se inventa un hueco.
- **FR-007**: Queda registrada como `source: "manual"`, para poder distinguir
  en Resultados lo que agendó el agente de lo que cargó una persona.
- **FR-008**: Quien atiende (`member`) puede cargar citas. Es su trabajo
  diario; no hace falta ser administrador.

## Edge cases

- **Contacto sin teléfono** (llegó por Instagram con BSUID): se puede agendar
  igual. El teléfono es un atributo opcional del contacto, no su identidad.
- **Dos personas cargan el mismo hueco a la vez**: gana la primera; la segunda
  ve «ese horario ya está ocupado».
- **Cuenta sin agenda encendida**: la pantalla de Citas no existe, así que no
  hay nada que hacer.
- **Conversación de prueba del Laboratorio**: no se ofrece como contacto.

## Lo que esta spec NO hace

- **No agenda por el cliente.** Esto es para que lo cargue una persona del
  equipo, no un formulario público.
- **No manda confirmación a la familia.** Quien la cargó habló con ella por
  teléfono; mandarle un mensaje automático sería repetir lo ya dicho. El
  recordatorio de una hora antes sí sale, como siempre.
- **No toca el bloqueo**, salvo por el lugar desde donde se abre.

## Dónde toca

| Qué | Dónde |
|---|---|
| El diálogo nuevo | `src/components/bookings/cita-dialog.tsx` |
| Elegir entre agendar y bloquear | `src/components/bookings/bookings-client.tsx` |
| El botón de la barra | `src/components/bookings/calendar-toolbar.tsx` |
| La parte sin pantalla (armar y validar el cuerpo) | `src/lib/bookings/cita-manual.ts` + sus pruebas |
| Lo que ya existe y no se toca | `POST /api/bookings`, `createBooking`, `avisoDelTurnoDeAgenda` |
