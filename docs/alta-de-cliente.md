# Dar de alta un cliente en ChronosLead

Para cualquiera del equipo, con Claude Code al lado. **Seguir el orden**: varios
pasos dependen del anterior, y uno de ellos (el 2) es invisible hasta que algo
falla.

El ejemplo trabajado es Creativo 4D Group, la primera instancia. El contenido
comercial de cada cliente **vive fuera de este repo**, que es público.

---

## Paso 0 · El cuestionario, antes de crear nada

Antes de este manual va el cuestionario de puesta en marcha:

```
https://onboarding.chronoslead.com
```

Se lo mandás al cliente y lo completa él, por secciones, pudiendo cortar y
volver. Son diez secciones y unos veinte minutos.

**Por qué va primero y no después:** varios pasos de acá abajo piden datos que
solo tiene el cliente —el correo del propietario, el número de WhatsApp, los
horarios de atención humana, cómo tiene que hablar el agente—. Empezar el alta
sin esas respuestas es crear una cuenta vacía y volver a molestar al cliente
tres veces.

Lo más valioso es la sección 5: las diez consultas más frecuentes con la
respuesta que dan hoy. De ahí sale casi toda la calidad del agente, y no se
saca de ningún otro lado.

**Para leer lo que contestaron:**

```bash
corepack pnpm cuestionario                 # quién completó y hasta dónde llegó
corepack pnpm cuestionario -- <llave>      # las respuestas, legibles
FORMATO=tsv corepack pnpm cuestionario -- <llave>   # para pegar en una planilla
```

> El enlace del formulario **es la credencial**: quien lo tiene puede ver y
> seguir completando ese cuestionario. Mandáselo al cliente por un canal
> privado, no lo publiques.

---

## Antes de empezar

| Hace falta | Para qué |
|---|---|
| Acceso al panel de superadmin (`admin.chronoslead.com`) | Crear el cliente |
| Acceso a Coolify | El paso 2, el que se olvida |
| **El correo del cliente** | Queda como propietario de su cuenta (paso 1) |
| **El correo de nuestro operador** | Entra como administrador y es quien configura (paso 1) |
| Los correos de la gente del cliente | Los crea el propio cliente, cuando quiera |
| Un identificador acordado con el cliente | Es su dirección, y **cambiarlo después es mudanza** |

### El identificador (el «slug»)

Es lo que va antes del punto: `creativo-4d-group`.chronoslead.com

- **3 a 30 caracteres**, minúsculas, números y guiones
- Sin guion al principio ni al final
- No puede ser una palabra reservada: `www`, `admin`, `alta`, `api`, `app`,
  `mail`, `smtp`, `imap`, `static`, `assets`, `cdn`, `status`, `soporte`,
  `ayuda`, `blog`, `docs`, `panel`

Elegilo con el cliente antes de crear nada. Es la dirección que va a usar su
equipo todos los días y la que va en los materiales.

### Identificadores que NO se aceptan, aunque el cliente insista

**El sistema rechaza solo los que lo romperían** (`admin`, `api`, `coolify` y
los demás reservados). El resto es criterio nuestro, y hay uno que conviene
tener claro:

> **No se registran marcas ajenas.** Ni `nike`, ni `chatgpt`, ni `claude`, ni
> `hostinger`, ni el nombre de ningún producto que no sea del cliente.

**El motivo no es cortesía: es exposición legal nuestra.** El dominio
`chronoslead.com` es de Creativo 4D. Si alguien publica
`nike.chronoslead.com`, **el reclamo por uso de marca le llega al dueño del
dominio, no al cliente.**

Si el cliente de verdad se llama así —existe una ferretería «Nike» en algún
lado—, se usa una variante que no se confunda: `nike-py`, `ferreteria-nike`.
Dos minutos de conversación, y evita un problema que no es técnico y no se
arregla desplegando.

---

## 1 · Crear la organización

En `admin.chronoslead.com`, el formulario de alta pide cuatro cosas:

| Campo | Qué va |
|---|---|
| Identificador | El slug acordado |
| Nombre | El nombre comercial, como lo escribe el cliente |
| Correo del dueño | **El del cliente.** Queda como propietario de SU cuenta |
| Correo de soporte | **El de nuestro operador.** Entra como administrador |

Apretá alta. La organización y los **dos usuarios** quedan creados de una vez.

