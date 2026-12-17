# Feature Specification: A quién se avisa de una derivación

**Feature Branch**: `168-a-quien-se-avisa`

**Created**: 2026-12-17

**Status**: Draft

**Input**: pedido del dueño el 17-dic-2026, al mover las citas y las
derivaciones de Jerovia Ediciones del Director Editorial al asesor educativo.
Quería que la derivación le llegara **a los dos**: a Nery Giménez, que pasa a
ser el primer flanco, y a Cristian Jara, que sigue siendo el Director
Editorial. No se pudo.

**Carril**: acotado. No hay tabla nueva ni pantalla nueva: una columna de
lista en `organization`, el mismo componente de destinatarios que ya usan los
recursos, y un solo punto del código que pasa de mandar a uno a mandar a
varios.

## Contexto

Hoy conviven **dos avisos al equipo** con dos caminos distintos, y la
diferencia no la decidió nadie: quedó así porque se escribieron en momentos
distintos.

| Aviso | Dónde vive | A quién llega |
|---|---|---|
| **Cita** (agendada, reprogramada, cancelada, recordatorio) | `src/server/ai/aviso-de-cita.ts` | `organization.alert_phone` **+** los `avisos` del recurso, deduplicados (`destinatariosDelAviso`) |
| **Derivación** (atención humana) | `src/server/ai/aviso-de-atencion.ts` | **Solo** `organization.alert_phone` |

La spec 146 resolvió el problema para las citas: los destinatarios van en el
recurso y se suman al de la organización. La derivación se quedó atrás.

**Cómo se notó.** En Jerovia el agente deriva cuando piden la visita a la
institución, una condición comercial, medios o plazos de pago, un reclamo o
plazos de entrega. Eso ahora es trabajo de Nery, así que el número de la
cuenta pasó a ser el suyo. Consecuencia: **Cristian dejó de enterarse de las
derivaciones**, y la única alternativa era devolvérselas a él y dejar ciego a
Nery. Elegir cuál de los dos se entera no es una decisión de producto: es un
límite que no sabíamos que teníamos.

El parche de hoy fue que Cristian entra al panel, donde sí ve todo. Sirve
porque él tiene usuario en Jerovia. No sirve para alguien que no lo tenga, ni
para quien no mira el panel.

**Por qué no alcanza con «ponelo en el recurso».** Los recursos son agendas de
personas y existen para que dos citas no se pisen. Una derivación no tiene
recurso: nace de una conversación, no de un horario. Mezclarlos obligaría a
encender la agenda por persona en clientes que atienden con una sola —que es
exactamente lo que hubo que hacer en Jerovia el 17-dic, y el propio panel
avisa que eso se enciende «solo si el cliente atiende con varias personas en
paralelo».

## User Scenarios & Testing *(mandatory)*

### Historia 1 — La derivación le llega a los dos (prioridad P1)

Una institución pide la visita. El agente deriva. **Nery y Cristian reciben el
aviso**, cada uno en su WhatsApp, con el mismo texto de siempre: quién
escribió, desde cuándo espera y por qué se derivó.

**Prueba**: con dos destinatarios cargados, una derivación produce dos envíos,
uno por número, y ambos quedan registrados.

### Historia 2 — El operador carga y saca gente (prioridad P1)

En Ajustes → Agente, donde hoy hay un solo teléfono de aviso, el operador ve
una **lista**: nombre y teléfono por fila, «+ sumar a alguien» y una cruz para
quitar. Es el mismo bloque que ya usan los recursos en Ajustes → Agenda, así
que no hay que aprender nada nuevo.

**Prueba**: sumar, guardar, recargar y que siga; quitar al último y que la
cuenta quede sin avisos sin romperse.

### Historia 3 — Nadie cargado no es un error (prioridad P2)

Una cuenta sin destinatarios no manda avisos y funciona igual. Es el
comportamiento de hoy y no cambia: `aviso-de-atencion.ts` ya trata la falta de
teléfono como «no hay a quién avisar», no como una falla.

