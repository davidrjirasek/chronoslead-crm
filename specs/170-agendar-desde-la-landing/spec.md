# Feature Specification: Agendar desde la landing, sin login

**Feature Branch**: `170-agendar-desde-la-landing`

**Created**: 2026-12-18

**Status**: Draft

**Input**: pedido de Samantha Cler (Colegio Cerritos) al dueño el 18-dic. La
landing de Admisiones 2027 ya está replicada en el servidor de la agencia; lo
que falta es el pop-up que tenían en Go High Level: advertencia, calendario,
formulario y confirmación.

**Carril**: acotado. Suma una página pública y su acción; **no** suma motor.
Los huecos, la reserva, los avisos y el recordatorio ya existen y se reusan tal
cual.

## Contexto

La familia que entra a la landing hoy no tiene cómo agendar: el único camino es
escribir por WhatsApp y conversar con el agente. El pop-up que había en Go High
Level hacía cuatro cosas, en este orden:

1. Avisaba que **el alumno postulante debe estar presente**, con una tilde
   obligatoria antes de seguir.
2. Abría un **calendario visual** con los horarios libres.
3. Pedía los datos: nombre, apellido, teléfono, nombre del alumno, grado/curso
   y plan de interés.
4. Confirmaba —«tu cita fue agendada»— y avisaba a quien correspondía.

**Lo que NO hay que construir, y es la mitad del valor.** En GHL hubo que armar
un flujo para que el formulario y el agente no agendaran encima del otro: eran
dos calendarios. Acá la página pública escribe en **la misma agenda** que usa
el agente, así que superponerse es imposible. No hay sincronización que
mantener.

**El patrón ya existe en este repo.** La spec 107 hizo exactamente esta forma
para la landing de ChronosLead: una acción pública, con tope de intentos, que
entra al CRM *por la misma puerta que un mensaje de WhatsApp* —
`getOrCreateContactByIdentity` + `createLeadForContact`—. La diferencia es de
dónde sale la organización: allá, de una variable; acá, **del Host**, porque la
página vive en `colegio-cerritos.chronoslead.com` y el tenant ya se resuelve
solo.

**La pregunta del grado NO vuelve.** El pop-up viejo separaba «hasta 3.º» de
«desde 4.º» porque había dos agendas. El 15-dic eso se unificó: una sola agenda
para todos los grados. El grado se sigue pidiendo en el formulario, pero como
**dato del alumno**, no como bifurcación.

## User Scenarios & Testing *(mandatory)*

### Historia 1 — Una mamá agenda a las once de la noche (prioridad P1)

Entra a la landing, aprieta «Agendar entrevista», lee la advertencia, marca la
tilde y ve los días con horarios libres. Elige el martes a las 09:20, completa
sus datos y los del hijo, y confirma. La pantalla le dice el día y la hora. Al
otro día nadie tuvo que hacer nada: la cita ya está en la agenda.

**Prueba en vivo**: agendar desde la página pública y ver la cita en Citas, con
el contacto creado, el aviso al equipo y el recordatorio programado.

### Historia 2 — No puede avanzar sin aceptar que el alumno viene (prioridad P1)

Sin la tilde, el botón no habilita. Es el motivo por el que el pop-up existe:
el colegio no puede hacer la entrevista si el alumno no está, y una entrevista
perdida cuesta más que un formulario más largo.

### Historia 3 — Dos personas eligen el mismo hueco (prioridad P1)

La segunda recibe «ese horario acaba de ocuparse» y el calendario se refresca
con los que quedan. El calendario que vio puede tener minutos de antigüedad;
**quien decide es el servidor al guardar**, no la pantalla.

### Historia 4 — La familia ya existe en el CRM (prioridad P2)

Escribió por WhatsApp hace un mes. Al agendar con el mismo teléfono **no se
crea un contacto nuevo**: se reusa el que está, con su historial, y la cita
queda en su ficha. Es la deduplicación por identidad que ya hace la bandeja.

### Historia 5 — Alguien intenta llenar la agenda (prioridad P1)

Una superficie pública sin tope es un buzón de spam. Hay límite por IP y por
teléfono; pasado el tope, la página responde que no pudo y no agenda. Los
turnos de un colegio son un recurso escaso: treinta por semana.

