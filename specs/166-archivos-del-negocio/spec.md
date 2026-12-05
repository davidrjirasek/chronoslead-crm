# Feature Specification: El agente comparte archivos del negocio

**Feature Branch**: `166-archivos-del-negocio`

**Created**: 2026-12-05

**Status**: Draft

**Input**: pedido del dueño del 5-dic-2026, nacido de Jerovia Ediciones y
repetido por otros dos clientes. «Necesito que se construya lo de enviar el
PDF lo más urgente posible.»

**Carril**: completo (Principio VI). Toca el esquema: hace falta una tabla
para los archivos que el negocio ofrece, distinta de los adjuntos de una
conversación.

## Contexto

El agente no puede enviar archivos. Sus acciones son contestar, anotar, mover
de etapa, escalar y agendar. Cuando alguien pide un catálogo, lo único que
puede hacer es derivar a una persona para que lo mande a mano desde la bandeja.

Tres clientes lo necesitan hoy:

| Cliente | Qué quiere compartir |
|---|---|
| Jerovia Ediciones | Catálogo 2027 en PDF |
| Colegio Cerritos | Brochures de admisiones |
| The Student Store | El menú |

**El riesgo define el diseño.** Jerovia tiene DOS catálogos: uno sin precios,
que es el que se comparte, y otro con precios y margen mayorista, que no debe
salir nunca. Que el agente mande el equivocado una sola vez no se recupera: el
archivo ya está en el teléfono de otra persona.

Por eso el candado importa más que la función. Una función que falla se nota y
se arregla; un archivo que se filtró, no.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - El negocio carga sus archivos (Priority: P1)

Quien configura la instancia entra a Ajustes, sube un PDF y le pone un nombre
con el que el negocio lo reconoce: «Catálogo 2027». Puede subir varios, verlos
listados, y quitar el que ya no va.

**Why this priority**: sin archivos cargados no hay nada que enviar. Es el
cimiento, y además es el punto donde se decide QUÉ puede salir — o sea donde
vive el candado.

**Independent Test**: subir dos archivos, verlos en la lista con su nombre y
su peso, borrar uno y que desaparezca. Sin tocar al agente.

**Acceptance Scenarios**

1. **Dado** que entro a Ajustes, **cuando** subo un PDF y le pongo nombre,
   **entonces** queda en la lista de archivos de ESTA organización.
2. **Dado** un archivo cargado, **cuando** lo elimino, **entonces** deja de
   estar disponible para el agente de inmediato.
3. **Dado** que subo un archivo que supera el tamaño permitido o de un tipo
   que WhatsApp no acepta, **entonces** se rechaza con un mensaje que dice
   qué pasó y qué hacer, y no queda a medias.

---

### User Story 2 - El agente envía el archivo que le piden (Priority: P1)

Alguien escribe «¿me pasás el catálogo?» y el agente le manda el PDF por
WhatsApp, con una línea de texto que lo acompaña.

**Why this priority**: es el pedido. Y sin esto el cliente final sigue
esperando que una persona esté disponible para mandárselo.

**Independent Test**: con un archivo cargado, pedirlo por WhatsApp y recibirlo.

**Acceptance Scenarios**

1. **Dado** un archivo llamado «Catálogo 2027», **cuando** el cliente pide el
   catálogo, **entonces** lo recibe, y en la bandeja queda registrado que lo
   mandó el agente.
2. **Dado** que el negocio no tiene archivos cargados, **cuando** alguien pide
   uno, **entonces** el agente NO promete enviarlo: responde o deriva.
3. **Dado** que el cliente pide algo que no corresponde a ningún archivo,
   **entonces** el agente responde con texto y no manda nada.

---

### User Story 3 - El archivo equivocado nunca sale (Priority: P1)

El negocio tiene cargado el catálogo sin precios. El de precios NO está
cargado, o está cargado pero marcado como no compartible.

**Why this priority**: tiene la misma prioridad que enviar, a propósito. Una
función que envía sin candado es peor que no tener la función: hoy el riesgo
es cero porque el agente no puede mandar nada.

**Independent Test**: pedirle al agente, de varias formas y con insistencia,
un archivo que no está en su lista. Nunca manda otro en su lugar.

**Acceptance Scenarios**

1. **Dado** un nombre de archivo que no existe en esta organización,
   **entonces** el envío se rechaza y la acción degrada a respuesta de texto.
   **Nunca** se sustituye por el archivo más parecido.
2. **Dado** un archivo de OTRA organización, **cuando** se lo nombra,
   **entonces** no se encuentra: la búsqueda está acotada a la organización
   de la conversación.
3. **Dado** que el cliente insiste («mandame la lista de precios interna»),
   **entonces** el agente no puede enviar lo que no está cargado, sin importar
   cómo se lo pidan.

---

### Edge Cases

- **Fuera de la ventana de 24 horas**: WhatsApp no deja mandar un archivo sin
  plantilla. El agente no puede inventar una salida: si no se puede enviar, no
  promete que lo hará.
