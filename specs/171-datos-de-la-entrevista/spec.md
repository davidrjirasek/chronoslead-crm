# Feature Specification: Los datos de la entrevista, donde se los necesita

**Feature Branch**: `171-datos-de-la-entrevista`

**Created**: 2026-12-22

**Status**: Draft

**Input**: audio de Samantha Cler (Colegio Cerritos) al dueño, 22-dic-2026:
«Te viene para la entrevista y vos no sabés todavía ni qué grado es, ni su
nombre completo, ni el nombre del niño, nada, porque te pone *Yoli*. Y tenés
que entrar a la plataforma, ir a leer todo el chat para buscar dónde dice su
nombre, el grado que le interesa. ¿Será que se puede tener un resumen de la
entrevista antes de que llegue?»

**Carril**: completo. Toca tres superficies —lo que el agente guarda, lo que
el aviso lleva y lo que la pantalla muestra— y necesita una plantilla nueva
aprobada por Meta.

## Contexto

Se midió sobre tres entrevistas reales de Cerritos el 22-dic:

| Cita | Nombre que llega | Datos del alumno en la ficha |
|---|---|---|
| 30-dic, **por la landing** | Mila Aldana | Eligio Isaac Martinez Aldana · 7.º Grado · plan a definir |
| 23-dic, **por el agente** | Cintia Gonzalez CP | vacío |
| 23-dic, **por el agente** | Liliana Armoa Cuenca | vacío |

Son **tres agujeros distintos**, y arreglar uno solo no se nota:

1. **El agente no guarda lo que pregunta.** Pide nombre y apellido del
   encargado, nombre del alumno, grado y plan —la familia los contesta— y todo
   queda como texto suelto en la conversación. Su única acción para anotar es
   `update_lead`, una nota libre, y ni esa usa. La ficha del contacto
   (`upsertFicha`) existe desde hace meses y el agente no la escribe: la usan
   el cerebro externo y el formulario de la landing.
2. **El nombre del contacto es el del perfil de WhatsApp.** «Yoli». Cuando la
   familia dice cómo se llama, nadie lo corrige.
3. **El aviso al equipo no lleva nada de eso.** Es la plantilla
   `cita_agendada_equipo`: «Hola {{1}}: se agendó una cita con {{2}} para el
   {{3}}. Su teléfono es {{4}}». Cuatro huecos, ninguno para el alumno ni el
   grado.

**La landing ya resolvió el primero para su camino** (spec 170): pide los
datos y los guarda en la ficha. Esta spec lleva eso mismo al camino del
agente, que es por donde entra la mayoría.

**Lo que NO se puede copiar de Go High Level.** El ejemplo que trajo el dueño
es un **correo** con encabezado, secciones y colores. Nosotros avisamos por
WhatsApp, y una plantilla de Meta tiene los huecos fijos y **sus valores no
admiten saltos de línea ni tabulaciones**. El resumen va en una línea, con
separadores. Correo es un tercero y hoy el núcleo no lo tiene; si alguna vez
entra, es como conector opcional (ADR-001), no como pieza de esto.

## User Scenarios & Testing *(mandatory)*

### Historia 1 — El aviso trae el resumen (prioridad P1)

Se agenda una entrevista. A Cristian, Lea y Samantha les llega:

> Entrevista del martes 23 a las 09:20. **Encargado:** Jorge Pscherer ·
> **Alumno:** Eugenia Pscherer · **1.º Año BTI** · Plan Full. Tel: +595 981 730753

Con eso alcanza para recibir a la familia sin abrir nada.

**Prueba en vivo**: agendar desde el agente y desde la landing, y que en los
dos casos el aviso llegue con el resumen completo.

### Historia 2 — El agente guarda lo que la familia le dice (prioridad P1)

La mamá escribe «Natalia Cáceres, 0994413423, alumno Renato Cardozo,
Preescolar, Plan Full». El agente **lo guarda en la ficha** y, si el contacto
todavía se llama «Yoli», le pone el nombre real.

Sin esto, la historia 1 solo funciona para quien entró por la landing — que
hoy es la minoría.