### Por qué dos, y por qué cada uno en su lugar

El sistema tiene tres roles dentro de cada organización:

| Rol | Qué puede | Cuántos |
|---|---|---|
| **Propietario** | Todo, incluido crear cuentas de equipo | Uno: el cliente |
| **Administrador** | Configurar: llave de IA, agente, conocimiento, agenda, canales | Los que hagan falta |
| **Miembro** | Solo atender la bandeja | Los que hagan falta |

**La cuenta es del cliente.** Sus conversaciones son suyas, y si algún día
termina la relación, borra el usuario de soporte y se queda con todo. Una
salida limpia es señal de un buen contrato.

**Nuestro operador entra como administrador** porque ChronosLead se vende como
servicio gestionado: nosotros configuramos y ajustamos el agente. Eso no lo
puede hacer un miembro.

> **Un mismo correo sirve para todos los clientes.** La sesión resuelve a qué
> organización pertenece por el subdominio que se abre, así que
> `sara@creativo4dgroup.com` puede estar en The Student Store y en Castel
> Muebles a la vez y ver el CRM correcto en cada dirección. No hacen falta
> alias ni correos distintos por cliente.

### Decirle al cliente que tenemos acceso

**Nuestro equipo queda con acceso permanente a las conversaciones de ese
cliente.** Es lo que hace falta para darle soporte, y es correcto — pero
**tiene que estar dicho en la propuesta o el contrato.** Un cliente que lo sabe
de entrada no tiene problema; uno que lo descubre después, sí.

La ventaja de este modelo: **ese acceso tiene nombre propio y se ve.** El
cliente entra a Ajustes → Equipo y ahí está, con el rol que tiene. No es un
permiso escondido.

> **El nombre se ve.** Aparece en la pantalla del cliente y en los correos.
> «The Student Store» no es lo mismo que «Student Store»: escribilo como la
> empresa lo escribe, con sus mayúsculas.

---

## 2 · Agregar el dominio en Coolify ⚠️

**Este es el paso que se olvida, y sin él el cliente no puede entrar.**

El cliente ya existe en la base de datos, pero su dirección todavía no funciona.
El DNS deja pasar cualquier subdominio, pero **el proxy de Coolify tiene una
lista de dominios escrita a mano**, y un subdominio que no esté en esa lista
contesta:

```
HTTP/2 503    no available server
```

No es un error de la aplicación. La aplicación ni se entera: el pedido muere en
la puerta. Por eso la pantalla «esta instancia no existe» **nunca se ve** en
este caso, y por eso cuesta tanto diagnosticarlo si no se sabe.

**Qué hacer:**

**Desde el 28-oct esto lo puede hacer Claude** sin que nadie abra Coolify: hay
un MCP conectado con permiso de escritura y despliegue. Pedíselo y listo.

> **Lo único peligroso de este paso:** la lista de dominios se reemplaza
> ENTERA. Hay que mandar los que ya estaban **más** el nuevo. Mandar solo el
> nuevo deja sin dirección a todos los clientes que ya operan. Por eso se lee
> la lista actual antes de tocarla, siempre.

A mano, si hiciera falta:

1. Entrá a Coolify → proyecto `chronos-lead` → entorno `production` →
   aplicación `chronoslead-crm`
2. **Domains** → agregá `https://<slug>.chronoslead.com` a la lista, sin quitar
   ninguno de los que ya están
3. Guardá y **desplegá** (en Coolify los dominios y las variables solo entran
   con un *deploy*, no con un *restart*)