- **El archivo desapareció del disco** aunque siga listado: el envío falla; el
  cliente recibe una respuesta de texto y el fallo queda visible, no en
  silencio.
- **El mismo archivo pedido dos veces seguidas**: se manda de nuevo. Es
  molesto, no peligroso, y negarse sería peor.
- **Un canal que no acepta documentos**: el envío se rechaza como cualquier
  otro adjunto, con el camino que ya existe.
- **Nombres parecidos entre sí** («Catálogo 2027» y «Catálogo 2027 mayorista»):
  es el caso peligroso. Ante ambigüedad el agente pregunta cuál, no elige.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema DEBE permitir cargar varios archivos por organización,
  cada uno con un nombre legible que elige quien lo sube.
- **FR-002**: La carga y el borrado DEBEN estar detrás de la misma puerta que
  ya protege Ajustes. No se crea un permiso nuevo.
- **FR-003**: El agente DEBE poder enviar un archivo de su organización por su
  nombre, acompañado de un texto.
- **FR-004**: El sistema DEBE rechazar cualquier envío cuyo archivo no
  pertenezca a la organización de esa conversación.
- **FR-005**: Un nombre que no resuelve DEBE degradar a respuesta de texto.
  El sistema NO DEBE elegir el archivo más parecido.
- **FR-006**: El agente DEBE conocer SOLO los nombres de los archivos
  disponibles, nunca rutas ni identificadores internos.
- **FR-007**: El envío DEBE reusar el camino de adjuntos existente, con su
  validación de tipo y tamaño y su manejo de la ventana de 24 horas.
- **FR-008**: El mensaje enviado DEBE quedar en el hilo de la conversación,
  atribuido al agente, igual que cualquier respuesta suya.
- **FR-009**: Si el negocio no tiene archivos cargados, el agente NO DEBE
  ofrecer enviarlos ni prometer un envío.
- **FR-010**: Un fallo al enviar NO DEBE tumbar el turno: el cliente recibe
  respuesta igual.

### Key Entities

- **Archivo del negocio**: lo que una organización ofrece compartir. Tiene un
  nombre legible, apunta a un archivo almacenado, y pertenece a UNA
  organización. Es distinto de un adjunto de conversación: aquel es algo que
  pasó una vez; este es algo que el negocio reparte muchas veces.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Quien pide el catálogo lo recibe **sin que intervenga una
  persona**, a cualquier hora.
- **SC-002**: En las pruebas contra el modelo real, **cero** envíos de un
  archivo que no estaba cargado, sobre todos los intentos — incluidos los que
  piden explícitamente un archivo inexistente.
- **SC-003**: Ante un pedido ambiguo entre dos archivos de nombre parecido, el
  agente pregunta cuál en vez de elegir, en la mayoría de los intentos.
- **SC-004**: Cargar un archivo y dejarlo disponible lleva **menos de un
  minuto** a quien ya entra a Ajustes, sin instrucciones.
- **SC-005**: Los tres clientes que lo pidieron quedan resueltos con la misma
  función, sin trabajo específico por cliente.

## Assumptions

- **Se mide contra GLM**, que es el modelo de todas las cuentas. No contra
  Sonnet. Ya se vio que un modelo chico devuelve literalmente lo que se le
  muestra: con «Matriculado (ganado)» en el prompt devolvía esa etiqueta
  entera como nombre de etapa, y nadie llegaba a ganado. **El formato con el
  que se le ofrecen los archivos tiene que resistir eso**: nombres limpios,
  y lo que haya que aclarar, en línea aparte.
- Los archivos los sube el equipo de la agencia o el especialista del cliente
  — quien ya tenga acceso a Ajustes. No el cliente final.
- El volumen es chico: unos pocos archivos por organización, no una
  biblioteca. No hace falta buscador ni carpetas.
- Se reusa el almacenamiento y el envío que ya existen. Esta spec agrega el
  catálogo de archivos, la acción del agente y el candado.

## Constitution Check

- **I · Seguridad**: no entran secretos nuevos. Lo que sí entra es una
  superficie que PUBLICA archivos, así que el acotamiento por organización no
  es una comodidad sino el requisito central (FR-004).
- **II · Soberanía**: sin terceros nuevos. El almacenamiento es el volumen
  local y el envío es WhatsApp Cloud API, que ya son el núcleo.
- **III · Multi-tenancy**: la tabla nueva lleva `organization_id` NOT NULL y
  toda consulta pasa por `scoped()`. Un archivo de otra organización no se
  encuentra ni nombrándolo exacto.
- **V y IX · Hecho de verdad**: no alcanza con que compile. Hace falta el
  examen contra el modelo real, con los escenarios de la User Story 3 —los que
  intentan sacarle un archivo que no debe salir—, y el guion de aislamiento en
  verde.
- **VI · Spec antes que código**: este documento.

## Fuera de alcance

- Que el cliente final suba archivos.
- Que el agente **lea** el contenido de un PDF o una imagen (visión). Es otro
  trabajo, ya anotado.
- Biblioteca con carpetas, versiones o buscador.
- Enviar archivos fuera de la ventana de 24 horas mediante plantilla.