### Historia 6 — El pop-up adentro de la landing (prioridad P2)

La landing abre la página en una ventanita, sin que la familia salga del sitio.
Hoy la app no manda `X-Frame-Options` ni `frame-ancestors`, así que incrustar
funciona. **Cuando eso se cierre** —y hay que cerrarlo, porque hoy el panel con
sesión abierta se puede incrustar en cualquier lado—, esta página queda como
excepción explícita.

## Requirements *(mandatory)*

- **FR-001**: Página pública en el subdominio del cliente, **sin login**, con
  los cuatro pasos: advertencia + tilde, calendario, formulario, confirmación.
- **FR-002**: La organización sale del **Host**. Una dirección que no
  corresponde a ninguna cuenta muestra la pantalla de siempre.
- **FR-003**: Los huecos salen de `computeAvailability`, los mismos que ofrece
  el agente. Lo tomado, bloqueado o fuera de horario no aparece.
- **FR-004**: La reserva usa `createSessionBooking`, de modo que dispara **los
  mismos avisos** —al equipo al agendar, recordatorio a la familia una hora
  antes— y cuenta en Resultados.
- **FR-005**: El contacto entra por `getOrCreateContactByIdentity` y su lead
  por `createLeadForContact`: mismo camino que un mensaje de WhatsApp, con la
  misma deduplicación.
- **FR-006**: Grado/curso, plan de interés y nombre del alumno se guardan en la
  **ficha del contacto** (`upsertFicha`), no sueltos en una nota.
- **FR-007**: Tope de intentos por IP y por teléfono (`checkRateLimit`), igual
  que el formulario de leads y el cuestionario.
- **FR-008**: La tilde de presencia del alumno es **obligatoria** y se valida
  también en el servidor. Una casilla que solo se comprueba en la pantalla no
  se comprueba.
- **FR-009**: El teléfono se pide con código de país y se limpia antes de
  guardar, como en la 169.
- **FR-010**: Si el hueco se ocupó entre que se mostró y se confirmó, se
  responde con el motivo y la lista nueva. Nunca se pisa una cita.
- **FR-011**: La cita queda marcada con un origen propio —no `manual`, que es
  «la cargó alguien del equipo»— para poder medir en Resultados cuántas entran
  por la landing.

## Edge cases

- **Sin horarios libres** (hoy, después del 28 de enero): la página lo dice y
  ofrece escribir por WhatsApp, en vez de un calendario vacío sin salida.
- **Teléfono sin código de país**: se rechaza con el motivo, no se asume
  Paraguay. Asumir mal produce un número silenciosamente equivocado.
- **La cuenta no tiene agenda encendida**: la página no existe (404).
- **Cuenta suspendida**: no agenda. El servicio se retira, los datos no.
- **Doble envío por doble clic**: no crea dos citas.

## Lo que esta spec NO hace

- **No manda confirmación por WhatsApp.** Escribirle primero a alguien pide una
  plantilla aprobada; el recordatorio de una hora antes ya sale solo y alcanza.
  Si después se quiere, es otra plantilla y otra decisión.
- **No reprograma ni cancela desde la landing.** Para eso está el WhatsApp del
  colegio; dar ese poder a una página pública abre a que cualquiera con el
  enlace mueva citas ajenas.
- **No pide correo.** El pop-up viejo tampoco lo pedía.
- **No cobra ni reserva cupo.** Un turno de entrevista no es un cupo en el
  colegio, y el conocimiento ya lo aclara.

## Dónde toca

| Qué | Dónde |
|---|---|
| La página pública | `src/app/(public)/agendar/` |
| La acción | una acción `"use server"` al lado, con `checkRateLimit` |
| El tenant | `currentTenantOrg()` — ya resuelve por Host |
| Los huecos | `computeAvailability` (`src/server/agenda/availability.ts`) |
| La reserva y los avisos | `createSessionBooking` (`src/server/agenda/service.ts`) |
| Contacto, lead y ficha | `getOrCreateContactByIdentity` · `createLeadForContact` · `upsertFicha` |
| El patrón a copiar | `src/app/(public)/actions.ts` y `lead-form.tsx` (spec 107) |