**Comprobalo antes de seguir.** Con Claude Code al lado, o desde una terminal:

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://<slug>.chronoslead.com/api/health
```

- `200` → bien, seguí
- `503` → el dominio no entró en la lista, o falta desplegar

> **Ojo con el despliegue:** cambia el contenedor, y durante unos 30 segundos
> el servidor contesta de forma intermitente (medido: 29 s, la mitad de los
> pedidos con error). Si hay clientes con conversaciones vivas, hacelo en un
> momento tranquilo. Detalle en [bitacora.md](bitacora.md).

> **Coolify borra el `www.` solo… y a veces lo agrega solo.** Si aparece
> `www.<slug>.chronoslead.com`, borralo: dos etiquetas antes del dominio se
> rechazan a propósito.

---

## 3 · Entregar el enlace de primer acceso

En el panel, al lado del cliente, **generá el enlace de acceso**.

| | |
|---|---|
| Dura | **7 días** |
| Se usa | **una sola vez** |

**Son dos enlaces, uno por usuario**: el del cliente y el de nuestro operador.
Cada uno elige su propia contraseña. Si uno se vence o ya se usó, se genera
otro: no pasa nada.

> **No le mandes una contraseña a nadie.** El enlace existe justo para que
> nadie —ni vos— tenga que manejar la contraseña de otro.

**Si el operador ya tiene cuenta de otro cliente, no necesita enlace:** entra
con la misma contraseña de siempre, en la dirección de este cliente. Un correo
sirve para todas las organizaciones donde es miembro.

---

## 4 · Primera entrada, y las cuentas del equipo del cliente

**Nuestro operador entra** con su enlace (o con su contraseña de siempre, si ya
tenía cuenta) y queda listo para configurar los pasos 5 a 10.

**El cliente entra** con el suyo y elige su contraseña.

### Las cuentas de la gente del cliente las crea él

Como es el propietario, **puede sumar a su propio equipo sin pedirnos nada**:
Ajustes → Equipo → Crear cuenta de equipo.

| | |
|---|---|
| Qué pide | Nombre, correo y qué va a poder hacer |
| Los dos roles que puede dar | **Atender la Bandeja** (miembro) o **Atender y configurar** (administrador) |
| Qué devuelve | Una contraseña temporal, **que se muestra UNA sola vez** |
| Cómo se entrega | Se la pasa él directamente. El sistema no manda correos |

> **La contraseña temporal se muestra una vez y no se puede volver a ver.**
> Hay que copiarla y entregarla en el momento.

**Conviene mostrarle esta pantalla durante el alta**, aunque todavía no sume a
nadie. Que sepa que puede hacerlo solo evita que cada empleado nuevo sea una
llamada a nosotros — y de paso ve ahí nuestro usuario de soporte, con su rol a
la vista.

---

## 5 · La llave de IA

**Ajustes → IA.** Cada organización tiene la suya, y se guarda cifrada.

1. Elegir proveedor y modelo
2. Pegar la llave del cliente
3. **Probar conexión** — no sigas sin que dé verde

> Quién paga la IA se define en la venta. Si la llave es del cliente, la pega
> él; si es nuestra, la pegamos nosotros. En los dos casos vive acá, no en el
> código.

---

## 6 · El agente

**Ajustes → IA**, en la sección del agente: nombre, tono, instrucciones,
escalado y saludo.

> **El campo Tono es de una sola línea y se come los saltos.** Escribilo
> corrido, con comas. Si pegás un texto con renglones, se pierde el formato sin
> avisar.

El escalado es lo que más se toca después. La regla que pidió el dueño:
**el agente avisa que hay una persona disponible, pero no se apaga.** Solo se
calla cuando una persona contesta de verdad.

---

## 7 · La base de conocimiento

Dos lugares, y confundirlos es el error más caro:

| Va en… | Qué |
|---|---|
| **Bloques y preguntas/respuestas** | Los **datos duros**: precios, horarios, políticas, qué incluye cada plan |
| **Instrucciones del agente** | Cómo se comporta: tono, orden de la conversación, qué preguntar primero |

**Por qué los datos duros no van en las instrucciones:** las instrucciones las
lee el modelo como «cómo ser», y ahí un precio se vuelve negociable — lo
parafrasea, lo redondea, lo mezcla. En la base de conocimiento es un dato que
busca y cita. Un precio en el lugar equivocado es un precio inventado.

---

## 8 · La agenda

**Ajustes → Calendario**: franjas, duración, respiro entre reuniones, aviso
previo y ventana.

> **La zona horaria nace en `America/Mexico_City`.** Para Paraguay hay que
> cambiarla a `America/Asuncion`. **Si no la cambiás, el agente ofrece horarios
> corridos** y el cliente se entera cuando alguien no aparece a la reunión.

### Si el cliente atiende con VARIAS personas en paralelo

Por defecto la agenda es **una sola**: si alguien ocupa el martes a las 10:00,
queda ocupado para todo el negocio. Sirve para casi todos. No sirve cuando dos
personas atienden a la vez y cada una lleva su propio turno — dos directores de
admisiones, dos profesionales, dos salas.

Para esos, **el superadmin enciende «Agenda por recurso»** en la ficha del
cliente del panel de plataforma. No es algo que el cliente pueda prender solo, y
es a propósito: apagada, su panel no cambia en nada.

Encendida, aparece **Ajustes → Agenda → Quién atiende**, y ahí se carga cada
persona con:

| Campo | Para qué |
|---|---|
| Nombre | Lo que se ve en el calendario y lo que el agente nombra |
| Color | Para distinguirlas de un vistazo en Citas |
| **Cuándo corresponde** | **Lo lee el agente** para decidir a quién ofrecerle. Escribilo como se lo explicarías a alguien que recién entra: «cuando el alumno va de 4.º grado en adelante» |
| Horario | El suyo, si difiere del horario del negocio. Vacío = hereda el del negocio |
| A quién avisar | Se SUMAN al destinatario del negocio: quien coordina recibe todas, y cada persona la suya |

Dos advertencias que ya costaron una vuelta:

- **Sin «cuándo corresponde», el agente pregunta en vez de elegir.** Es lo
  correcto —no adivina entre dos personas— pero gasta un mensaje de más en cada
  conversación. Llenalo.
- **Dar de baja a alguien no borra sus citas**: lo saca de lo que se ofrece y
  deja en pie lo agendado. Es lo que querés el día que alguien se va.

### El medio de pago en Meta, sin el cual los avisos no salen ⚠️

**Un cliente con agenda necesita su tarjeta cargada en su cuenta de WhatsApp
Business, en Meta.** No es opcional y no depende de nosotros.

Todo lo que el negocio INICIA —el aviso al equipo cuando se agenda una cita,
los recordatorios, el aviso de atención humana— sale como *plantilla*, y Meta
cobra las plantillas. **Sin medio de pago las rechaza todas**, con el código
`131042 · Business eligibility payment issue`.

Lo que NO necesita tarjeta son las respuestas del agente dentro de las 24 h
desde que el cliente escribió. Por eso el síntoma engaña: **el agente contesta
perfecto y parece que todo anda, mientras ningún aviso llega a nadie.** Así se
descubrió, el 10-nov-2026: una clienta de ZA Climatización agendó, el aviso se
generó bien, y la persona que tenía que atenderla nunca se enteró.

Tres cosas que conviene saber:

1. **Es por cada cuenta de WhatsApp Business**, no por la agencia. Que un
   cliente pague no habilita a los demás.
2. **Que la tarjeta esté cargada no alcanza.** Los bancos suelen bloquear el
   cargo por ser internacional, recurrente, de monto variable y sin clave. Hay
   que pedirle al emisor que lo habilite de forma permanente — el texto para
   mandarle al ejecutivo de cuenta está en
   `~/Documents/ChronosLead/` junto a los briefs.
3. **Tarda en propagarse.** Después de cargar la tarjeta, Meta puede seguir
   rechazando un rato. En ZA fueron unos 40 minutos. Si falla justo después de
   cargarla, esperá antes de buscar otra causa.

**Cómo se comprueba:** agendá una cita de prueba y mirá en la Bandeja la
conversación del número de aviso. Si el mensaje queda `no se entregó`, es esto.

---

## 9 · El conector de reunión

Zoom o Google Calendar, según lo que use el cliente. Guía completa en
[agenda-conectores.md](agenda-conectores.md).

**Trampas de Zoom, aprendidas a los golpes:**

- Zoom llama `:admin` a sus permisos. Buscá los que terminan así, no los otros
- **El cuarto permiso es el que rompe «Probar»**. Si falla la prueba de
  conexión, es ése: revisá que estén los cuatro

> **El Zoom creado por la API no aparece en el Google Calendar del cliente**
> aunque tenga la sincronización encendida: esa sincronización solo levanta las
> reuniones creadas a mano. Avisáselo al cliente para que no lo descubra solo.

---

## 10 · Los canales

**WhatsApp primero**, que es el que sostiene todo.

Hay **dos caminos**, y la pregunta que los separa es una sola:

> **¿El número que va a atender el agente se usa HOY en la app WhatsApp
> Business de un teléfono, y tiene que seguir usándose ahí?**

| Respuesta | Camino |
|---|---|
| **No** — es un número nuevo, o uno que nadie abre desde el teléfono | **Cloud API directa.** El de siempre |
| **Sí** — alguien lo atiende desde su teléfono y no lo va a soltar | **Por Zernio**, que da coexistencia (spec 139) |

### Cloud API directa

**Ajustes → WhatsApp.** El cliente comparte su cuenta de WhatsApp Business desde
su Business Manager, y de ahí salen el identificador del número y el token, que
se pegan acá. **El webhook lo registra el CRM solo al guardar** — eso no hay que
hacerlo a mano.

> El botón que hace todo esto solo (Embedded Signup) necesita el estatus de
> Tech Provider de Meta, que todavía no tenemos. Hasta entonces, es a mano.

### Por Zernio, con coexistencia

Abrir la Cloud API sobre un número que ya vive en la app del teléfono exige el
Embedded Signup de un Tech Provider. Zernio lo es; nosotros todavía no. Así que
el número se conecta **en Zernio** (el dueño escanea un QR que le muestra Meta,
y el número sigue en su teléfono), y en **Ajustes → WhatsApp → Conectar por
Zernio** se pega la llave de Zernio. La cuenta se resuelve contra su API: si la
llave tiene una sola cuenta de WhatsApp, no hay que copiar ningún identificador.

**Decile esto al cliente ANTES de conectar**, porque le cambia el día a quien
usa ese teléfono:

- El número **sigue funcionando en el teléfono**: no pierde su app ni sus chats.
- Lo que contesten desde el teléfono **aparece en la bandeja**, y el agente se
  aparta solo de esa conversación.
- Se **desvinculan WhatsApp Web y los dispositivos vinculados**.
- Los **grupos no llegan** al CRM, y las listas de difusión quedan de solo
  lectura.
- **Si nadie abre la app del teléfono en unos 14 días, Meta desconecta el
  número.**

> **Lo que este camino todavía no hace** (spec 139, D6): adjuntos, ubicaciones,
> contactos y plantillas para **iniciar** conversación. Texto entra y sale
> bien, y los acuses de «entregado» y «leído» ya avanzan. Si el cliente
> necesita algo de esa lista desde el día uno, va por la Cloud API directa.

#### Los seis pasos, en orden

Probado en vivo el 7-nov-2026 con ZA Climatización. El orden importa: cada
paso depende del anterior.

| # | Dónde | Qué |
|---|---|---|
| 1 | El teléfono del cliente | El chip puesto y **WhatsApp Business andando** en ese número |
| 2 | Zernio | Conectar el número. Meta muestra un **QR** y el dueño lo escanea **desde ese teléfono**. Eso es lo que crea la coexistencia |
| 3 | Zernio → API keys | Si no existe, crear **una** llave (`chronoslead-WA`, Read & Write, sin expiración). **La misma sirve para todos los clientes** |
| 4 | `{cliente}.chronoslead.com` → Ajustes → WhatsApp | **Conectar por Zernio**, pegar la llave, guardar |
| 5 | La misma pantalla | Confirmar que dice el número y que el webhook quedó actualizado |
| 6 | En vivo | Las **tres** pruebas de abajo |

**Del segundo cliente en adelante**, el paso 4 cambia: como la llave ya tiene
más de una cuenta de WhatsApp, el CRM no puede adivinar cuál es y **muestra
una lista para elegir**. Es lo esperado, no un error. Con el primero no
aparece porque hay una sola.

#### Las tres pruebas, y qué prueba cada una

No alcanza con que «llegue un mensaje». Son tres y cada una cubre algo que las
otras no:

1. **Escribirle al número desde otro teléfono** → tiene que aparecer en la
   Bandeja. Prueba la entrada: firma, reparto a la organización correcta,
   contacto y conversación.
2. **Contestar desde el CRM** → tiene que llegar al teléfono. Prueba la
   salida por Zernio, que usa el hilo que guardó la entrada.
3. **Contestar desde el teléfono del cliente** → tiene que aparecer en la
   Bandeja marcado como manual, **y la IA de esa conversación queda apagada
   sola**. Es la única que prueba la coexistencia de verdad, y la que más
   fácil se saltea.

> **Si ya hay otro cliente conectado**, agregá una cuarta: volvé a escribirle
> **al cliente anterior** y confirmá que sigue entrando. El webhook de Zernio
> es **uno por llave**, y hasta el 7-nov conectar al segundo cliente le quitaba
> la cuenta al primero: ese número dejaba de recibir **en silencio**, con el
> webhook activo y nada fallando a la vista. Está arreglado (las cuentas se
> suman, no se reemplazan), pero es barato comprobarlo.

#### Si algo no llega

| Síntoma | Dónde mirar |
|---|---|
| No entra ningún mensaje | **Ajustes → Estado**: ahí se ve la salud de la cuenta y del webhook según Zernio. El botón vuelve a darlo de alta **con la llave ya guardada**, sin pedirla otra vez |
| Entra pero lo del teléfono no aparece | El webhook tiene que estar suscrito a `message.sent`, no solo a `message.received`. El CRM pide los cinco al guardar; si el webhook es viejo, el botón de Estado lo actualiza |
| El saliente se queda con el relojito | Faltan `message.delivered` / `message.read`. Mismo arreglo: el botón de Estado |
| «Sin conectar» con el número andando | Era un fallo del 7-nov ya corregido. Si reaparece, es que algo volvió a leer `getCredentialsByOrg` como «no hay número»: esa función **solo** devuelve conexiones nativas |

**Instagram y Messenger** van por Zernio. **Una sola API key de Zernio sirve
para los dos** — la llave es de la cuenta, no de la red. El CRM da de alta el
webhook en Zernio al conectar, limitado a las cuentas de ese negocio.

> **Los comentarios de publicaciones no entran**, solo los mensajes directos. En
> campañas de Meta buena parte de la interacción son comentarios: decíselo al
> cliente antes de que lo note.

---

## 11 · El Laboratorio, antes de encender

Corré el Laboratorio y mirá los resultados con el cliente.

**Qué mide de verdad:** si el agente **se inventa** cosas. Eso es valioso y es
real.

> **Qué NO mide todavía:** las seis personas simuladas traen guiones de una
> ferretería —preguntan por martillos y pintura—. **A cualquier cliente le van a
> aparecer esos mismos clientes simulados.** No mide el comportamiento comercial
> propio del negocio. Explicáselo antes de mostrar el resultado, o va a parecer
> un error.

---

## 12 · Encender, y la primera semana

Encendé el agente y **mirá las conversaciones reales todos los días la primera
semana**. Es donde aparece lo que ni el Laboratorio ni las pruebas ven.

Qué revisar:

- ¿Contesta a todos? Un entrante sin respuesta es la señal más importante
- ¿Escala cuando debe, y sigue disponible después de escalar?
- ¿Los precios que dice son los de la base de conocimiento?
- ¿Las reuniones que agenda existen de verdad en el calendario?
- ¿Las notas de voz las entiende? (si el conector de transcripción está activo)

### Si el cliente cambia precios cada semana (solo Blulory por ahora)

Existe Ajustes → Lista de precios (spec 167): sube el Excel, pone la
cotización interna y los gastos, ve qué cambia y aplica; el conocimiento del
agente se regenera solo y cada carga queda en el historial con su Excel. Está
detrás de `LISTA_PRECIOS=on` porque el lector entiende hoy **un** formato de
Excel, el de Blulory. Para otro cliente hay que escribir su formato en
`src/server/lista-precios/` antes de encenderle la bandera.

---

## Lista de control

```
[ ]  1 · Organización creada en admin.chronoslead.com
[ ]  2 · Dominio agregado en Coolify Y DESPLEGADO  ← el que se olvida
[ ]  2 · Comprobado: /api/health devuelve 200
[ ]  3 · Dos enlaces de acceso generados: el del cliente y el de nuestro operador
[ ]  4 · Los dos entraron y eligieron su contraseña
[ ]  4 · Mostrada al cliente la pantalla de Equipo: puede sumar a su gente solo
[ ]  4 · Avisado al cliente: tenemos acceso a sus conversaciones para dar soporte
[ ]  5 · Llave de IA cargada y «Probar conexión» en verde
[ ]  6 · Agente: nombre, tono, instrucciones, escalado, saludo
[ ]  7 · Base de conocimiento: los datos duros NO en las instrucciones
[ ]  8 · Agenda configurada Y zona horaria corregida (no Mexico_City)
[ ]  9 · Conector de reunión conectado y «Probar» en verde
[ ] 10 · WhatsApp conectado y probado con un mensaje real
[ ] 10 · Instagram y Messenger, si se vendieron
[ ] 11 · Laboratorio corrido y explicado al cliente
[ ] 12 · Agente encendido, y revisión diaria la primera semana
```