**Prueba**: una conversación de prueba en el Laboratorio deja la ficha
cargada; el nombre del contacto queda con el nombre real y no con el del
perfil.

### Historia 3 — La cita muestra sus datos en el panel (prioridad P1)

Al abrir la cita en **Citas**, se ven el encargado, el alumno, el grado y el
plan. Hoy hay que abrir la conversación y leerla entera, que es la queja
textual de Samantha.

### Historia 4 — Lo que falta se nota, y no inventa (prioridad P2)

Si la familia nunca dijo el grado, el resumen dice **«grado: sin indicar»** en
vez de omitirlo en silencio. Quien lee el aviso tiene que poder distinguir
«no lo preguntamos» de «no lo sabemos».

### Historia 5 — Los clientes que no son colegios (prioridad P2)

Jerovia no tiene alumnos ni grados; ZA Climatización tampoco. El resumen se
arma con **lo que cada negocio tenga en la ficha**, sin campos cableados. Una
ficha vacía produce el aviso de siempre, sin resumen y sin hueco raro.

## Requirements *(mandatory)*

- **FR-001**: El agente puede **escribir la ficha del contacto** con pares
  campo/valor, por una acción nueva, y puede **corregir el nombre** del
  contacto cuando la persona lo dice.
- **FR-002**: El nombre solo se pisa cuando la persona lo dice de verdad.
  Nunca se inventa a partir del texto suelto, y el del perfil de WhatsApp se
  conserva aparte, como hasta hoy.
- **FR-003**: El aviso de cita al equipo suma **una variable**: un resumen de
  una línea armado desde la ficha, con separadores « · ».
- **FR-004**: Ese resumen **nunca** lleva saltos de línea, tabulaciones ni más
  de tres espacios seguidos: Meta rechaza el envío y el equipo se queda sin
  aviso. Va con tope de largo.
- **FR-005**: Plantilla nueva (`cita_agendada_equipo_resumen` y su variante
  con enlace), creada y aprobada en Meta **por cliente**. Mientras no esté
  aprobada, se sigue usando la de hoy: el aviso nunca deja de salir por
  esperar una plantilla.
- **FR-006**: La ficha se muestra en el panel de la cita, en Citas.
- **FR-007**: Los campos del resumen **no se cablean**: salen de la ficha, en
  el orden en que el negocio los cargó. Un cliente sin ficha no cambia en nada.
- **FR-008**: Las conversaciones del Laboratorio siguen sin disparar avisos.

## Edge cases

- **Ficha vacía** → aviso de siempre, sin resumen.
- **Un campo larguísimo** (alguien pega un párrafo) → se recorta con «…».
- **Plantilla sin aprobar en ese cliente** → se cae a la actual, y queda
  registrado por qué.
- **Dos hijos del mismo encargado** → son dos entrevistas; cada una con su
  ficha. La ficha es del contacto, así que la segunda pisa a la primera:
  **queda anotado como límite conocido**, no se resuelve acá.
- **El agente entiende mal el nombre** → se corrige a mano en Contactos, como
  hoy.

## Lo que esta spec NO hace

- **No manda correos.** Es lo que hacía Go High Level y lo que permitía ese
  diseño; acá el canal es WhatsApp. Si entra correo, es otro trabajo.
- **No cambia el recordatorio a la familia.** Solo el aviso al equipo.
- **No agrega campos fijos de colegio** al producto. Grado y plan son de la
  ficha de Cerritos, no del modelo.

## Dónde toca

| Qué | Dónde |
|---|---|
| La acción nueva del agente | `src/server/ai/actions.ts` + ejecución en `src/server/ai/pipeline.ts` |
| Guardar la ficha y el nombre | `src/server/bot/ficha.ts` (ya existe) · `contact.name` |
| El resumen y la plantilla | `src/server/ai/aviso-de-cita.ts` (`variablesDeCita`, `PLANTILLAS_DE_CITA`) |
| Armar el resumen (sin pantalla, con pruebas) | `src/lib/bookings/resumen-de-ficha.ts` |
| La pantalla | `src/components/bookings/booking-drawer.tsx` |
| Las plantillas en Meta | una por cliente, con `POST /api/templates` |