### Historia 4 — El operador ve lo que cuesta (prioridad P2)

Cada destinatario es **un mensaje de plantilla pagado**. Tres personas en la
lista es triplicar el costo de cada derivación. La pantalla lo dice en una
línea, al lado de la lista, antes de que alguien cargue a medio colegio.

**Por qué es P2 y no un detalle**: el 30-nov un cliente se quedó sin agente
por costos que nadie había traducido a plata. Una lista que multiplica envíos
sin decirlo repite esa historia a menor escala.

## Requirements *(mandatory)*

- **FR-001**: La organización tiene una **lista ordenada** de destinatarios de
  aviso: `{ phone, name }`, igual forma que los `avisos` de un recurso.
- **FR-002**: La derivación se manda **a todos** los de la lista, sin rutear
  por criterio. Quién atiende qué lo resuelve el equipo; el sistema avisa.
- **FR-003**: Los envíos se deduplican por teléfono normalizado. El mismo
  número cargado dos veces, o cargado además en el recurso de la cita, recibe
  **un** mensaje.
- **FR-004**: El aviso de **cita** usa la misma lista en lugar del único
  `alert_phone`, y le sigue sumando los `avisos` del recurso. Las dos
  superficies quedan con el mismo comportamiento, que es el punto de la spec.
- **FR-005**: Un envío que falla **no impide los demás**. Un número dado de
  baja en Meta no puede dejar al resto del equipo sin enterarse.
- **FR-006**: Se exige código de país, como ya se exige hoy en `alertPhone`:
  diez dígitos son un número local en varios países y el aviso no llegaría.
- **FR-007**: Las conversaciones `is_test` del Laboratorio **jamás** disparan
  estos avisos. Es el guardrail de siempre.

### Migración

`alert_phone` / `alert_name` pasan a ser la **primera fila** de la lista. La
migración los copia; las columnas quedan donde están durante una versión para
no romper nada que las lea, y se marcan como heredadas. Una cuenta que nunca
tocó la pantalla nueva se comporta exactamente igual que hoy.

## Edge cases

- **El mismo teléfono en la lista y en el recurso** → un solo mensaje
  (FR-003).
- **Lista vacía** → sin avisos, sin error (Historia 3).
- **Un número que ya no existe** → el resto recibe igual (FR-005).
- **La plantilla `aviso_atencion_humana` sin aprobar en ese cliente** → no se
  manda nada, como hoy, y queda registrado por qué. La lista no cambia eso.
- **Cuenta suspendida** → no manda; el servicio se retira, los datos no.

## Lo que esta spec NO hace

- **No rutea.** No hay «esta derivación es de admisiones, avisale a Samantha».
  Se probó la idea en Cerritos con el ruteo por grado y terminó borrada el
  15-dic porque el negocio lo unificó. Si vuelve a hacer falta, es otra spec.
- **No toca el texto de las plantillas.** El aviso dice lo mismo que hoy.
- **No agrega avisos por correo.** El canal sigue siendo WhatsApp.
- **No cambia quién ve qué en el panel.** El panel ya muestra todo a todos los
  usuarios de la cuenta.

## Dónde toca

| Qué | Dónde |
|---|---|
| La lista | `src/lib/db/schema.ts` (`organization`) + migración en `drizzle/` |
| Lectura y validación | el mismo `parseAvisos` que ya usan los recursos (`src/server/agenda/recursos.ts`) |
| Derivación | `src/server/ai/aviso-de-atencion.ts` — pasa de un teléfono a la lista |
| Cita | `src/server/ai/aviso-de-cita.ts` — `destinatariosDelAviso` recibe la lista en vez de un teléfono |
| Pantalla | Ajustes → Agente, reusando el bloque de destinatarios de `recursos-card.tsx` |
| API | `PUT /api/agent/profile` (`alertPhone`/`alertName` → lista) |
