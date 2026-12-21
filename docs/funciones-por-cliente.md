# Qué tiene cada cliente

Lo **personalizado**: lo que se construyó o configuró para un cliente y no
existe igual en los demás. Lo que tienen todos está al final — conviene no
confundirlo, porque la diferencia es lo que justifica el precio de cada cuenta.

> Actualizado el 21-dic-2026. Si cambia algo acá, cambialo también en
> [bitacora.md](bitacora.md), que es donde vive el porqué.

## Colegio Cerritos

| Qué | Estado |
|---|---|
| **Agenda con recurso propio** — una agenda por persona (spec 146). Nació porque el grado del alumno decidía qué director atendía; el 15-dic el colegio lo unificó y hoy es un solo recurso, «Dr. Cristian Jara y Lic. Lea» | Andando |
| **Agendamiento visual público** — `colegio-cerritos.chronoslead.com/agendar`: advertencia, calendario de mes, formulario y confirmación, sin login (spec 170) | Andando. Falta engancharlo al botón de la landing |
| **Avisos de cita a varias personas** — al número del colegio y además a los de la agenda | Andando |
| Dos franjas por día, martes a jueves: 08:00–11:50 y 13:30–16:00. El ciclo de admisiones cierra el **jueves 28 de enero** | Andando |

## Jerovia Ediciones

| Qué | Estado |
|---|---|
| **El agente manda el catálogo en PDF** a quien lo pide (spec 166) | Andando desde el 11-dic |
| **Agenda de asesorías editoriales**, martes a jueves en dos franjas | Andando |
| Todo el escalado —visitas, condiciones comerciales, pagos, reclamos— va al asesor educativo, **Nery Giménez**, que es el primer flanco | Andando desde el 17-dic |

## The Student Store

| Qué | Estado |
|---|---|
| **Consulta de saldo de los hijos** (spec 151): el padre pregunta por WhatsApp y el agente lo busca en el sistema del negocio | Andando |
| No agenda nada: solo horario de atención con personas | — |

## Store Fit

| Qué | Estado |
|---|---|
| **Página de pedidos propia**: `pedidos.storefitpy.com`, «Elegí tu semana». Menú semanal de almuerzos y cenas, cantidades, carrito, confirmación e historial. **Es un sistema aparte de ChronosLead** | Andando, del lado del cliente |
| No agenda nada: solo horario de atención con personas | — |

> **La página de pedidos y el agente no se hablan.** La página sabe el menú de
> la semana y quién pidió; el agente no sabe nada de eso. Es la misma forma del
> problema que tuvimos en Cerritos con el calendario de Go High Level: dos
> sistemas del mismo negocio, cada uno con la mitad de la verdad. Ver los
> pendientes en la bitácora.

## ZA Climatización

| Qué | Estado |
|---|---|
| **Agenda de asesorías con Nathalia Barreto** (Gerente de División Frío): martes a jueves, 10:00–11:00 y 16:00–17:00, 45 minutos, aviso mínimo 24 h, dos meses de anticipación | Andando |
| La **urgencia no va a la agenda**: se deriva a una persona. A quien se le rompió el aire un viernes no le sirve un turno para el martes | Regla del brief |

## Castell Muebles

| Qué | Estado |
|---|---|
| **Atribución de anuncios con campaña y conjunto** (spec 157): se ve de qué aviso llegó cada conversación | Andando |

## EDI Cerritos

| Qué | Estado |
|---|---|
| Las **9 plantillas operativas**, copiadas de Castell | Andando |

## Creativo 4D Group

| Qué | Estado |
|---|---|
| **La landing comercial** y su formulario, que entra al CRM por la misma puerta que un mensaje de WhatsApp (spec 107) | Andando |

## Blulory

**Instancia aparte**, no es inquilino del multicliente: su propia aplicación y
su propia base en el mismo servidor.

| Qué | Estado |
|---|---|
| **Lista de precios semanal** (spec 167): suben el Excel del lunes con la cotización del día y el agente contesta con los precios nuevos en el acto | Andando |
| **Ubicación por WhatsApp** (spec 168): cuando el cliente manda su ubicación, entra a la bandeja como tarjeta | Pendiente de desplegar |

## ZA Group

| Qué | Estado |
|---|---|
| **Agenda de asesorías con Alejandra Castel**: martes a viernes, 10:00–10:40 y 16:30–17:10, 40 minutos, aviso mínimo 24 h, dos meses de anticipación. Los avisos van a Gabriela González | Cargada, verificada el 21-dic |
| Sin WhatsApp: el número sigue trabado en la facturación de LeadConnector | Pendiente del ticket de Dan |

> **Esa agenda es la MISMA que la de Castell Muebles, y Alejandra es una sola
> persona.** Las dos cuentas ofrecen el mismo turno sin verse. Hoy no choca
> porque ZA Group no agenda por falta de WhatsApp; cuando lo tenga, hay que
> decidir si Alejandra lleva una sola agenda o si ZA Group lo atiende otro.

## ZA Propiedades

**Otro producto, otro repositorio: ChronosLead Realty**, la vertical
inmobiliaria. No comparte instancia ni código con esto.

---

## Lo que tienen TODOS

No es personalización, es el producto: bandeja unificada de WhatsApp,
Instagram y Messenger · pipeline · agente con su base de conocimiento ·
Laboratorio para probarlo · Resultados · plantillas de reenganche · agenda
(cuando el negocio agenda) · **cargar una cita a mano** desde Citas, desde el
18-dic (spec 169).
