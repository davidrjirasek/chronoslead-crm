# Bitácora — ChronosLead

Qué se hizo, cómo se probó y dónde vive cada cosa, en la operación real.
**Nunca valores de secretos**: como mucho, sus últimos 4. La bitácora del
upstream, en `bitacora-2.0.md`.

## 2026-10-20 — Fase 5: la plataforma en producción

### Qué quedó corriendo

VPS único, Coolify v4.4.6, proyecto `chronos-lead`, entorno `production`.

| Recurso | Qué es |
|---|---|
| `postgresql-database-rwwdxz…` | `postgres:17-alpine`. Base `postgres`, usuario `postgres`, puerto 5432, red `coolify` |
| `chronoslead-crm:main-fts5…` | La app. Repositorio **público**, rama `main`, build pack `dockerfile`, puerto 3000 |
| Volumen | `…-chronoslead-data` montado en `/data` |

**Postgres 17 y no 16** como fija el compose del upstream: así producción y el
desarrollo local corren la misma versión. Las migraciones son SQL corriente.

| Dirección | Qué sirve |
|---|---|
| `admin.chronoslead.com` | Panel del operador. También es `APP_BASE_URL` mientras dure la prueba |
| `creativo-4d-group.chronoslead.com` | El CRM del primer cliente de la plataforma |
| `chronoslead.com` + `/app/*` | **El sistema anterior, intacto.** No se tocó |

Los `www.` de esos dos subdominios los agregó Coolify solo y se borraron:
`www.admin.chronoslead.com` tiene dos etiquetas antes del dominio y la
resolución lo rechaza a propósito (aceptar `a.b.dominio` dejaría que un host
inventado cayera en un tenant real).

**`nuevo.chronoslead.com` se descartó.** La idea era un subdominio de pruebas,
pero aquí todo subdominio no reservado **es un cliente**: habría sido «el
cliente llamado nuevo» y mostraría «esta instancia no existe». Las reservadas
están en `src/lib/tenant/host.ts`, y solo tres hacen algo: `admin`, `alta` y
`www`.

### Variables

14 en la app, en runtime. Las de plataforma (`EDITION=cloud`,
`BASE_DOMAIN=chronoslead.com`, `PLATFORM_SUPERADMIN_EMAILS`,
`LANDING_ORG_SLUG=creativo-4d-group`, `DIAS_DE_GRACIA=7`) no existen en el
upstream. **Sin `OPENROUTER_API_TOKEN` a propósito**: la decisión de producto
es una llave por organización, guardada cifrada desde Ajustes → IA.

Fuera, también a propósito: `WA_MOCK_ENABLED`, `META_GRAPH_BASE_URL`,
`OPENROUTER_BASE_URL` (simuladores), y `MEDIA_DIR`/`PROVISION_DIR`, que la
imagen ya trae.

### Lo que se encontró en el camino

**Las herramientas de alta no viajaban en la imagen** (arreglado en 110). En
plataforma no hay registro público: la primera cuenta se crea con `provision`,
y ese guion solo existía como código fuente. El despliegue habría quedado sano
y sin forma de que entrara nadie — ni el cliente ni el operador, que necesita
una cuenta de usuario para llegar al panel. El upstream no lo sufre porque ahí
el primer registro crea la organización; esa puerta es justo la que
`EDITION=cloud` cierra.

**La guía de despliegue ya existía** (`INSTALL-IA.md`, escrita para que la siga
una IA) y se estaba redactando otra en paralelo. Lo detectó el dueño
preguntando. La regla quedó en `CLAUDE.md`.

### Cómo se probó

- `GET /api/health` → `{"ok":true,"version":"1.6.0","commit":"b2798aa",…,"mediaWritable":true}`.
  **`mediaWritable:true`** es la comprobación del upstream de que el volumen
  quedó montado: en `false`, los adjuntos y logos se pierden en cada despliegue
- `admin.chronoslead.com` sirve la entrada; con sesión de superadmin, el padrón
- `creativo-4d-group.chronoslead.com` daba «esta instancia no existe» **antes**
  del alta y la pantalla de entrada **después**: el alta es lo único que cambia
- Un subdominio inventado → 503, ni llega a la app
- `chronoslead.com` y `chronoslead.com/app/login` → 200 durante todo el proceso
- Los dos recorridos completos, hechos por el dueño: entrar al CRM del cliente,
  y entrar al panel con el mismo usuario
- `node provision.mjs` dentro del contenedor creó la organización y escribió el
  enlace en `/data/.provision/` — lo que cerró la verificación pendiente de 110
- Ajustes → IA: «Probar conexión» correcta (1525 ms), llave `…33a9` guardada
  cifrada

**El guion de aislamiento NO se corrió contra producción**, y no debe: siembra
sus propias organizaciones —quedarían en la base real— y da por encendidos los
simuladores. Es un gate del código y vive en local.

### Pedido del dueño: manual de alta de un cliente (2026-10-21)

Creativo 4D Group es el **primero** de varios: siguen The Student Store, Castel
Muebles y los demás. Cada uno se configura igual, y hoy ese procedimiento solo
existe en esta conversación.

Hace falta un **manual paso a paso** para que cualquiera del equipo pueda dar de
alta una instancia —con Claude Code al lado, pero sin depender de que alguien
recuerde el orden—. Cubre el recorrido completo, desde cero:

1. Alta de la organización (`provision.mjs`) y entrega del enlace de primer
   acceso al cliente
2. Primera entrada del cliente: elegir contraseña, qué ve, los cuatro pasos de
   la guía de inicio
3. Proveedor de IA: llave propia por organización, probar conexión
4. El agente: nombre, tono, instrucciones, escalado, saludo
5. La base de conocimiento: qué va en bloques y qué en preguntas/respuestas, y
   **por qué los datos duros van ahí y no en las instrucciones**
6. La agenda: franjas, duración, respiro, aviso, ventana y **zona horaria**
7. El conector de reunión (Zoom o Google) y cómo crear sus credenciales
8. Canales: WhatsApp, y después Instagram/Facebook
9. El Laboratorio antes de encender el agente
10. Encender, y qué revisar la primera semana

Lo que se aprendió configurando Creativo 4D va en ese manual, no en la memoria
de nadie: el campo Tono es de una línea y se come los saltos; la zona horaria
nace en Ciudad de México; Zoom llama `:admin` a sus permisos; el cuarto permiso
de Zoom es el que rompe «Probar».

El material de Creativo 4D sirve de **ejemplo trabajado** del manual, pero el
contenido comercial de cada cliente vive fuera del repo: este es público.

**Escrito el 2026-10-22**: [alta-de-cliente.md](alta-de-cliente.md), con los
doce pasos y su lista de control. Le entró un paso que no estaba en el pedido
original y que es el que más muerde — el **2 · agregar el dominio en Coolify**.
El 503 de un subdominio inventado ya estaba anotado arriba como comprobación de
que un host inventado no cae en un tenant real; lo que faltaba era decir la otra
cara: **ese mismo 503 le pasa a un cliente legítimo** hasta que alguien agrega
su dominio a mano y despliega.

### Hallazgo: las personas del Laboratorio son de una ferretería (2026-10-21)

Las seis personas de `src/server/lab/personas.ts` traen **guiones fijos**
escritos para la demo de Vocero, la Ferretería El Martillo: preguntan por
martillos, desarmadores, lijadoras, pintura y tiner.

En una instancia de un solo negocio eso es un detalle. **En una plataforma es
una pieza que falta**: a The Student Store y a Castel Muebles les van a aparecer los
mismos clientes simulados preguntando por martillos.

Lo que el Laboratorio sí mide con esos guiones es valioso y no hay que perderlo:
**si el agente inventa**. En la corrida de Creativo 4D (score 100 sobre 5 casos;
uno sin veredicto porque el juez no respondió válido) quedó probado que Fourdy
no se inventa una política de garantías ni el precio de un galón de pintura, y
que escala con la frase configurada.

Lo que NO mide es el comportamiento comercial propio de cada negocio. Para
Creativo 4D: los cinco factores de calificación, el filtro económico y —la
regla que más importa— **no ofrecer horarios antes de validar la inversión**.
Ninguna de las seis personas lo toca.

Opciones, para cuando se decida: personas por organización (configurables desde
la app, como el conocimiento), o un segundo juego de personas genéricas B2B que
no asuma catálogo de productos. La primera encaja con el resto de la
plataforma; la segunda es más barata y no resuelve el caso general.

Relacionado con el manual de alta: cada cliente nuevo se va a topar con esto.

### 2026-10-21 — La primera conversación real, y lo que enseñó

Un prospecto simulado por el dueño, por WhatsApp, de punta a punta. El agente
hizo descubrimiento antes de vender, no se apuró, y **creó una reunión de Zoom
real**. La cadena completa funciona. Lo que falló, falló en lugares que ni el
Laboratorio ni las pruebas unitarias podían ver.

#### Lo que se arregló en configuración, el mismo día

| Qué | Causa |
|---|---|
| Preguntaba «¿Meet o Zoom?» y mandaba un enlace de Zoom | El conocimiento decía «primera opción Meet o Zoom», heredado del manual del dueño. Pero hay **un solo conector configurado**: ofrecía algo que no podía cumplir |
| La lista de horarios no seguía lo que pedía el cliente | Ver abajo: es del núcleo. Se mitigó explicándole al agente cómo funciona la lista |

#### Hallazgos del núcleo

**Una nota de voz corta el turno.** El audio entra sin texto, el modelo recibe
un turno vacío y responde vacío; el sistema lo toma como fallo del proveedor y
pausa la IA. `[agente] falló del proveedor (raw): respuesta del proveedor sin
contenido`. En este mercado la gente manda audios constantemente.

**La lista de horarios no puede seguir la conversación.** `offer_slots` solo
acepta un texto de introducción: el sistema registra **todo** el catálogo pero
muestra siempre los más próximos. Si el cliente pide otro día, el agente lo
dice bien en prosa —lee el catálogo real, no inventa— y la lista visible lo
contradice. Falta un parámetro para decir qué mostrar.

**Zoom no sincroniza con Google Calendar las reuniones creadas por API.**
Probado con todo configurado: integración conectada con permiso de escritura y
sincronización bidireccional encendida. La cita no aparece. Editarla a mano en
el portal de Zoom **sí** la empuja. El comentario de `agenda-connectors.ts`
—«Zoom sincroniza con el calendario del dueño por su cuenta, si él lo configuró
allá»— resultó optimista.

#### La regla que fijó el dueño: la IA no se apaga sola

Hoy `applyHandoff` acepta cinco motivos —`manual_reply`, `cliente`, `modelo`,
`error`, `ventana`— y **los trata a todos igual**: marca el handoff y la IA se
calla. Pero en cuatro de los cinco **nadie tomó la conversación**.

> Lo único que debería callar a la IA es que una persona haya respondido de
> verdad.

Fuerza del argumento: la conversación de hoy murió por `error`, y el prospecto
mandó **tres mensajes de texto más**. Con esta regla, esos tres habrían
despertado al agente — el bug del audio habría sido un tropiezo y no una
conversación perdida.

Ya hecho en configuración: al escalar, el agente avisa qué pasa, cuándo le
responden y que sigue disponible. Después de escalar queda **disponible pero no
insistente** — «respondés cuando te hablan; no insistís cuando no». Si el
cliente pidió expresamente una persona, confirma y deja de llevar la charla.

Falta en código: que `error` y `ventana` no pausen la IA.

#### Pedidos de producto del dueño, por orden

1. **Aviso de handoff por WhatsApp**, con plantilla aprobada por Meta. Es el
   único con espera ajena: la aprobación no depende de nosotros
2. **Banderita roja** en la Bandeja. Hoy «Atención humana» se ve igual de neutra
   que «Nuevo»: lo urgente y lo rutinario parecen lo mismo
3. **Check de «la tomé yo»**, con nombre y hora — «tomada por David, 14:20» —
   para que dos personas no se pisen
4. **Transcripción de audios.** El dueño: «hoy ya es casi un commodity; si
   nuestra gente no hace eso, se queda muy atrás»
5. **La insignia del commit** no debería verla el cliente. Es información de
   operador. Forzar un `commitVerified` falso sería peor que el aviso actual

La cadena de los tres primeros: el aviso te trae, la banderita te dice dónde, el
check evita que se pisen.

### Avisos al equipo: un mecanismo, muchos disparadores (2026-10-22)

El dueño pidió dos avisos en días distintos, y son la misma pieza:

| Disparador | Aviso |
|---|---|
| Una conversación escaló a atención humana | quién espera, desde cuándo y por qué |
| Un directivo consultó por el servicio (caso The Student Store) | quién es, de qué institución, qué pidió |

Los dos son **mandar una plantilla a un número interno con datos de la
conversación**. No son dos desarrollos: es uno —el canal de avisos al equipo—
y cada aviso nuevo después es configuración.

La plantilla `aviso_atencion_humana` ya está **aprobada por Meta** (22-oct).

**Regla de ejecución, no negociable:** si el agente le dice al cliente «ya
estoy avisando al equipo», el aviso tiene que haber salido ANTES de prometerlo.
Es la misma disciplina que la agenda, que nunca confirma una cita antes de que
el calendario la registre. Prometer un aviso que falló es peor que no
prometerlo: el cliente se queda esperando y nadie se entera.

El caso de The Student Store le agrega valor comercial: un director que consulta
por el comedor de su colegio es un contrato entero. Sin el aviso, ese lead
depende de que la persona haga un segundo esfuerzo —escribir a otro número—.
Con el aviso, el equipo puede tomar la iniciativa.

### Bandeja unificada, verificada en vivo (2026-10-22)

WhatsApp, Instagram y Messenger entrando a la misma bandeja, con su distintivo
de canal y su contador. Probado mandando un mensaje real por cada uno.

| Canal | Cómo entra | Cuenta |
|---|---|---|
| WhatsApp | Cloud API de Meta, directo | +595 987 550109 |
| Instagram | Zernio | `@creativo4dgroup` |
| Messenger | Zernio | página `Creativo 4D` |

Para encenderlo hicieron falta dos cosas: `CHANNELS=whatsapp,instagram,messenger`
en el despliegue, y **una sola API key de Zernio** —la misma para los dos
canales, porque la llave es de la cuenta y no de la red—. El webhook lo da de
alta el CRM en Zernio al conectar, limitado a las cuentas del negocio, sin
tocar los webhooks que esa llave tenga de otras herramientas.

**Entran los mensajes directos; los comentarios de publicaciones no.** Eso
sigue siendo una pieza que falta, y en campañas de Meta buena parte de la
interacción son comentarios.

### Una respuesta buena, descartada por no venir envuelta (2026-10-21)

Fernando mandó una nota de voz y se quedó sin contestar. La conversación
escaló a humano por `error`. En los logs del contenedor:

```
[agente] fallo del proveedor (raw): sin JSON extraíble
(raw=Entiendo. ¿Con qué agencia o de qué forma están manejando ahora las
campañas, y qué sentís que les está faltando para que funcione mejor?)
```

**La transcripción funcionó y la respuesta era buena.** Lo único que faltó fue
el envoltorio: el agente le pide al modelo un objeto JSON con la acción a
tomar, el modelo escribió la frase suelta, los tres reintentos de `chatJson`
volvieron igual, y la frase se tiró.

Eso contradice la Definición de Hecho de este mismo repo: «un hipo del
proveedor nunca tumba el turno». El reintento estaba, la extracción robusta
estaba; lo que faltaba era el último escalón — **si después de todo eso hay
una frase utilizable, usarla**.

Arreglado en `src/server/ai/rescate.ts`: `chatJson` ahora devuelve el último
`raw` también cuando falla, y el pipeline manda esa frase antes de escalar.
Con tres candados, porque no todo crudo es una frase:

| Se descarta | Por qué |
|---|---|
| Empieza con `{`, `[` o ` ``` ` | Es el envoltorio a medio escribir, no una frase |
| Menciona `json`, `"action":`, `schema`, `esquema del` | Delata la maquinaria; un cliente nunca tiene que leer eso |
| Pasa de 1200 caracteres | No es un mensaje de chat, es otra cosa |

El test usa la frase textual del log de producción, la que se perdió.

#### PROBADO EN VIVO (2026-10-23) — y lo que destapó

El rescate **actuó dos veces** en una sola conversación real, en los registros
del contenedor:

```
[agente] el modelo contestó sin JSON; se rescata la frase
(raw=Perfecto, ya veo el panorama. Lo que pasa es que sin un sistema de
seguimiento estructurado, esas oportunidades se pierden en el día a día…)

[agente] el modelo contestó sin JSON; se rescata la frase
(raw=Perfecto. Para saber si estamos dentro del rango que están evaluando,
nuestras implementaciones parten de un setup de G. 12.500.000 y un fee desde
G. 4.000.000 mensuales. ¿Ese nivel de inversión está dentro de lo que
contemplan para resolver esta parte del negocio?)
```

Las dos se habrían perdido. La segunda es **la pregunta de calificación con
los precios**: el turno donde se decide si hay negocio.

**Pero dos veces en una conversación no es un hipo, es una tendencia.** Y la
causa ya estaba documentada en el código, en 029: *«las respuestas anteriores
del agente llegan como texto plano, y con ellas a la vista el modelo contestaba
en texto plano»*. El `TURN_FORMAT_REMINDER` se agregó para eso y **no alcanza**.

El precio de que no alcance: cada rescate quema los **3 intentos** de
`MAX_ATTEMPTS`, y cada intento manda el contexto entero —prompt, KB completo e
historial—. **Un turno rescatado cuesta ~3× uno normal**, en tokens y en
demora. El cliente no lo ve; la factura sí.

**Hipótesis para atacar la causa, sin probar:** el historial mapea los turnos
del agente a su `text` pelado, así que el modelo ve su propia voz en prosa y la
imita. Devolvérselos con la forma que se le pide —`{"action":"reply","text":…}`—
reforzaría el patrón en vez de contradecirlo. Es una hipótesis: hay que medirla
antes de creerle.

### Cuánto corta un despliegue (2026-10-22)

El dueño preguntó si actualizar corta las conversaciones. Lo que dice el
código, no la intuición:

- **Nada de lo que ya llegó se pierde.** El entrante se guarda en la base
  —otro contenedor, que no se reinicia— antes de que el agente piense nada.
- **Hay una ventana de 6 segundos.** `AGENT_COALESCE_MS` (`src/lib/env.ts:59`)
  es la espera a propósito para juntar varios mensajitos en una sola
  respuesta, y vive en un `Map` en memoria del contenedor
  (`src/server/ai/pipeline.ts:60-69`). Si el contenedor se reemplaza justo en
  esos 6 s, ese mensaje queda guardado **sin respuesta automática, y nadie lo
  reintenta**.

Seis segundos dentro de un despliegue de minutos: poco probable, no
imposible. Mientras no haya reintento al arrancar, la práctica es desplegar
sin nadie escribiendo y mirar la bandeja justo después.

**Y además hay un segundo hueco, que no estaba en el código sino en el
cambio de contenedor.** Medido en el despliegue de `2210f14` con dos sondas
independientes consultando `/api/health` cada segundo, 862 mediciones:

| | |
|---|---|
| Duración del build | 6 min (el anterior, 8 min 58 s) |
| Ventana con problemas | **18:23:27 → 18:23:55, 29 segundos** |
| Dentro de esa ventana | 42 intentos: 21 bien, **21 con error 502** |
| Racha más larga sin contestar | 2 segundos |

No es un apagón limpio: durante esos 29 segundos el servidor **alterna**,
contesta uno sí y uno no. Es el repartidor de Coolify mandando tráfico al
contenedor viejo mientras lo desarma. El commit nuevo ya contestaba a los
**4 segundos** de empezar la ventana; lo que coletea es el viejo.

Lo que esto significa para la operación: **un webhook de Meta que caiga en
esos 29 segundos tiene ~50% de chance de recibir un 502.** Meta reintenta las
entregas fallidas, así que el mensaje debería llegar igual, con retraso —
pero eso **no está verificado en vivo**, es lo que documenta Meta.

Corrige lo que se había estimado antes de medir: el riesgo no eran 6
segundos, y el motivo era distinto al que se suponía.

**Segunda y tercera medición (mismo día): CERO.** Los despliegues de
`babf841` y `fef85ea` no tuvieron ni una medición caída. Así que **el hueco no es fijo**: a veces aparece y a
veces no, y decir «la ventana son 29 segundos» era convertir una medición en
ley. La forma honesta:

| Despliegue | Mediciones caídas |
|---|---|
| `2210f14` | 21 en una ventana de 29 s (~50 % de los pedidos) |
| `babf841` | 0 |
| `fef85ea` | 0 (incluye la migración `0025`) |

Lo que se puede afirmar con tres datos: **puede haber hasta medio minuto de
intermitencia, o ninguna.** La práctica no cambia —desplegar sin nadie
escribiendo y mirar la bandeja después—, pero el número sí: es un techo
observado, no lo que pasa siempre.

### El canal de avisos, y el motivo que estábamos tirando (2026-10-22)

Hasta hoy, cuando una conversación escalaba **no se enteraba nadie**: quedaba
marcada en la bandeja y publicada por SSE, y si nadie miraba la pantalla, el
cliente esperaba. Las escaladas que más valen son justo las de fuera de hora.

**El hallazgo que abarató el diseño.** La acción de escalar del modelo ya
llevaba el motivo en palabras (`actions.ts:23`, `reason`) y el pipeline lo
descartaba. El dueño pedía avisos por categoría —«quiere agendar una cita»,
«quiere visitar una propiedad», «un proveedor precisa respuesta por pagos»— y
la respuesta no era construir una taxonomía: era **dejar de tirar lo que el
modelo ya escribía**. Una lista de categorías queda corta ante el motivo
número cinco; el modelo no.

| Qué | Dónde |
|---|---|
| El motivo en palabras | `conversation.handoff_note` |
| A quién avisar | `organization.alert_phone` / `alert_name` |
| La decisión y el envío | `src/server/ai/aviso-de-atencion.ts` |
| El enganche | `applyHandoff()` |
| La pantalla | Agente → «Aviso de atención humana» |

Migración `0025`, puramente aditiva: tres columnas nulables.

**Las dos reglas que no se pueden romper, y por qué existen:**

`applyHandoff` escribía **sin mirar el estado previo**. Un cliente que manda
cinco mensajes a una conversación ya escalada habría generado cinco avisos.
Ahora lee antes de escribir y solo avisa el PASO a escalada.

El envío **jamás lanza**. Si Meta rechaza o la plantilla desapareció, se
registra y se sigue: la conversación del cliente no paga el fallo de su propia
notificación. Misma regla que la agenda con sus conectores.

**Alcance de esta vuelta: un destinatario por organización.** Cada aviso es una
conversación que Meta cobra; con cuatro destinatarios cada escalada cuesta
cuatro. Decisión del dueño. Queda anotado para después el **destinatario de
plataforma** —que la agencia se entere de las escaladas de todos sus
clientes—, que no es «un destinatario más» sino otro concepto: transversal, no
por organización.

### El canal de avisos, probado en vivo (2026-10-22, 23:12)

Dos pruebas reales contra producción, una por cada camino de escalada.

**Camino 1 — el cliente pide un humano.** Llegó el aviso con el motivo de
respaldo: «el cliente pidió hablar con una persona». Correcto: hay un
detector de intención (`matchesHandoffIntent`) que corre ANTES del modelo y
escala al instante sin gastar una llamada. El modelo nunca opina, así que no
hay palabras suyas — y para eso existe el texto de respaldo.

**Camino 2 — el modelo decide.** Se escribió «soy cliente y tengo un problema
con la factura de este mes». No cae en el detector, así que el modelo pensó,
decidió escalar y escribió su motivo. El aviso llegó diciendo:

> Motivo: **Cliente actual con problema de facturación**

**Eso confirma el hallazgo completo**: `action.reason` se escribe, se guarda en
`handoff_note` y llega al aviso. Las categorías que pedía el dueño existen sin
que nadie configure ninguna lista.

Verificado de paso, sin pruebas aparte: la hora sale en la zona del negocio
(23:12 reales, no la del servidor), y el teléfono dentro del `{{2}}` lo
convierte WhatsApp en enlace tocable — que era el motivo de ponerlo ahí: que
el aviso se pueda **reenviar** a alguien que no entra a la plataforma.

### Las categorías las decide Meta (2026-10-22)

Las tres plantillas quedaron aprobadas, y una se reclasificó sola:

| Plantilla | Mandada como | Quedó en |
|---|---|---|
| `reenganche_prospecto_frio` | Marketing | Marketing |
| `reenganche_consulta_pendiente` | Utilidad | **Marketing** |
| `aviso_atencion_humana` | Utilidad | **Utilidad** |

La que importaba para el canal de avisos se quedó en Utilidad, que era el
riesgo real: en Marketing, Meta limita cuántos mensajes recibe una persona por
día y **cualquiera puede darse de baja** — un canal de avisos que se apaga solo
es peor que no tenerlo.

La reclasificada solo cuesta más. Y Meta tiene razón: invitar a retomar una
conversación comercial **es** marketing. No conviene buscarle la vuelta.

### Lo que quedó andando al cerrar el 22-oct

| Qué | Estado |
|---|---|
| Transcripción de notas de voz | **Probado en vivo** |
| Rescate de respuestas sin envoltorio JSON | Desplegado; falta que el proveedor vuelva a fallar para verlo actuar |
| Canal de avisos de atención humana | **Probado en vivo, por los dos caminos** |
| Las tres plantillas de Meta | Aprobadas |
| La puerta del operador se presenta como tal | Desplegado |
| Manual de alta de un cliente | Escrito |

**Dos números, y no son intercambiables.** Confirmado por el dueño:

- `595 987 550109` — **ventas**. Es el del agente, y al que apunta la landing
- `595 976 260002` — **clientes actuales**. El agente deriva ahí los temas de
  cuenta y facturación, y eso es correcto

Salió de ver al agente derivar a un cliente al 976 y preguntar antes de
"arreglarlo". El número no está en el código: vive en la base de conocimiento,
así que es configuración del negocio y no se toca desde aquí.

### META_APP_SECRET cortó todos los mensajes entrantes (2026-10-23, 00:15)

Se agregó `META_APP_SECRET` en Coolify para activar la segunda cerradura del
webhook (la firma `x-hub-signature-256`). **Dejaron de entrar los mensajes.**
Un número nuevo escribió al 987 y no apareció en la bandeja.

Se quitó la variable, se volvió a desplegar, y los mensajes entraron de
inmediato. Confirmado con un mensaje real.

**Por qué estuvimos veinte minutos a ciegas, y es un defecto del código:**
cuando la firma no cuadra, el webhook devuelve `401` **sin escribir una sola
línea en el registro**. «No hay rastro» se lee igual que «no llegó nunca». Un
rechazo por firma tiene que gritar. **Arreglado esa misma noche en 119**
(`945ba35`), con `tests/unit/firma-rechazada.test.ts`.

**RESUELTO la misma noche (01:15).** La hipótesis era correcta: el secreto
copiado era de la app `ChronosLead` (id `2170205020228499`), la nueva, la que
se prepara para Tech Provider. La app suscrita al número es **`Creativo 4D CRM
Wapp`** (id `2836268363425327`), la vieja —se reconoce porque sus URLs legales
apuntan a `creativo4dgroup.com`, no a chronoslead.com—. Con SU secreto, los
mensajes entraron de inmediato.

**Las dos cerraduras del webhook quedaron puestas**: el segmento secreto en la
dirección y la firma verificada. **Probado en los tres canales**: WhatsApp,
Instagram y Messenger siguen entrando con la firma activa (los dos sociales
van por Zernio, que valida contra el secreto de la organización y no contra
`META_APP_SECRET`, pero se comprobó en vivo en vez de suponerlo).

Se probó en este orden a propósito: primero el registro del rechazo, después
el secreto. Así la prueba dejó de ser a ciegas — si fallaba, el registro lo
decía.

**La lección de proceso:** se presentó como «dos minutos» un cambio que puede
cortar toda la operación. No lo era. La prueba de un mensaje real ANTES de
cerrar es lo que lo detectó; sin ella, el primer lead de los anuncios se
perdía en silencio.

**Cuarta medición del hueco de despliegue: 34 mediciones caídas**, la mayor
hasta ahora. La serie completa: 21, 0, 0, 34. Confirma que es variable y que
el número no se puede prometer.

### El corte de dominio, hecho (2026-10-23, 01:50)

`chronoslead.com` pasó del sistema anterior a la plataforma. Con el OK
explícito del dueño, sin clientes en el sistema viejo y antes de lanzar los
anuncios: el mejor momento posible.

**La decisión que lo volvió de bajo riesgo: NO se tocó `APP_BASE_URL`.**

Se fue a leer para qué se usa de verdad, en vez de asumir que había que
cambiarlo. En producción hace dos cosas: arma la URL del webhook
(`webhook-url.ts:28`) y le pone protocolo y puerto a los enlaces de acceso —
y en producción no hay puerto. **El enlace de acceso no sale de ahí**: sale de
`slug + baseDomain` (`access-link.ts:201`).

Dejándolo en `admin.chronoslead.com`, los webhooks de Meta y Zernio siguieron
apuntando a un dominio que no se movió. **No hubo que volver a registrar nada**
— que era justo la parte capaz de dejar la operación sin mensajes entrantes.

| Paso | Detalle |
|---|---|
| 1 | Detener la app vieja. **Desmarcar «Run Docker Cleanup»**: venía activado y habría borrado su imagen, convirtiendo el rollback en una reconstrucción |
| 2 | Quitarle sus dos dominios. **Desmarcar «borrar el registro DNS»**: venía activado, y si Coolify tocaba el DNS el dominio dejaba de resolver |
| 3 | Agregar `https://chronoslead.com` a la plataforma. Coolify agregó el `www` solo, que `resolveTenantFromHost` ya trata como landing |
| 4 | Desplegar |

**Medido:** el apex estuvo ~4 minutos en 503 mientras construía, y `admin.`
tuvo ~20 segundos de intermitencia en el cambio de contenedor (502 y 200
alternados, el mismo patrón de siempre). Los webhooks nunca se cortaron.

**Verificado en vivo:** las cuatro direcciones en 200, las tres páginas legales
en 200 —las mira Meta para el App Review—, certificado Let's Encrypt del apex
válido hasta el 29-dic, los 14 botones de la landing apuntando a
`595987550109`, `/app/login` en 404, y mensajes reales entrando por **WhatsApp
e Instagram**.

**El sistema anterior quedó detenido, no borrado**, con su imagen y su base
(`chronos-lead-db`) intactas. Encenderlo y devolverle el dominio es cuestión de
minutos si hiciera falta.

### Media landing invisible, y nadie podía saberlo (2026-10-23, 02:10)

Apenas el apex pasó a la plataforma, el dueño abrió el sitio y vio texto
ilegible: blanco sobre blanco.

**Causa:** la landing usa `bg-ink` y `text-ink`, y este proyecto **no define
`ink`** — solo `brand.ink`, que es otra cosa. Tailwind descarta la clase en
silencio. `text-ink` parecía funcionar porque heredaba un color oscuro, pero
las tres secciones de `bg-ink` —una tarjeta, el cierre y **todo el pie**—
quedaban con fondo blanco y texto blanco encima.

Arreglado en `tailwind.config.ts` con `ink: "#0B0B0B"`. El valor sale del
propio archivo: `rgba(11,11,11,…)` aparece 12 veces en sus sombras. Literal y
no token del tema porque el sitio público es de un solo tema: no tiene una
sola clase `dark:`.

**La lección, que es de proceso y no de CSS:** estaba roto desde que se portó
la landing, y **no había forma de verlo**. La landing solo se renderiza en el
apex, y el apex lo servía el sistema anterior; las dos direcciones que tenía
la plataforma —`admin.` y el subdominio del cliente— muestran el panel y el
CRM, nunca la landing. **Nadie la había abierto jamás en esta plataforma.**
El corte de dominio no la rompió: la hizo visible.

Una página que nadie puede abrir se da por buena sin pruebas. El guion E2E
debería cubrir el apex, no solo los subdominios.

### Imágenes: dos agujeros distintos, uno barato y uno caro (2026-10-23)

El dueño preguntó por imágenes y resultaron ser **dos cosas separadas**. Vale
la pena no confundirlas: una es un defecto, la otra es una función.

#### A · El pie de foto que se tira (RECIBIR) — defecto, barato

Cuando un cliente manda una foto **con texto al pie** —«acá va mi comprobante
de 200.000»— ese texto **se captura y se guarda** (`mediaAsset.caption`, en
`src/server/inbox/ingest.ts`), y el **cerebro externo lo recibe**
(`src/server/brains/deliver.ts`).

**El agente incluido nunca lo ve.** Dos motivos, los dos comprobados:

1. `message.text` queda en `null`: la ingesta lee `msg.text?.body`, y una
   imagen de WhatsApp trae su texto en `msg.image.caption`, no ahí.
2. El historial del turno es un `select()` sobre `schema.message` **sin join a
   `mediaAsset`**, así que el pie de foto no viaja.

Resultado: el agente lee «[El cliente envió una imagen. No podés verla ni
escucharla.]» y **pierde lo que el cliente efectivamente escribió**. El dato
está en la base, sin usar.

Es el mismo tipo de fallo que el audio de 112: una pieza sana cuyo contenido no
llega al modelo. Arreglo: llevar el caption al historial y usarlo en
`contenidoParaElModelo`. Aditivo, sin migración.

> **No confundir con «ver» la imagen.** Esto no la mira: solo recupera el texto
> que el cliente escribió al lado. Para que el modelo vea la foto hace falta un
> conector de visión, con el patrón de `transcripcion.ts` — y con dos
> decisiones del dueño: cuesta más por mensaje, y esas fotos (un comprobante
> lleva número de cuenta) salen hacia el proveedor del modelo.

#### B · El banco de imágenes (ENVIAR) — función, cara

Lo que pidió el dueño: que el agente tenga **un puñado de imágenes de producto
y mande la que corresponde** a lo que le preguntan. Un vendedor con el catálogo
en la mano.

**No existe.** Las acciones del agente son siete y ninguna manda archivos:
`none`, `reply`, `update_lead`, `move_stage`, `handoff`, `offer_slots`,
`book_slot`.

Lo reutilizable ya está, y es más de lo que parece:

| Pieza | Dónde |
|---|---|
| Enviar imagen con pie, por WhatsApp | `sendMediaMessage()` en `src/server/inbox/send.ts` |
| Guardar el archivo | volumen + `mediaAsset` |
| **Enseñarle al modelo una lista para que elija una** | la agenda: `mapaDeHuecosParaModelo()` inyecta los huecos y el modelo elige por id |

Ese último es el hallazgo arquitectónico: **el mecanismo ya está probado en
producción**, solo cambia el contenido de la lista.

Lo que falta: dónde vive el banco (y la **descripción de cuándo mandar cada
una**, que es lo que el modelo lee para elegir), una pantalla para cargarlas,
inyectar el catálogo en el turno, la acción nueva validada contra el banco de
**esa** organización, y los guardarraíles (el Laboratorio no manda de verdad;
la ventana de 24 h; no repetir la misma foto).

**Dos a cuatro días**, y toca el modelo de datos — o sea **ciclo completo** por
el Principio VI: spec, plan y tasks antes de código. Para comparar: el audio
fueron ~300 líneas sin tocar la base.

**Versión barata que funciona hoy, sin código:** el agente ya puede poner un
enlace en su `reply`. Con las imágenes en una URL pública y una línea en la
base de conocimiento, manda el enlace. Convierte menos que una foto en la
conversación, pero sirve para medir si la gente realmente las pide antes de
gastar cuatro días.

**Para quién es:** no para Creativo 4D vendiendo CRM. Para **Castel Muebles**
(catálogo) y **The Student Store** (la foto del menú semanal). Es función de
plataforma para el cliente siguiente, no para el lanzamiento de esta semana.

#### C · El camino del medio: mandar por URL — el que no se había visto

La pregunta del dueño («si es una URL pública, ¿dónde alojamos las imágenes?»)
destapó una tercera opción que no estaba en el análisis.

Hoy `sendMediaMessage()` manda **subiendo el archivo** y pasando
`{ id: waMediaId }`. **La Cloud API de Meta también acepta
`{ link: "https://…" }`**: Meta busca la imagen y la entrega como **foto real**,
no como enlace.

Si eso funciona, el abanico deja de ser binario:

| Camino | Trabajo | Qué le llega al cliente |
|---|---|---|
| Enlace dentro del `reply` | **cero**, funciona hoy | un enlace |
| **Mandar por `link`** | chico: la acción nueva + el catálogo, **sin tabla ni pantalla de carga** | **la foto** |
| Banco completo en el CRM | 2-4 días, ciclo completo | la foto, y el cliente la sube desde la plataforma |

> **PENDIENTE DE VERIFICACIÓN HUMANA, y es bloqueante:** que Meta acepte `link`
> sale de su documentación, **no se probó contra este código**. Media hora:
> mandar uno de verdad y verlo llegar. Sin eso, el camino del medio no existe
> y no hay que planificar encima.

**Dónde alojar las imágenes**, de menos a más trabajo:

1. **La web del propio cliente.** Cero servicios nuevos, cero costo, las
   imágenes son suyas. Castel Muebles tiene sitio. Es la de arranque.
2. **Una ruta pública en el CRM, solo para la biblioteca.** Hoy no existe:
   `/api/media/[assetId]` va con `withAuth` y `scoped()` —correcto, ahí viven
   los adjuntos privados de las conversaciones—. Haría falta una ruta aparte,
   pública a propósito. Es parte del banco completo igual.
3. **S3 / R2 / Cloudinary: prohibido en el núcleo** por la Constitución II. Si
   un cliente ya usa uno y da la URL, es asunto suyo; el producto no se
   construye encima.

**Descartado: `chronoslead.com`.** El repositorio es **público**: las fotos de
un cliente quedarían a la vista de cualquiera. Y son de un cliente, no de la
plataforma.

**Google Drive no sirve**, que fue la intuición del dueño y es correcta: un
enlace compartido de Drive entrega **una página HTML**, no el binario. Meta
busca la imagen y encuentra HTML. Los trucos de enlace directo se rompen solos
y Google los limita.

#### Costo en tokens de cada opción (2026-10-23)

El dueño preguntó si esto le sale caro al cliente. El hallazgo de fondo:
**`renderKb()` inyecta la base de conocimiento ENTERA en cada turno** — sin
búsqueda, sin recorte (`src/server/ai/prompts.ts`).

| | ¿Cuesta? | Cuánto |
|---|---|---|
| Mandar la imagen | **no** | la foto no pasa por el modelo; este solo emite un id o una URL |
| El catálogo en el contexto | sí, por turno | 5 imágenes con descripción ≈ 50-100 tokens |
| La versión del enlace | sí, por turno | **casi lo mismo**: son líneas del conocimiento, que va entero |
| El pie de foto (A) | **no** | reemplaza el texto de relleno que ya se manda |
| Visión (leer la imagen) | **sí, y mucho** | cientos a más de mil tokens **por foto recibida** |

**La conclusión que decide:** entre el banco y la versión del enlace **el costo
de operar es casi el mismo**. La elección no es cara-vs-barata de operar, es
cara-vs-barata de **construir**. El único que cuesta de verdad operar es la
visión — de ahí que vaya apagado por defecto y por organización.

### El gate de aislamiento, corrido por fin: 39/45 y ningún agujero (2026-10-24)

Corrido dos veces con el mismo resultado, o sea reproducible: **39 de 45**,
seis fallos.

```
❌ la cookie de A en SU host funciona
❌ bandeja responde a ambas — A=500 B=500
❌ el mismo evento por la puerta de A SÍ entra en A
❌ B sigue entrando: solo se cortó quien debía
❌ el mensaje a una organización suspendida SE GUARDA
❌ al reactivar vuelve a entrar
```

**Los seis son UN solo problema, y es local.** En el registro de la app:

```
routine: 'errorMissingColumn'  →  GET /api/conversations 500
```

A la base de desarrollo **le faltan las migraciones nuevas**: no tiene
`organization.alert_phone`, la que agregó 117. La bandeja consulta una columna
que no existe → 500 → y a partir de ahí el guion no puede comprobar que los
mensajes llegaron ni que la suspensión cortó, así que esas cinco caen en
cascada detrás de la primera.

**Producción no lo tiene**: allá las migraciones se aplican al arrancar el
contenedor. Es la copia local la que quedó atrás.

**Lo que SÍ quedó probado — que era la pregunta de fondo:**

| Comprobación | |
|---|---|
| Un evento por la puerta de B con el número de A **no entra en A** | ✅ |
| …y tampoco aparece en B | ✅ |
| La firma de B no abre la puerta de A | ✅ |
| Una organización inventada no tiene puerta | ✅ |
| El login de A no muestra la marca de B | ✅ |
| El enlace de acceso de A no vale en el subdominio de B, ni dos veces | ✅ |
| La credencial de cerebro de A con el id de B no vale | ✅ |
| Un subdominio inexistente no filtra la marca de nadie | ✅ |

**Ninguno de los seis fallos dice que un cliente vea datos de otro.** El
aislamiento aguanta; lo que está roto es el entorno de desarrollo.

#### 45/45 — VERDE (2026-10-25)

Con el OK del dueño se respaldó la base (`pg_dump`, 123 KB) y se corrió
`corepack pnpm db:migrate`: **le faltaban 3 de 28 migraciones**. Tras
aplicarlas aparecieron `alert_phone` y `alert_name`, y las 8 organizaciones
quedaron intactas.

Una sola corrida del guion —la lección del 429— y:

```
✅ Aislamiento verde.     45/45 comprobaciones correctas.
```

Las 13 secciones corrieron, nada omitido (se verificó que «3-5» es una sección
combinada, no tres salteadas, y que no faltó ninguna credencial). Las cinco de
Suspensión y las cuatro de ESCRITURA por webhook —las que mandan— en verde.

**Queda confirmado lo que el 24-oct era solo hipótesis:** los seis fallos eran
el entorno local atrasado, no un defecto del producto. **La plataforma está
certificada para dar de alta al segundo cliente.**

### Lo que costó llegar hasta acá (2026-10-24)

Dos errores propios, anotados porque el segundo ya es patrón:

**1 · Se dio por ausente un Postgres que estaba corriendo.** Se buscó en el
puerto 5432, en el PATH, en `/Applications` y en Homebrew — las convenciones—
en vez de leer el `.env` del proyecto, que dice `127.0.0.1:5433`. Resultado:
114 MB descargados y 390 MB instalados al pedo, después borrados. El dueño
había dicho «para mí que ya había bajado Postgres» y tenía razón.

Es el tercer caso del mismo patrón —antes el logo y la guía de despliegue—:
**asumir la convención en vez de leer lo que el proyecto declara.** La
diferencia es que esta vez no lo detectó el dueño: lo detectó el propio
Postgres al chocar de puertos. La trampa quedó escrita en `CLAUDE.md`, no en
una nota suelta.

**2 · Se corrió el guion tres veces seguidas y chocó con el 429.** El producto
limita a 10 inicios de sesión cada 10 minutos por IP. Las corridas 2 y 3 no
midieron nada; hubo que esperar 11 minutos para tener una limpia. También
quedó en `CLAUDE.md`.

### El gate que manda no se puede correr en la Mac del dueño (2026-10-24, corregido)

> **Desmentido el mismo día.** Sí se puede: la base estaba instalada y
> corriendo todo el tiempo, en el puerto 5433. Lo de abajo se conserva porque
> explica cómo se llegó a la conclusión equivocada, pero **su premisa es
> falsa**.

`CLAUDE.md` es terminante: *«**El de aislamiento manda**: mientras no esté
verde, nada está Hecho»*. Son 34 comprobaciones de que un cliente **no ve ni
escribe** en los datos de otro — el corazón de ser plataforma.

**No hay rastro de que se haya corrido desde que la plataforma está viva.** Lo
único anotado es que no debe correrse contra producción, que es correcto:
siembra sus propias organizaciones.

Y no se puede correr aquí: **esta Mac no tiene Postgres ni Docker**
(comprobado: nada escuchando en 5432, sin `docker`, sin `colima`, sin
Postgres.app, sin fórmula de brew). El `.env` local sí tiene todo lo demás
—`EDITION`, `BASE_DOMAIN`, `WA_MOCK_ENABLED`, `BOT_API_KEY`—; falta la base.

**Desde la última corrida conocida entraron, entre otras, las specs 112, 114,
115, 116, 117, 118, 119 y 120 — y dos tocaron el esquema**: `alert_phone` /
`alert_name` (117, migración `0025`) y las 19 líneas de 119. El esquema y la
multitenencia son exactamente lo que ese gate protege.

**Proporción, para no asustar de más:** hoy hay **un** cliente real en
producción. Una fuga entre organizaciones no tiene a quién fugarse. El riesgo
es bajo ahora y **se vuelve serio con el segundo cliente** — o sea, antes de
dar de alta a The Student Store.

**Qué hace falta:** que el dueño instale **una** cosa en la Mac, una vez
—Docker Desktop o Postgres.app, las dos gratis— y a partir de ahí el gate se
corre solo, cuando haga falta. No se puede hacer por él: pide su contraseña.

### La base de producción no tenía copias de seguridad (2026-10-25)

Escribiendo el manual de operaciones se revisó Coolify → la base → Backups:

```
Schedules: 0     Enabled: 0     Total executions: 0
No scheduled backups
```

**Nunca se había hecho una copia, desde que la plataforma existe.** Con un
cliente en producción y varios por entrar.

Resuelto el mismo día, con el OK del dueño:

| | |
|---|---|
| Frecuencia | diaria, `0 3 * * *` |
| Retención | 14 copias · 30 días · tope de 2 GB |
| Primera copia | a mano, 129.21 KB, correcta |

La retención estaba en 0 —sin límite— y se fijó: sin tope, las copias terminan
llenando el disco del servidor.

**Sigue faltando la mitad: las copias son `Local`**, en el mismo servidor que
la base. Protegen del error humano, no de que el servidor desaparezca. Las dos
salidas, que se complementan: snapshots del proveedor del VPS (recuperan el
servidor entero) y copias a un S3 (recuperan los datos aunque el servidor no
exista). **Pendiente: averiguar si el VPS tiene snapshots activados** — se le
consultó a Kevin.

**La lección de proceso:** la pregunta «¿hay copias de seguridad?» no la hizo
nadie en meses. Apareció sola al redactar un manual de operaciones, que es
justamente para lo que sirven los manuales. Quedó como pregunta número 1 del
`metodo-de-trabajo.pdf`.

### Dos manuales en PDF, y una sesión paralela archivada (2026-10-26)

En `~/Documents/ChronosLead/` (fuera del repo, que es público):

| Archivo | Qué es |
|---|---|
| `manual-operaciones.pdf` | 14 páginas. Inventario de servicios, credenciales, rutina de vigilancia, manual de incidentes con los casos reales, riesgos conocidos, qué hacer si el dueño no está, y trabajo en equipo |
| `metodo-de-trabajo.pdf` | 5 páginas. Método genérico para cualquier proyecto |
| `generar-manual.py` | Convierte cualquier `.md` a PDF con la marca. Usa Chrome, no instala nada |

**Se descubrió una segunda sesión de Claude sobre la misma carpeta**:
«Chronoslead Nuevo (fork)», creada el 22-oct 19:25, activa hasta el 23-oct
07:06. **Es la que hizo las specs 117 a 120**, el lío del `META_APP_SECRET` y
el corte de dominio — lo que explica los commits que aparecieron sin que esta
sesión los hubiera hecho. Archivada el 26-oct: sin worktree que limpiar y todo
su trabajo ya commiteado y documentado.

**La regla correcta**, que se precisó tras una pregunta del dueño: el riesgo no
es tener varias conversaciones sobre la misma carpeta —leer y operar en
paralelo es inocuo—, sino **dos sesiones escribiendo los mismos archivos a la
vez**. Dar de alta un cliente ocurre íntegramente en paneles web y no toca el
repositorio.

### Titularidad de las cuentas (2026-10-27)

El manual de operaciones listaba los servicios pero **no a nombre de quién
está cada cuenta ni con qué correo se entra** — el dato que hace falta
justamente el día que el dueño no está. Se agregó la sección «Cuentas y
titularidad», deliberadamente **con los huecos a la vista**: un manual que no
menciona un servicio parece completo; uno que dice «por confirmar» obliga a
completarlo.

**Hostinger** (el proveedor del VPS, que tampoco estaba nombrado) estaba a
nombre de David con su correo personal. **Migrado el mismo día a
`creativo4dgroup@gmail.com`.** Cambiar el correo de la cuenta no toca el
servidor, el DNS ni la aplicación: solo mueve a dónde llegan los avisos de
vencimiento y los restablecimientos.

**Faltan Namecheap, Cloudflare, Meta, Zernio y Groq.** El orden lo da el daño:
primero las que apagan el servicio si se pierden.

### Copias de seguridad: las tres capas, cerradas (2026-10-27)

El 25-oct se descubrió que **no había ninguna copia**. Hoy quedaron las tres:

| Capa | Cada cuánto | Qué recupera |
|---|---|---|
| Local | 6 h | los datos |
| **Cloudflare R2** | 6 h | los datos, aunque el servidor no exista |
| **Snapshot de Hostinger** | semanal | la máquina entera, en 33 min |

**R2**: bucket `chronoslead-backups`, token de cuenta acotado solo a ese
bucket, retención 120 copias / 30 días / 2 GB. **Probado**: copia manual que
llegó, verificada del lado de Cloudflare (carpeta `data/`, 6 operaciones de
escritura, acceso público deshabilitado).

**Los snapshots del VPS ya estaban activos** y nadie lo sabía — otro dato que
vivía en un panel y no en el manual. Guarda solo los dos últimos.

**No se compró la mejora a snapshots diarios** (~3,50 USD/mes): de los datos
se ocupa R2 cada 6 h y la máquina casi no cambia. Lo único que se perdería con
uno de 7 días son los cambios de configuración de esa semana — el dominio en
Coolify de un cliente nuevo, dos minutos de rehacer.

**Sigue pendiente probar una restauración.** Una copia que nadie restauró es
una suposición.

### PHP2Shell: no nos tocó, pero por poco (2026-10-27)

CVE-2026-109618 y CVE-2026-109619, puntuación 9.2, **ejecución remota sin
autenticar**, explotadas activamente (CISA KEV desde el 26-oct).

**ChronosLead no usa PHP** — verificado, ni una línea. **Pero Coolify sí**
(Laravel), y Coolify controla el servidor entero.

Coolify parcheó en **v4.4.7** (21-oct, PHP 8.4.27). La instalación corre
**v4.5.0** (23-oct), posterior, **con actualizaciones automáticas activadas**.
O sea: protegido sin que nadie hiciera nada.

**Lo que esto dejó a la vista, y es lo que importa:** el panel de Coolify es
**alcanzable desde internet** en el puerto 8000 —comprobado desde fuera de la
red del servidor—. Un panel PHP abierto, con una ejecución remota circulando,
es hoy el riesgo más grande del sistema. Estaba anotado como «sin cifrar»;
esto lo asciende a urgente.

### El 1% intermitente no existe (2026-10-27)

Una corrida anterior mostró 13 fallos repartidos en 33 minutos, que no
coincidían con ningún cambio de contenedor. Se midió **2 horas seguidas sin
desplegar nada: 7.200 consultas, CERO fallos.**

Queda descartado: no hay inestabilidad de fondo. **Todas las fallas medidas
están atadas a los despliegues.**

### Corrección de método: se medía antes de tiempo (2026-10-27)

Dos veces se informó «cero caídas» en un despliegue, y era falso. La
comprobación se hacía al aparecer el commit nuevo — pero las interrupciones
empiezan **después**:

```
fde934c: commit nuevo 14:14:55 · fallas desde 14:15:31 (36 s después) · 28 s
473f95d: commit nuevo 17:45:23 · fallas desde 17:45:57 (34 s después) · 30 s
```

**No hubo ningún despliegue limpio.** La ventana es consistente: unos 30
segundos, siempre después de que la versión nueva ya contesta, mientras el
contenedor viejo se desarma y sigue recibiendo tráfico.

### Coolify sale de internet (2026-10-28)

El panel estaba en `http://2.25.159.85:8000`: puerto expuesto, sin cifrar, con
control total del servidor. Era el riesgo número uno.

**Kevin recomendó cerrar el puerto sin pantalla de autenticación.** Correcto
para quien vive en una terminal; no para este caso: el dueño **no tiene acceso
SSH ni lo usa**, así que cerrar el 8000 nos dejaba a los dos afuera, y el MCP
—que se quería configurar— necesita justamente una URL pública con HTTPS.

**Lo que se hizo**, y resolvió las tres cosas a la vez:

1. `coolify.chronoslead.com`, HTTPS, **con escudo de Cloudflare**. El comodín
   `*.chronoslead.com` ya existía y ya era proxied: no hubo que crear DNS
2. Se verificó que el subdominio entra por el **443 vía Traefik**, no por el
   8000 — la suposición que, de estar mal, nos dejaba afuera
3. Firewall de Hostinger por API (niega todo por defecto): **solo 22, 80, 443
   e ICMP**

```
ANTES                          AHORA
6 puertos abiertos             3
sin firewall                   niega por defecto
IP del servidor visible        oculta tras Cloudflare
contraseña en claro            cifrada
```

**Comprobado desde fuera, en el minuto:** landing, CRM del cliente y panel del
operador en 200; `coolify.chronoslead.com` en 302; 8000, 6001 y 6002 cerrados;
22, 80 y 443 abiertos. **Ningún cliente se enteró.**

**IPv6**: no se pudo verificar desde la máquina del asistente (sin IPv6). Se
comprobó desde un teléfono con datos móviles: el navegador se queda colgado
sin respuesta, que es el comportamiento correcto de un DROP — no revela
siquiera que haya algo escuchando.

**Dos cosas que esto dejó a la vista:**

- **La contraseña de Coolify no la tenía nadie.** Se descubrió al intentar
  entrar por el subdominio. El recupero por correo está **desactivado** (SMTP y
  Resend), así que la única vía habría sido la consola de Hostinger. Quedó
  guardada en el gestor, y **configurar el correo de Coolify sigue pendiente**:
  es el único sistema sin forma de recuperarse solo
- **El servidor tiene 41 actualizaciones de sistema pendientes.** No se
  aplicaron: pueden pedir reinicio y no era el momento

### El MCP de Coolify, conectado (2026-10-28)

Claude ahora opera Coolify **sin navegador**: ver estado, leer registros,
desplegar. Era el último lugar donde el dueño tenía que apretar botones.

- Endpoint: `https://coolify.chronoslead.com/mcp` — la misma URL pública con
  HTTPS que se creó al cerrar el 8000. Sin ese paso, esto no era posible
- Token **Read + Write + Deploy**, deliberadamente SIN *Root* y SIN
  *Read sensitive data*. Verificado campo por campo: los valores de las
  variables de entorno **no vienen en la respuesta** (el campo `value` está
  ausente, no vacío) y las llaves SSH privadas tampoco (`private_key`
  ausente; solo pública y huella)
- **El token caduca a los 30 días** (creado el 28-oct). Cuando caduque, el
  servidor va a arrancar con `AUTH_HEADER_REJECTED` y hay que crear otro en
  Coolify → Keys & Tokens → API tokens, con las mismas tres casillas

**La trampa que costó el primer intento:** el token quedó **pegado dos veces**
en `~/.claude.json` (100 caracteres en vez de 50, la segunda mitad idéntica a
la primera) y Coolify respondía `401 Unauthenticated`. Lo que lo delató fue
probar el token contra la API REST normal (`/api/v1/version`), no contra el
MCP: al fallar las dos, quedó claro que el problema era la credencial y no el
endpoint. **Al pegar un secreto a ciegas con `read -s`, verificar el largo
antes de dar por bueno el «listo».** El guion que se usó la segunda vez
comprueba el pegado doble, la forma y la respuesta de Coolify **antes** de
escribir el archivo: si algo falla, no toca nada.

**Dos límites del token con Write, que no son del token:**

- **La API de Coolify prohíbe los ajustes del servidor.** `is_metrics_enabled`
  devuelve `"This field is not allowed."`, y lo mismo vale para las
  actualizaciones automáticas de seguridad. `manage_server` solo acepta
  nombre, IP, puerto, usuario, llave, rol, proxy y tiempos. **Las métricas y
  la seguridad del sistema operativo se encienden a mano en el panel, no hay
  otra vía**
- **El modo automático de Claude Code bloquea los borrados**, sin importar lo
  que permita el token. Correcto: un borrado irreversible pasa por el dueño.
  Para hacerlos hay que salir del modo automático

### Se barrió la chatarra de Coolify (2026-10-28)

Tres recursos apagados que contaban como «falla» en el tablero de Coolify sin
ser nada. Un tablero que marca rojo permanente es un tablero que se deja de
mirar — el mismo defecto que tenía la lista de pendientes.

| Borrado | Qué era |
|---|---|
| app `chronoslead` | Del repo viejo `davidrjirasek/chronoslead`, rama `008-crm-piso-minimo-diseno`, creada el 18-sep. **Sin dominio**: inalcanzable. Cero volúmenes |
| `evolution-api-myjhc…` | Pasarela de WhatsApp de prueba, 21-oct |
| `evolution-chronoslead` | Ídem. Hoy el CRM habla directo con la API de Meta |

Las dos `evolution` llevaban **tres volúmenes cada una**
(`evolution-instances`, `postgres-data`, `evolution-redis`). Se borraron con
sus volúmenes, con el OK explícito del dueño, porque
`delete_unused_volumes: false` en el servidor: **los huérfanos no se limpian
nunca solos.** Primero se informó «ninguna tiene volúmenes» y era falso —
cierto para la app, falso para los servicios.

**Comprobado en vivo:** los tres dominios en 200 después del borrado, y el
resumen de infraestructura con **cero recursos en falla por primera vez**.

**Lo que NO se tocó, y por qué:**

- **`n8n`** — corriendo y sano, es del dueño y está en uso
- **`chronos-lead-db`** — se sospechaba que era la base de la app vieja. No lo
  era: adentro tiene la base **`otra_dimension`**, de otro proyecto del dueño,
  creada el 17-sep. Corre sana, `is_public: false`, y **no tiene ninguna copia
  de seguridad programada.** Decisión pendiente del dueño: si va a seguir,
  merece el mismo plan de 6 horas + R2 que la de ChronosLead

### Qué dice el servidor de sí mismo (2026-10-28)

Leído con `get_server`, y corrige dos cosas que esta bitácora dejó sonando
peor y mejor de lo que son:

```
41 actualizaciones pendientes · DE SEGURIDAD: 0 · ¿pide reinicio?: NO
actualizaciones automáticas de seguridad: APAGADAS   ← el hueco real
disco: vigilado, aviso al 80%, revisión diaria 23:00
métricas (CPU/RAM/disco): APAGADAS  → no se pueden leer por API
Traefik 3.6.25 · hay 3.7.16 (actualización menor)
delete_unused_volumes: false · force_docker_cleanup: true al 80%
wildcard_domain: VACÍO
```

- **Las 41 actualizaciones no eran urgentes**: ninguna de seguridad, ninguna
  pide reinicio. Lo que sí importa es que **las automáticas están apagadas**:
  cuando salga una que cuente, nadie la va a aplicar
- **El disco no estaba a ciegas**: ya hay aviso al 80% y revisión diaria. Las
  métricas apagadas impiden *leer* el número, no vigilarlo
- **Traefik enruta todos los dominios de los clientes.** La subida a 3.7 va
  después de dar de alta a los clientes nuevos, no antes

Dos detalles del camino, para la próxima:

- Cloudflare responde **403 error 1010** a `urllib` de Python por su firma de
  navegador. Las pruebas contra el dominio hay que hacerlas con `curl` y un
  User-Agent normal
- El archivo del MCP vive en `~/.claude.json`, **fuera del repo** — no se
  versiona y no viaja a otra máquina. Y `.mcp.json`, que sí estaba versionado,
  se quitó del repo: es público

### El campo «Wildcard domain» del servidor (2026-10-28)

Visto de paso en la configuración del servidor en Coolify. **Si funciona como
parece, eliminaría el paso 2 del manual de alta** —agregar a mano el dominio
de cada cliente—, que es la trampa que más muerde en cada alta. Sin verificar.
Es la mejora operativa más grande detectada hasta ahora.

> **Al 28-oct el campo está VACÍO** (`wildcard_domain: null`, leído por el
> MCP). Y la esperanza de arriba está **sin comprobar**: hay que confirmar si
> el campo hace enrutado comodín de verdad —que Traefik acepte cualquier
> subdominio— o si solo **autogenera un dominio por defecto al crear un
> recurso nuevo**, que no resolvería nada. Son dos cosas muy distintas y la
> nota de arriba supone la buena. **No construir el alta sobre esto hasta
> probarlo.**

### El formulario de onboarding (2026-10-28, spec 127)

`onboarding.chronoslead.com` — un cliente que **todavía no existe** completa el
cuestionario de puesta en marcha por secciones, viendo cuánto le falta, y puede
cortar y volver con su enlace.

**Las tres decisiones que mandan sobre todo lo demás:**

- **El enlace es la credencial.** Sin cuenta ni contraseña: un cliente que aún
  no es cliente no debería registrarse para contarnos cómo trabaja. La llave va
  en la URL —y no en una cookie— para que pueda seguir desde otro dispositivo.
  No hay ninguna pantalla que liste formularios, así que tener una llave no
  revela que existan otras
- **Nunca crea cuentas.** El Principio VIII prohíbe el registro público y el
  autoservicio. Esto recoge respuestas; el alta la hace una persona. Si alguna
  vez el formulario termina creando la organización, eso es una **enmienda a la
  constitución**, no una mejora
- **La tabla no tiene `organization_id`,** y está declarado en el Constitution
  Check para que nadie lo lea como un olvido: el registro existe antes que la
  organización. Es capa de plataforma, como `organization` misma

**El subdominio se eligió `onboarding` y no `alta`**, por decisión del dueño:
`alta` ya es una puerta de la plataforma (`resolveTenantFromHost` devuelve
`kind:"alta"`) y no quería quemar un nombre que hace falta para otra cosa.
Quedó reservado además en `SLUGS_RESERVADOS`, como `coolify`.

Por dentro se llama **`cuestionario`**, no `onboarding`: ese nombre ya era la
guía de inicio DENTRO del CRM (`src/server/onboarding/guide.ts`). Dos cosas
distintas con el mismo nombre se confunden sí o sí.

### Lo que el gate NO atrapó (2026-10-28)

Tres fallos reales, ninguno visto por `typecheck`, `lint`, 1332 pruebas ni
`build`. **Los tres salieron abriendo el formulario en un navegador de verdad
y completándolo como lo haría el cliente.**

| Qué se veía | Qué era |
|---|---|
| Pantalla en blanco, «Application error: a client-side exception» | Un archivo `"use server"` **solo puede exportar funciones asíncronas**. Se exportaba también una constante y se importaba desde el componente. Compila callado y revienta en el navegador, **sin rastro en el registro del servidor** |
| Al primer guardado saltaba de la sección 1 a la **3** | El efecto que avanza dependía de la llave; al llegar la llave nueva corría otra vez con el mismo estado y avanzaba dos veces. El servidor guardaba bien: era solo la pantalla, y eso lo hacía más difícil de ver |
| Hidratación fallida en toda la página | El enlace para continuar se armaba con `window.location.origin` **durante el render**: el servidor dibujaba sin ese párrafo y el navegador con él |

Y dos más en el guion de lectura, que se habían dado por hechos sin ejecutarlo:
se quedaba colgado tres minutos después de imprimir —parecía que había
fallado—, y se comía el separador `--`, así que buscaba la llave `"--"`.

**La lección, concreta:** el gate del repo es necesario y no alcanza. Las cinco
fallas estaban en fronteras —servidor/navegador, guion/intérprete— que es justo
donde los tipos no miran. **Abrirlo y usarlo no es opcional.**

**Sin prueba automática:** el salto doble de sección. Es comportamiento de un
componente de React y el repo no tiene arnés para eso. Si vuelve, el primer
sospechoso son las dependencias de ese efecto.

### Precios 2026 y el encuadre comercial (2026-10-28, spec 129)

Los precios aprobados el 28-10 no estaban en ningún lado público ni en el
asesor. Se corrigieron los dos.

| | Decía | Dice |
|---|---|---|
| Landing | Desde ₲ 4.000.000 · setup ₲ 12.500.000 | Desde ₲ 6.500.000 · setup ₲ 12.000.000 |
| Asesor | lo mismo, en tres lugares | los tres planes completos |

**El riesgo no era el número, era la expectativa:** quien llegaba por la
landing calculaba ₲ 4.000.000, y el plan que **sí incluye al asesor** cuesta
6.500.000. Llegaba a la reunión 2,5 millones abajo.

Entró también la condición que no estaba en ningún lado: **12 meses, setup
bonificado; 6 meses, 6 cuotas sin intereses.**

Y un cambio de encuadre mayor que los precios: lo que se vende es el
**Sistema 4D**; ChronosLead es la **tecnología adentro**, no el producto. El
asesor decía lo contrario. La landing dejó de hablar de «un CRM», que es
justo lo que la regla comercial prohíbe vender.

### Tres cosas que esto enseñó sobre el asesor (2026-10-28)

**1 · Las instrucciones le pesan más que el conocimiento.** Las instrucciones
decían «no inventes una solución más barata: hoy no existe una oferta
definida para ese caso». Con el Plan Impulso ya cargado en el conocimiento, el
asesor **seguía descartando prospectos**. El conocimiento es la fuente de
verdad para los HECHOS; una orden de comportamiento la gana siempre. Al
agregar un plan nuevo hay que revisar las dos superficies, no una.

**2 · Se imita a sí mismo.** Probado en vivo: en la misma conversación donde
antes había dicho «el agente IA» y había supuesto que el prospecto era un
colegio, siguió diciendo las dos cosas **después** de corregir instrucciones y
conocimiento. Lee su propia voz en el historial y la continúa. Es el mismo
mecanismo que la respuesta en prosa (115). **Toda prueba de un cambio de
configuración se hace en una conversación NUEVA, o no prueba nada.**

**3 · Supone el rubro.** Sin que nadie se lo dijera, habló de matrículas y de
campañas de admisiones. A una concesionaria le habría preguntado por
matrículas. Se agregó una regla explícita de no suponer el rubro y preguntarlo.

**Una corrección de criterio, del dueño:** la primera versión de la regla de
lenguaje decía «nunca digas bot ni agente». Él la rechazó: si un cliente
pregunta «¿sos un bot?», negarlo es mentir, y mentir ahí destruye la confianza
justo cuando se está construyendo. Quedó como **preferencia** —se presenta
como «asesor IA»— **con honestidad obligatoria** si le preguntan directamente.
Probado en vivo: contesta «Sí, soy inteligencia artificial».

> **El Laboratorio no sirve para probar contenido.** Corre personas fijas con
> guiones genéricos —una pregunta el precio de un martillo— y las evalúa un
> juez. Prueba comportamiento. Para verificar precios o encuadre, hay que
> escribirle por WhatsApp.

### Decisiones de producto del 2026-10-29

Salieron de leer los briefs de Colegio Cerritos y ZA Group. **Varias las
corrigió el dueño y la suya era mejor.**

**Una oportunidad por contacto se queda como está.** El esquema tiene
`uniqueIndex("lead_contact_uq").on(contactId)`, y los dos briefs piden lo
contrario: una familia con varios hijos, un cliente que compra propiedad y
después climatización. La primera propuesta fue cambiar el modelo de datos.
**El dueño propuso algo mejor:** una familia que inscribe tres hijos no son
tres conversiones, es **una familia que convirtió con tres unidades**. Separar
las dos medidas es más correcto, no solo más barato:

```
conversión   8 familias de 30 entrevistas   ← la oportunidad
volumen      10 hijos inscriptos            ← un campo de la ficha
```

Contar 10 conversiones daría 33% de cierre en vez de 27%: un número que miente.

**No se cambia cómo se cuentan las ventas.** Resultados usa
`selectDistinctOn(leadId)`: toma el último desenlace de cada oportunidad en el
período, así que una recompra cuenta una vez. Cambiarlo movería el significado
de un número que el dueño ya mira, para todos los clientes. Con el modelo de
arriba no hace falta.

> Y aunque se quisiera: «cuántas» se puede (un cruce más en la consulta),
> «cuánto» no. El monto sale del lead ACTUAL y no hay histórico por evento;
> contar dos ventas duplicaría esa cifra.

**Varios pipelines: evaluado y pospuesto.** No existe el concepto; las etapas
cuelgan de la organización. Pasar a `organización → pipelines → etapas` toca
el esquema, el tablero, Resultados y el agente: uno o dos días con riesgo
sobre el embudo que los clientes ya usan. Forma pedida por el dueño para
cuando se haga: **nace con uno, y se pueden crear más con nombre propio.**

**Se esquiva con instancias separadas por unidad de negocio**, que además dan
embudo, agente y número propios:

| | |
|---|---|
| Colegio Cerritos | Una instancia. Extracurriculares y Campus como dato de la ficha |
| **EDI Cerritos** | **Aparte.** Tiene su propio número, sus tarifas y inscripciones todo el año |
| ZA Group | **Una sola**: su brief exige un número único para las tres unidades, y un número pertenece a una instancia |

El colegio deriva a EDI por conocimiento, igual que Fourdy deriva al número de
clientes. No hay que construir nada.

**Los briefs de los clientes reemplazan al cuestionario.** Los dos traen
tarifas, cronogramas, reglas de conversación y respuestas modelo: son el
cuestionario ya contestado, y mejor. Mandárselo sería pedirles lo que ya
dieron.

### La atribución, encendida (2026-10-29)

`ATRIBUCION=on` en Coolify y desplegado. Antes estaba apagada **sin que nadie
lo supiera**, y el dueño iba a lanzar anuncios al día siguiente.

Dos cosas distintas que conviene no confundir:

| | Estado |
|---|---|
| **Ver de qué anuncio llegó cada persona** (la tarjeta en la bandeja) | Siempre funcionó. No depende de la bandera (018) |
| **Reportarle a Meta quién convirtió** | Era lo que estaba apagado |

Sin lo segundo, Meta optimiza hacia lo único que ve —que alguien abra el
chat— y entrega el público más barato de hacer escribir, que rara vez compra.

**Falta un dato y no se pudo obtener:** el ID del dataset. El Administrador de
eventos de la cuenta muestra solo un origen de tipo app; el dataset de
mensajería es el de la cuenta de WhatsApp y se obtiene con
`POST {waba_id}/dataset`, que necesita el token de WhatsApp — cifrado en
producción. **WABA de producción: 3979964855646808.** Hasta que se pegue el id
en Ajustes → Anuncios, el interruptor está encendido pero no reporta nada.

### El primer cliente real: The Student Store (2026-10-29)

`the-student-store.chronoslead.com`. Alta hecha por el dueño desde el panel,
con el subdominio agregado en Coolify por el MCP — **el paso 2 sin que nadie
abriera Coolify**, por primera vez.

**Verificado entrando de verdad:** el operador entró con su cuenta de soporte
y vio el CRM **vacío** de ese cliente, no el suyo. Es el aislamiento
funcionando fuera del guion de pruebas, con una persona real.

**Hasta dónde llegó el alta, para no leerlo de más:** están los pasos 0 a 4
—cuestionario enviado, organización creada, dominio en Coolify, enlace
entregado y primera entrada—. **La instancia existe; el cliente todavía no
atiende a nadie.** Faltan la llave de IA, el agente, su conocimiento, la
agenda, el conector de reunión, los canales, el Laboratorio y encenderlo:
ocho de los doce pasos.

### Dos fallos que solo aparecen con un cliente real (2026-10-29, specs 133 y 134)

Ninguno dio error. El alta dijo que todo salió bien, las 1341 pruebas también,
y se descubrieron cuando una persona intentó entrar.

**1 · La cuenta de soporte nacía sin forma de entrar.** El alta la creaba con
`password: null` y solo le generaba enlace al dueño: una cuenta sin contraseña
y sin manera de ponerle una. El operador lo vio porque la pantalla lo devolvía
al login **sin decir nada** — correcto por seguridad (decir «existe pero no sos
miembro» confirmaría que el cliente existe), pero indistinguible de una
contraseña mal escrita.

**2 · «Generar enlace» era una ruleta.** Tomaba `.limit(1)` sobre los miembros
sin filtrar por rol: devolvía al dueño o al soporte según cuál saliera primero
de la base. Y como crear un enlace **invalida el anterior de esa persona**, se
podía dejar afuera al cliente creyendo que uno se lo generaba a sí mismo.
Ahora son dos botones y cada uno dice a quién.

**3 · La pantalla no decía de quién era la cuenta** (134). Decía «elige una
contraseña» y el nombre de la organización, nada más. Lo preguntó el dueño:
«fijo contraseña, ¿pero para qué usuario?». Importa más para el cliente que
para el operador: una empresa con varias personas no sabe cuál de sus correos
quedó como dueño.

> **El patrón, por tercer día seguido:** lo que el gate no ve está en las
> fronteras —servidor/navegador, alta/acceso, sistema/persona—. Las tres veces
> apareció usándolo, no compilando.

### Las pruebas no se corren junto al `build` (2026-10-29)

Dos veces en el día el gate dio rojo sin que nada estuviera roto: 5 pruebas
fallando por tiempo, con el `build` compitiendo por la máquina. Corridas solas,
1341 de 1341. El `build` tardó 2,4 minutos en vez de 80 segundos — la máquina
estaba saturada.

**Un gate que miente en rojo es tan dañino como uno que miente en verde:** la
próxima vez uno le cree menos. Corré `test` y `build` por separado, y el
aislamiento con el servidor levantado y nada más encima.

### La atribución, completa (2026-10-29, spec 135)

La cadena estaba rota en tres puntos y cada uno escondía al siguiente:

1. **El interruptor estaba apagado** y nadie lo sabía, con anuncios por lanzar
2. **El ID del conjunto de datos no se podía conseguir.** Buscado en la cuenta
   real del dueño: el Administrador de eventos muestra píxeles web, y el
   conector de anuncios devolvió dos píxeles viejos de otros proyectos. El
   conjunto de WhatsApp **no existía todavía**
3. El campo quedaba vacío, así que el interruptor encendido no reportaba nada

**La solución fue sacarle el trabajo a la persona.** `POST {waba_id}/dataset`
es idempotente y el CRM ya tiene las dos piezas —`waba_id` y token— desde que
el negocio conectó WhatsApp. Un botón, y el campo se llena solo.

**No es Embedded Signup**: ninguna ventana de Meta, ninguna cuenta ajena, y
**no hace falta el estatus de Tech Provider**. Lo preguntó el dueño y vale
dejarlo escrito, porque las dos cosas se parecen de lejos.

**El riesgo que la spec 016 dejaba abierto no se dio:** esa spec asume permiso
para PUBLICAR en el dataset, y crearlo podía pedir otro. Probado en vivo con la
cuenta real: **el token sí alcanza.** Vale para todos los clientes.

**Un fallo encontrado leyendo la salida de una prueba que pasaba.** La prueba
comprobaba que el token no viajara en la RESPUESTA, y pasaba. Al lado, en la
consola, el mensaje de error de Meta lo imprimía entero en el registro —
prohibido por el Principio I. Ahora se tapa dejando los últimos cuatro.

> **«En verde» no es «está bien».** Mirar solo el contador de pruebas habría
> dejado pasar un secreto a los registros.

### Varias agendas por instancia — evaluado, no hecho (2026-10-29)

Lo pidió Colegio Cerritos: **dos directores de admisiones**, uno para Inicial
a 3.º y otro de 4.º en adelante, **con el mismo horario**. La entrevista
preadmisional tiene que caer con el que corresponde al grado.

**Hoy no se puede:**

```sql
uniqueIndex("calendar_settings_org_uq").on(organizationId)  -- UNA agenda
```

Y `booking` no guarda a quién se asigna. Peor: la disponibilidad es
`horarios − citas`, sin concepto de capacidad, así que **una cita el martes a
las 10 con una directora tacha el martes a las 10 del otro director**. Con dos
personas de horario idéntico, se pierde la mitad de la capacidad justo en
temporada de admisiones.

**Dos atajos considerados y descartados, con su motivo:**

| Atajo | Por qué no |
|---|---|
| Anotar el director en la **ficha** y que el agente la lea | La ficha es de una FAMILIA, no del calendario. Para saber si un director está libre habría que leer todas las fichas y reconstruir dos calendarios a mano. Y da igual: `slot_taken` se lanza en el servidor **antes** de que el agente opine |
| **Capacidad 2** por hueco | Rompe apenas dos familias del mismo grupo piden el mismo horario: las dos irían a la misma directora |

**No hay media solución correcta.** El problema es que la disponibilidad se
calcula por organización y acá hay que calcularla por persona.

**Lo que haría falta:** una tabla de agendas por organización —horarios,
conector y enlace propios—, `booking` apuntando a una, el cálculo de huecos
por agenda, la pantalla de ajustes y el mapa de huecos que ve el agente. Más
la migración que mete la configuración actual en una agenda «principal».
**Dos o tres días, ciclo completo.**

**Y no es solo Cerritos:** un consultorio con dos profesionales, una
inmobiliaria con dos asesores, una clínica con varias especialidades. Es la
misma función.

**Mientras tanto, sin construir nada:** la agenda automática atiende un solo
grupo —en Cerritos, de 4.º en adelante, donde está el foco 2027 con BTI y
turno tarde— y el otro se deriva a una persona. Sin capacidad perdida y sin
prometer horarios que no existen.

### La agenda por recurso ya existe — en un paquete de Kevin (2026-10-29)

Lo que 130 evaluó en «dos o tres días» **ya está construido**, por el autor del
código base, sobre una versión casi hermana de la nuestra.

**Dónde:** `vocero-verticales-1.3.zip`, el arnés que Kevin usó en un webinar
para levantar barbería, spa, comida e inmobiliaria. Lo compartió el dueño el
29-oct. ~~El original está en `~/Downloads/`~~ — **movido el 30-oct a
`~/Documents/ChronosLead/`**, porque Descargas se limpia.

**Qué trae el CRM de ese paquete, que el nuestro no:**

```
agenda_resource           el barbero, la cabina — o el director de admisiones
agenda_service            servicio con duración, precio y descripción
agenda_resource_service   qué recurso ofrece qué servicio
booking.resource_id       la cita apunta a un recurso
unique(org, coalesce(resource_id,''), scheduled_at)
```

Esa última restricción es exactamente el problema de Cerritos: **una cita por
recurso y horario**, así que una directora ocupada el martes a las 10 no tacha
el martes a las 10 del otro director.

Y la puerta del cerebro ya lo contempla:
`GET /api/bot/availability?…&service=&resource=`, con sus errores propios
(`service_required`, `unknown_resource`, `resource_not_offering_service`).

**No está publicado.** Se revisaron las ~110 ramas del repositorio público de
Kevin: **cero coincidencias** de `agenda_resource`. Solo vive en ese zip.

| | |
|---|---|
| Versión del CRM del paquete | **1.5.0** |
| La nuestra | **1.6.0** |
| `upstream/main` | 2.6.1 — y **115 commits** que no tenemos |

Ser casi hermanas es lo que convierte «dos o tres días» en algo mucho menor.

**Licencia MIT, y permiso explícito.** El dueño habló con Kevin el 29-oct: se
puede usar y adaptar. Igual corresponde conservar su atribución, como ya hace
el resto del fork.

**Diferencia de arquitectura a tener presente:** en los verticales el agente es
un servicio FastAPI aparte («Nea») con su propia base, y habla con el CRM por
`/api/bot/*`. Nuestro agente es in-process. Pero **las tablas de agenda viven
en el CRM**, que es la parte que interesa.

~~**Siguiente paso, antes de tocar nada:** medir qué archivos hay que traer y
qué conflictos genera contra nuestra 1.6.0.~~ — **HECHO el 30-oct**, con los
números en la entrada siguiente.

~~**Falta revisar del mismo paquete:** el inventario de propiedades con foto de
la inmobiliaria~~ — **revisado el 30-oct: no conviene traerlo.** Ver la entrada
siguiente.

### La agenda de recursos, medida con números (2026-10-30)

La hora de análisis que pedía la entrada anterior. **Se leyó el paquete de
Kevin en una carpeta temporal aislada y no se copió ni una línea al repo** —
instrucción expresa del dueño. `git status` limpio al terminar, verificado.

**Lo primero: los números en crudo eran falsos.** Los archivos de Kevin tienen
fines de línea de Windows (CRLF), así que un `diff` normal marca *todo* el
archivo como distinto. Medido con `diff --strip-trailing-cr -w`:

| Archivo compartido | Líneas reales |
|---|---|
| `agenda/availability.ts` | **0 — idéntico** |
| `agenda/agent.ts` | 6 |
| `agenda/offers.ts` | 17 |
| `components/bookings/agenda-list.tsx` | 21 |
| `agenda/spread.ts` | 24 |
| `agenda/queries.ts` | 38 |
| `agenda/http.ts` | 41 |
| `agenda/context.ts` | 55 |
| `api/bot/availability/route.ts` | 150 |
| `agenda/service.ts` | **531** |
| | **733 en total** |

Que `availability.ts` sea idéntico importa: **el motor que calcula los huecos
no se toca.** Los recursos se resuelven alrededor de él.

Más 17 archivos nuevos (2.585 líneas), que no generan conflicto porque no
existen acá: `agenda/{catalog,catalog-admin,catalog-query,catalog-schemas,
resource-availability,resource-booking,errors,etapas}.ts`,
`components/settings/catalogo-client.tsx` (688),
`api/agenda/{resources,services,catalog,regreso}`, `api/bot/catalog`,
`lib/resource-colors.ts`.

**Dos hallazgos que abaratan el port:**

1. **Sus tres tablas nuevas ya traen `organization_id`.** No hay que
   retrofitearlas al aislamiento.
2. **Las columnas nuevas de `booking` son opcionales.** `resource_id` en NULL
   da `coalesce(resource_id,'') = ''`, con lo que el índice único es
   **exactamente el de hoy**. Un cliente que no cargue recursos no nota nada
   → cabe detrás de bandera, apagada por defecto (ADR-001).

De las 531 líneas de `service.ts`: 485 agrega, 46 quita. **Las 46 no
desaparecen** — mueve `BookingError` a `errors.ts` y el detector de
`unique_violation` a `resource-booking.ts`. Y **ninguna de esas 46 menciona
`scoped()`, `organizationId` ni `orgId`**: el trabajo de aislamiento no corre
riesgo en la fusión.

Los solapes que un índice no puede ver (una cita de 60 min que pisa la de las
17:30) los cierra él con `pg_advisory_xact_lock` por recurso.

**El inventario con fotos de la inmobiliaria: NO conviene traerlo.** Son 5.733
líneas en 22 archivos — un CRM de inmobiliaria entero (ficha, matching contra
requisitos del comprador, panel de coincidencias en la bandeja). Lo que de
verdad hace falta para Cerritos, The Student Store y Castel Muebles es mandar
imágenes y PDF, y para eso ya tenemos las dos piezas:

- `media_asset` **ya está en nuestro esquema**
- `src/server/inbox/send.ts` **ya manda `document` e `image`** (línea 522)

Falta que el agente decida mandarlo y un lugar donde el cliente cargue los
archivos. Cientos de líneas, no 5.733.

**Decisión del dueño (30-oct): se trae la agenda de recursos, DESPUÉS de las
altas.** Razón: Cerritos todavía no opera, así que las dos directoras no son
un problema hoy; las altas sí están frenando clientes que ya pagaron. El port
va por el carril completo —toca el esquema— y se despliega con la bandera
**apagada**, prendiéndola solo en Cerritos.

El análisis completo, en `~/Documents/ChronosLead/analisis-agenda-de-recursos.md`
(y su PDF). El zip ya está en `~/Documents/ChronosLead/`, fuera de Descargas.

**Pendiente de verificación humana:** no se corrió nada del código de Kevin.
Las líneas están contadas y el esquema leído; el comportamiento no se probó.

### Gobierno del equipo (2026-10-30, spec 136)

Salió de una pregunta del dueño mirando Ajustes → Equipo de The Student Store:
«si agrego a Dan como administrador, ¿tiene lo mismo que yo?». Sí lo tenía —y
al tirar del hilo apareció que ese panel y el de superadmin se venían arreglando
«de a poquito». Se pidió una auditoría antes de seguir parchando.

**La causa, en una línea:** ese panel se diseñó para Vocero —un negocio, un
dueño, dos operadores, sin personal externo y sin correo— y el fork le cambió
las cuatro premisas sin que el panel cambiara. No había modelo; había
acumulación.

#### Lo que la auditoría encontró

| # | Hallazgo | Por qué importaba |
|---|---|---|
| 1 | **No existía quitar a un miembro.** En ningún lado: ni panel de equipo, ni superadmin, ni base | Un empleado que renuncia conservaba acceso a la Bandeja para siempre. Único recurso: suspender la organización entera |
| 2 | **Un `admin` podía apropiarse de la cuenta del `owner`**: generaba su enlace de acceso, lo consumía y le fijaba contraseña. Consumirlo BORRA las sesiones de la víctima | Toma de control limpia, inmediata y sin rastro |
| 3 | `owner` no tenía ninguna facultad exclusiva: `canConfigure` lo igualaba a `admin` | La insignia «Propietario» prometía una autoridad que el código no respaldaba |
| 4 | `registrar()` era un `console.info` sin tabla | El único registro de quién generó qué enlace vivía en los logs del contenedor |
| 5 | `POST /api/settings/team` siempre creaba usuario: con un correo existente, 409 | Un cliente con dos empresas no podía poner a su empleado en la segunda |
| 6 | Ese 409 confirmaba si un correo estaba registrado | Enumeración de cuentas. **Se acepta**: quien la ejerce es un administrador ya autenticado y queda en la bitácora |
| 7 | El alta generaba enlace para el dueño **siempre**, sin la guarda que la 133 le puso a soporte | Fernando Barreto es propietario de seis organizaciones con un correo. Cada alta le dejaba vivo un enlace capaz de fijarle la contraseña — y abría las seis, no solo la nueva |
| 8 | El alta aceptaba **un** correo de soporte | La agencia son cuatro personas, y sumarlas desde adentro choca con la regla de rangos |

#### La regla, una sola

> **Nadie actúa sobre un rango igual o superior al suyo.**

`owner` 3 · `admin` 2 · `member` 1, en `src/lib/auth/rangos.ts` —en `lib/`
porque lo consultan los dos lados—. Cierra los hallazgos 2 y 3 juntos. Un
administrador tampoco puede **nombrar** administradores: si pudiera, esquivaría
la regla fabricándose un par.

Consecuencia aceptada: **el bloqueo del propietario siempre escala a
superadmin.** Es correcto — quien destrabe a la máxima autoridad de una cuenta
tiene que estar por encima de ella.

#### Qué quedó

| | Dónde |
|---|---|
| Rangos y la regla | `src/lib/auth/rangos.ts` |
| Operaciones del equipo | `src/server/equipo/gobierno.ts` |
| Soporte de la agencia (varios correos) | `src/server/equipo/soporte.ts` |
| Quitar, cambiar rol, enlace, bitácora, mis organizaciones | 4 rutas nuevas del fork |
| Alta unificada | +32 líneas sobre el archivo de upstream, tras `isCloud()` |
| Tabla `team_audit` | migración `0031`, **puramente aditiva** |

**Decisiones que conviene no deshacer:**

- **Quitar es quitar la MEMBRESÍA, nunca la persona.** Borrar el usuario dejaría
  las conversaciones huérfanas y lo sacaría de las otras organizaciones donde
  trabaja: es el mismo usuario. Quitar sí le borra las sesiones abiertas — si
  no, el que acabás de sacar sigue adentro hasta que se le venza.
- **La invitación con aceptación se descartó**, aunque la tabla `invitation`
  exista y esté conectada al plugin de Better Auth. Solo funcionaría con gente
  que ya tiene cuenta —es la única que puede entrar a ver el aviso—, así que no
  reemplaza al alta directa: le agrega un paso al único caso que estaba roto. Un
  empleador que suma a su empleado no le pide permiso. **Esa tabla queda muerta
  a propósito.**
- **La transparencia reemplaza al consentimiento:** cada persona ve a qué
  organizaciones pertenece, y la bitácora del equipo es visible para el cliente.
  Sin correo transaccional (lo prohíbe la constitución), es la única forma de
  enterarse de un cambio que uno no hizo.
- **Todo detrás de `EDITION=cloud`.** El panel de equipo es de upstream;
  amontonarle un sistema de identidad multitenant sería conflicto permanente.

#### El panel de superadmin

`enlaceDeAcceso` filtraba por rol y hacía `.limit(1)` **sin `ORDER BY`**: con dos
administradores devolvía uno indeterminado, y como generar invalida el anterior
de esa persona, se le podía romper el acceso a un compañero. Los miembros de
Bandeja, además, no podían recibir ninguno. Ahora se elige **por persona**, de
una lista con nombre, correo y rol.

Bloque nuevo **«Soporte de la agencia»**: suma varios correos como `admin` a un
cliente que ya existe. Era la única forma de resolver The Student Store, creada
antes de que esto existiera, sin pedirle al propietario que administrara nuestro
equipo.

#### Cómo se probó

- 1374 tests unitarios, incluidos 10 del modelo de rangos y 4 de la lista de
  correos. Seis tests de la 133 reescritos: pedían el panel de dos botones
- **Examen de aislamiento: 76/76**, con 24 comprobaciones nuevas. Todas llaman
  las rutas DIRECTAMENTE, no miran la pantalla: esconder el botón no protege
  nada, porque el pedido se repite a mano cambiándole el identificador
- Las que importan: un administrador no puede generar el enlace del propietario,
  ni quitarlo, ni degradarlo, ni fabricar otro administrador; un `memberId` de
  otro cliente responde **404, igual que uno inventado** —distinguirlos ya sería
  una fuga—; y el camino feliz, que un administrador **sí** destraba y quita a
  un miembro de Bandeja (una regla que cierra de más también está rota)
- Verificado a mano en `lvh.me` con el navegador: panel de equipo, panel de la
  contraseña con copiar y aviso, bitácora plegable, y los dos bloques nuevos de
  superadmin

#### Una trampa que costó una corrida

La primera versión del examen sumaba **el dueño de A** al equipo de B para
probar el caso de dos empresas. Eso lo volvió miembro de las dos **para
siempre**, y a partir de ahí su cookie pasó a valer en el host de B —con toda
razón, es lo que el producto promete— rompiendo las comprobaciones 2 y 6, que
miden a propósito el caso de alguien que NO es de la otra. Tres fallos que
parecían del producto y eran de la prueba.

Ahora usa un usuario descartable por corrida y lo borra al final: `✅ y la
corrida deja el equipo de B como lo encontró`. La base de desarrollo se limpió a
mano de la membresía intrusa y de cuatro usuarios de corridas viejas.

#### Dos fallos que solo aparecieron con las altas reales (2026-10-30)

Creando los siete clientes en producción, el mismo día del despliegue:

1. **La validación del alta seguía exigiendo UN correo de soporte.** El campo
   pasó a aceptar varios y el manejo se escribió para una lista, pero el esquema
   de Zod —que corre ANTES— conservaba `.email()`: pegar los cuatro correos del
   equipo daba «Ese correo de soporte no es válido: le falta el @». No se creó
   nada a medias; el formulario rechazó y listo.
2. **Todo el resultado salía en un bloque con un solo botón de copiar.** Lo
   notó el dueño: para mandarle a cada persona lo suyo había que editarlo a
   mano, y lo suyo suele ser un enlace que FIJA su contraseña. Mandar el bloque
   entero es repartirle a cada uno las llaves de los demás.

**Ninguno lo atrapó el gate, y el motivo es el mismo:** no había un solo test
que ejercitara la validación del alta ni la forma de su resultado. Los tests de
esa zona comprobaban el texto del código, no su comportamiento. Es el mismo
hueco de la 133, en otro lugar.

**Se arregló sin desplegar de urgencia:** las siete altas se hicieron con UN
correo de soporte y los otros tres se sumaron con el bloque «Soporte de la
agencia», que sí acepta la lista. Mismo estado final, sin corte extra. El
arreglo viajó después, con calma.

Ahora el alta devuelve **una línea por persona, con su destinatario**
(`DUEÑO (correo): …`, `SOPORTE (correo): …`) y el panel le pone a cada una su
propio botón; las que llevan enlace vivo salen resaltadas y las informativas en
gris, para distinguir de un vistazo qué hay que mandar.

#### Revocar accesos y el lanzador (2026-11-02, specs 137 y 138)

Las dos salieron de preguntas del dueño el mismo día, y la primera destapó un
agujero que el gobierno del equipo del 30-oct había dejado abierto.

#### 137 · Sumar sin poder quitar

Al preguntar «¿dónde creo y elimino admins?», la respuesta fue que **no se
podía eliminar**. Las seis acciones del panel de plataforma sumaban y ninguna
quitaba.

**Lo que eso significaba:** la regla de rangos impide que un administrador toque
a otro administrador, así que cuando alguien de la agencia se va, **nadie de la
agencia puede sacarlo**. El único con rango es el propietario de cada cuenta —
o sea, había que pedirle a Fernando que echara a nuestra propia empleada de sus
ocho empresas. Al revés.

Es el espejo exacto del hallazgo #1 de la 136, del otro lado del mostrador.

`quitarComoPlataforma()` en `src/server/equipo/gobierno.ts`, con la acción
`quitarSoporteDeCliente` en el panel. Decisiones:

- **Al propietario no se lo quita desde ahí.** Dejaría la cuenta sin dueño y las
  conversaciones sin a quién pertenecer. Si alguna vez hace falta, es una
  decisión distinta y no se resuelve con un botón.
- **Borra la membresía, nunca la persona**: conserva su historial y sus otros
  clientes.
- **Le cierra las sesiones abiertas.** Sin eso sigue adentro hasta que se le
  venza la sesión —medido: **7 días**—, que es justo cuando más importa que
  salga.

#### 138 · El lanzador, en `cuentas.chronoslead.com`

Nadie puede recordar la dirección de cada cliente. Con nueve ya molesta; con
cincuenta es imposible, y el equipo de soporte entra a todas.

**El diseño se discutió en tres vueltas y las dos primeras estaban mal:**

1. *Selector adentro del CRM* — descartado por el dueño: solo sirve si ya estás
   adentro de alguno, y lo que falta es el punto de entrada del día.
2. *Página pública con la lista* — propuesta del dueño, descartada por mí:
   **una lista sin sesión le regala la cartera a cualquiera** que escriba la
   dirección. Quiénes son tus clientes es información comercial.
3. *Lista en el navegador, sin login* — el dueño encontró el fallo: la memoria
   local es **por dispositivo**, así que su celular arrancaría vacío y una
   máquina nueva también.

Lo que decidió la discusión fue **medir cuánto dura una sesión**: 7 días. Eso
convirtió la «doble contraseña» de una molestia constante en **una vez por
semana por dispositivo**, y volvió preferible la lista en el servidor, que está
completa en todos lados.

> **Lo que NO se hizo, y por qué:** un pase de un solo uso entre hosts (entrás a
> `cuentas.` y de ahí al cliente sin volver a escribir). Es la mejor
> experiencia y es también lo único que abriría una puerta entre hosts — hoy las
> sesiones están encerradas ahí a propósito, y es el segundo candado del
> aislamiento. Se hace el día que esa contraseña semanal moleste de verdad, con
> el tiempo que merece.

`cuentas` queda **reservado y además es una puerta propia**: doble cerradura,
como `alta` y `onboarding`. Si alguien borrara la rama del resolvedor, el host
caería en «no existe» en vez de caer en un cliente llamado «cuentas».

Las puertas de entrada pasaron de dos a tres, así que el contexto del login dejó
de ser un booleano y pasó a ser un valor de tres estados: dos booleanos sueltos
permiten combinaciones que no existen.

#### Cómo se probó

1395 tests y **aislamiento 79/79**, con tres comprobaciones nuevas. La que
importa: `el lanzador nunca muestra el cliente de otro`. Es la única superficie
nueva y se mide llamando la ruta, no mirando la pantalla.

> **Un test de la suite es inestable:** falló una vez y pasó en la corrida
> siguiente sin tocar nada. No es de lo nuevo —los archivos de 137 y 138 pasan
> siempre—, pero queda anotado: un rojo intermitente enseña a ignorar el rojo.

#### Al desplegar

**`cuentas.chronoslead.com` tiene que entrar en Coolify.** Sin eso la dirección
contesta 503 y la aplicación ni se entera — el paso 2 del manual, el que se
olvida. Dominio primero, despliegue después: uno solo trae el código y aplica el
dominio.

### Un número de director que no avisaba a nadie (2026-11-18)

El agente de Colegio Cerritos tenía escrito, en **Reglas de escalado**, el
teléfono del director académico de media. El dueño lo vio y dijo que
nunca lo había visto, que él tiene otro número de Rodrigo, y que ese número sin
embargo tiene WhatsApp activo.

**De dónde salió:** del brief maestro que mandó el propio colegio
(`Brief_Maestro_Colegio_Cerritos_CRM_Agente_IA_2027.pdf`, sección «15 |
Directorio y canales»), leído el 29-oct-2026. No está en el conocimiento
recuperado del agente de Go High Level, ni en los brochures, ni en ninguna otra
fuente.

**Qué es realmente:** una línea institucional, no el celular del director. Se ve
en el bloque de donde sale: una serie correlativa de internos del colegio
—soporte, Dirección Académica, los tres ciclos, psicología—, numerados de
corrido. El dato era
correcto y la etiqueta también; lo que estaba mal era usarlo como si fuera el
contacto de una persona.

**Lo que enseñó sobre verificar:** el número existía en una fuente del cliente,
escrita, con nombre y apellido al lado. Eso no alcanzó. Un dato puede estar bien
copiado y aun así estar mal usado, y lo que lo delata no es la fuente sino quien
lo usa todos los días.

**A quién avisa Go High Level de verdad** — leído en las automatizaciones ese
mismo día, a pedido del dueño. Dos workflows publicados, uno por nivel:

| | Nivel Inicial Aviso (hasta 3.º) | Nivel Secundaria Aviso (4.º+) |
|---|---|---|
| SMS | dos números fijos | **los mismos dos** |
| Correo | la directora de inicial y la psicóloga, más dirección general | el director de media, más dirección general |

**El ruteo por director existe solo en el correo.** Por teléfono llegan siempre
los mismos dos números, sea 1.er grado o bachillerato. El número que estaba en
el agente no aparece en ninguna de las dos automatizaciones: nunca avisó a
nadie.

**Hecho:** se sacó el número de las Reglas de escalado del agente de
`colegio-cerritos.chronoslead.com` y se verificó recargando — no queda en
Instrucciones, ni en escalado, ni en el conocimiento. La regla de ruteo por
grado se conserva entera; lo único que se fue es el paréntesis con el teléfono.

**Los celulares reales los confirmó el dueño ese día** y están en el brief del
cliente, fuera de este repo (`briefs/colegio-cerritos.md`, sección «A quién
avisa cada entrevista»): la directora de comunicación en las dos ramas, la
directora de inicial y la psicóloga hasta 3.º grado, el director de media desde
4.º. El supervisor de nuestro equipo está en los avisos de Go High Level y **no
va** en los de ChronosLead: lo descartó el dueño.

**Lo que falta:** la organización tiene un solo `alertPhone`/`alertName` —hoy
Samantha— así que avisar a dos o tres personas, ruteado por grado, todavía no se
puede. Va junto con la agenda de recursos, que es la otra mitad del mismo
problema: dos directores, dos agendas, dos listas de avisos.

### Dos agendas en una instancia que servía a nueve (2026-11-18, spec 146)

Colegio Cerritos tiene **dos directores** que dan entrevistas de admisión, y el
grado del alumno decide cuál. ChronosLead tenía **una agenda por
organización**: que Mariel ocupara el martes a las 10:00 dejaba ocupado también
a Rodrigo, que estaba libre. La mitad del cupo de la semana desaparecía.

No era una hipótesis: son los dos calendarios que el colegio opera hoy en Go
High Level, con el mismo horario y el mismo cupo cada uno. Migrarlos tal como
estaba la agenda habría sido entregarles la mitad de lo que ya tenían.

**La pregunta que decidió el diseño la hizo el dueño:** «esto solamente vamos a
aplicarlo en el colegio Cerritos (…) no va a estar activo para los demás, sino
que eso cada uno, o sea, yo tengo que pedir activar para los demás».

**Y ahí apareció la trampa.** La bandera `AGENDA` que existía es una **variable
de entorno**, y una sola instancia sirve a los nueve clientes: lo que se prende
por entorno se prende para todos. Por eso hoy los nueve tienen pantalla de
Citas. Usar ese mismo mecanismo para la agenda de recursos habría hecho
exactamente lo que el dueño pidió evitar.

El interruptor nuevo es por ORGANIZACIÓN —`organization.agenda_resources`— y lo
prende el operador desde el panel de superadmin. **No se agregó una segunda
bandera de despliegue encima**: ADR-002 ya había descartado esa ceremonia
(«una bandera extra cuando la configuración ya da el opt-in es ceremonia sin
garantía nueva»), y el opt-in real acá es el interruptor por cliente.

**Lo que se trajo y lo que no.** La cantera es la vertical `barberia` del
paquete de Kevin (MIT, autorizado el 30-10-2026): de ahí salen el diseño del
esquema, el `pg_advisory_xact_lock` por recurso y la paleta de colores. Se
trajo `agenda_resource`; **no** se trajo `agenda_service` —el catálogo con
duración y precio— porque Cerritos agenda dos entrevistas de 30 minutos que no
se cobran, y una pantalla de precios que nadie llena es trabajo que todavía no
hace falta.

**La decisión más fina: el grado elige, pero el motor no sabe de colegios.**
Cada recurso lleva un `criterio` en texto —«cuando el alumno va de 4.º grado en
adelante»— que viaja al prompt. El modelo nombra el recurso, el servidor
resuelve nombre → id con la misma tolerancia que `resolveStage()`, y **si no
resuelve, pregunta**: nunca adivina entre dos, porque elegir mal manda a la
familia con la persona equivocada.

**La garantía que más costó pensar:** el instante y la persona se prometen
JUNTOS. `offered_slot` ganó `resource_id`, y al reservar el recurso sale de la
oferta, no del parámetro. Sin eso, un hueco ofrecido para Mariel podía terminar
en la agenda de Rodrigo —que quizás estaba ocupado— y nadie se enteraba hasta
el día de la entrevista.

**El índice único pasó a ser por recurso**, con `coalesce(resource_id,'')`
adentro: con todo en NULL es exactamente el índice de antes, y por eso una
organización sin recursos no nota nada. Lo que un índice no ve —solapes con
duraciones distintas— lo cierra un candado por `(organización, recurso)`.

**Los avisos dejaron de ser uno.** El destinatario de la organización va
siempre y primero; cada recurso suma los suyos, deduplicados por teléfono
normalizado. En Cerritos: Samantha siempre, más la directora y la psicóloga
hasta 3.º grado, más el director desde 4.º. Cada uno en su propio `try`: que
falle el aviso de una persona no puede dejar sin el suyo a las demás.

#### Lo que se probó, y cómo

| Qué | Cómo | Resultado |
|---|---|---|
| Dos citas a la misma hora, distinto recurso | `pnpm test:e2e:recursos` contra la app viva | **14/14** |
| La oferta recuerda el recurso, y reservar la respeta | `pnpm test:ensayo:recursos`, módulos reales contra la base real | **12/12** |
| Las dos pantallas, encendida y apagada | `pnpm test:e2e:recursos:ui`, Chromium de verdad | **15/15** |
| El bucle de avisos: tres y dos, sin duplicados, tolerante a fallos | `tests/unit/aviso-a-varios.test.ts` | 7 |
| Lo puro: resolver por nombre, horario heredado, prompt sin recursos | `tests/unit/agenda-de-recursos.test.ts` | 17 |

**El E2E encontró un agujero real mientras se escribía:** la API manual no
dejaba elegir recurso, así que el operador no podía agendar con un director
concreto desde la pantalla. Se arregló (`resourceId` en `POST /api/bookings`) y
recién entonces pasó la prueba. Es la razón de escribir la prueba antes de
cantar victoria.

**Lo que quedó pendiente de verificación humana:** el ruteo decidido por el
modelo real y los tres avisos saliendo a los teléfonos reales, sobre Cerritos.
Depende de que su WhatsApp esté conectado, y va último de la cola porque tiene
campaña corriendo.

**Dos cosas del entorno que vale anotar.** `scripts/e2e-calendario.mjs` falla en
el login con 401 y **no es regresión**: viene del Vocero de un solo negocio y se
da de alta solo, cosa que `EDITION=cloud` no permite. Y los guiones de
Playwright no pueden esperar `networkidle`: la app mantiene abierto el stream
de eventos, así que nunca llega — hay que esperar por el texto que tiene que
aparecer.

### El gestor de contraseñas escribía en el campo de la llave (2026-11-25, specs 154 y 155)

**El síntoma.** El agente de Creativo 4D Group quedó mudo. Ajustes → IA
mostraba el aviso de «sin saldo» —real: la cuenta de OpenRouter estaba en
$0,99 y había dado 402— pero al recargar saldo y pulsar «Probar conexión»
contestaba `401 Missing Authentication header`. La llave figuraba «Activo»,
los últimos 4 coincidían, y **la misma llave probada a mano con `curl` desde
la Mac del dueño funcionaba**.

**Lo que se descartó, en este orden** (sirve para la próxima, porque cada
descarte costó):

- La llave: sana, 73 caracteres, `sk-or-v1`, OpenRouter le contesta bien
- La red del servidor: «Traer modelos» trajo 470 modelos desde el servidor
- Un proxy raro: no hay ninguna variable de proxy en Coolify
- Estado viejo en pantalla: el error era fresco en cada clic (POST → 422)
- Cruce de organizaciones: la organización sale del Host (`session.ts`)
- Fila duplicada: hay índice único por organización, y un `Quitar` + guardar
  de cero dio igual
- Los dos caminos del código: `probe.ts` e `index.ts` arman la MISMA llamada,
  con el mismo `Bearer` y la misma llave descifrada
- Cifrado: AES-GCM autentica, así que o devuelve el texto exacto o lanza

**La causa.** El campo «Reemplazar la llave» era un `type="password"` pelado,
y **Chrome lo autocompletaba con una contraseña guardada del sitio**. Los
puntitos que se veían parecían el marcador de «ya hay una llave guardada».
Al pulsar Probar se mandaba esa contraseña en vez de la llave. Por eso
OpenRouter decía «cabecera malformada» y no «llave inválida»: es exactamente
lo que es una contraseña puesta donde iba un token.

Lo que lo delató fue el aviso de forma de la 154 («esto no se parece a una
llave de OpenRouter»), que solo se dibuja si el campo TIENE texto — y el
campo debía estar vacío.

**Lo peligroso no era el error.** El mismo texto se guarda si uno pulsa
Guardar: una contraseña cifrada en lugar de la llave, el agente mudo, y la
pantalla diciendo «Activo».

**Qué quedó.**

- **154** — `limpiarLlave()` saca espacios y caracteres invisibles de TODO el
  texto, no solo de las puntas. Se aplica al guardar, al probar y **al leer**,
  así que una llave ya sucia en la base se cura sola. También la del entorno.
  Más el aviso de forma, que avisa y no bloquea
- **155** — `CampoLlave`: arranca en solo lectura y se desbloquea al foco, que
  es lo único que Chrome respeta (`autocomplete="off"` lo ignora en campos de
  contraseña), con `name` distinto en cada montaje y los `data-*` de
  1Password, LastPass y Bitwarden. Va en los SEIS campos de credencial: IA,
  Consulta, el asistente de WhatsApp, Zernio, Messenger e Instagram. NO va en
  `CampoContrasena`, donde autocompletar es lo que se quiere

**Cómo se probó.** Typecheck, lint, 1572 pruebas y build en verde, más 15
pruebas nuevas que llevan los caracteres invisibles de verdad (U+200B,
U+00A0, U+FEFF, U+200E, U+00AD) — comprobado leyendo el archivo, porque un
test que los perdiera al escribirse sería falso verde. En vivo sobre
producción: con el campo autocompletado, 401; vaciándolo a mano, «Conexión
correcta (1112 ms)» con la misma llave guardada; y tras desplegar la 155, la
página carga con el campo vacío y Probar da «Conexión correcta (1050 ms)».
NO se corrió el gate de aislamiento: no toca nada de tenancy.

**Qué sigue.**

- **Caché de prompt, apagada**: la actividad del mes da 357 llamadas, 2,54 M
  de tokens, precio mezclado **$3,19 por millón** y **0 % de aciertos de
  caché**. Que el mezclado casi iguale el precio de entrada dice que casi
  todo lo que se paga es prompt repetido: ~7.800 tokens y ~$0,0245 por turno.
  Es el mismo problema que «el conocimiento va entero en cada turno», y ahora
  tiene número. Afecta a los nueve clientes
- Revisar si algún otro cliente tiene una llave sucia guardada; la 154 las
  cura al leer, pero conviene confirmarlo cliente por cliente

### Repaso de los nueve y lo que faltaba (2026-11-26)

El dueño pidió un check de las nueve cuentas. Se midió por la propia API de
cada cliente —`/api/settings/channels`, `/api/templates`, `/api/calendar/settings`,
`/api/onboarding/status`, `/api/kb`— en vez de abrir cuarenta pantallas.

**Un aviso para quien repita esto:** la sesión es POR SUBDOMINIO. Seis de los
nueve devolvieron `401 No autenticado`, y la primera sonda los reportó con
todo en cero — un vacío que parecía «falta configurar» y era «no pude mirar».
Toda sonda de este tipo tiene que distinguir las dos cosas o miente.

**Qué se hizo.**

- **EDI Cerritos** (la guardería, WhatsApp 0974 944755 por Zernio): se
  cargaron las **9 plantillas operativas**, copiadas de Castell, y Meta las
  aprobó en minutos. Agente **encendido**
- **The Student Store**: Instagram conectado por el dueño (@thestudentstorepy),
  horario cargado y agente **encendido**. Con eso la consulta de saldo (151)
  queda al alcance de los padres: estaba configurada y activa desde el 23-nov
  pero con el agente apagado no la podía usar nadie
- **Store Fit**: horario cargado

**El horario de atención NO va en la agenda.** Store Fit y The Student Store
no agendan nada, y el dueño pidió cargar su horario de atención con personas
(lunes a viernes, 6:30 a 17:00). La agenda es «cuándo se pueden dar citas»:
cargarlo ahí habría hecho que el agente **ofrezca turnos** a gente que no
quiere ninguno. Fue al **Conocimiento** —una entrada de pregunta y respuesta—
y a las **reglas de escalado**, con la instrucción de no prometer respuesta
inmediata fuera de hora: al día siguiente desde las 6:30, y el lunes si es
viernes después de las 17:00 o fin de semana. Las agendas de los dos quedan
deliberadamente **sin horario**.

**El estado de las plantillas no se actualiza solo.** Meta no manda
`message_template_status_update` a nuestra dirección en modo agencia —no sigue
el `override_callback_uri`, limitación suya— así que la pantalla se queda en
«pendiente» para siempre. Hay que tirar del `POST /api/templates/sync`, que es
el botón Sincronizar. Las 9 de EDI y la última de ZA Climatización pasaron a
«aprobada» recién al sincronizar.

**Lo que apareció al medir, y es lo que más importa.**

- **Tres clientes tienen destinatario de avisos y NO tienen
  `aviso_atencion_humana`**: Store Fit (Cynthia Pessolani), Jerovia Ediciones
  (Pr. Cristian Jara) y The Student Store (Rodney). Los tres con el agente
  encendido. Es exactamente el fallo de ZA Climatización del 10-nov: el código
  registra un `console.warn` y sigue —a propósito, para que un aviso fallido no
  tumbe la conversación— así que **el silencio es invisible**. Cada escalada
  que hubo en esos clientes no avisó a nadie
- **`comprobante_a_verificar` de The Student Store fue RECHAZADA** por Meta,
  no está pendiente: motivo `INCORRECT_CATEGORY`. Se mandó como UTILITY. Es la
  plantilla del camino de vuelta (spec 150), así que ese flujo sigue sin poder
  arrancar
- **24 conversaciones escaladas sin tomar** entre cinco clientes
- **Tokens tirados**: 40% en Creativo 4D (434 mil de 1,07 M) y 19% en Castell.
  Son llamadas pagadas cuyo JSON no cumplió el esquema y se reintentaron

**Cómo quedó.** Siete de nueve con el agente trabajando. Los dos que faltan
NO están en la misma situación, y confundirlos hace parecer bloqueo lo que es
agenda:

- **Colegio Cerritos** no está trabado. El dueño verificó en Zernio que el
  número se puede conectar; lo único pendiente es **coordinar el switch** con
  Samantha y Dan, que es cuándo, no si se puede.
- **ZA Group** sí está trabado: su número quedó enganchado en Go High Level
  (error de Meta #3441091, la WABA se factura por otro socio) y el dueño está
  resolviéndolo con otro número.

**Qué sigue.**

- ~~Crear `aviso_atencion_humana` en Store Fit, Jerovia y The Student Store~~
  — **HECHO** el mismo día: a Jerovia las 9 porque sí tiene agenda, a los otros
  dos solo esa, que no agendan. **Las 13 quedaron pendientes en Meta**, sin
  rechazos; hasta que aprueben, las escaladas de esos tres clientes siguen sin
  avisar a nadie
- Cuando Colegio Cerritos y ZA Group conecten su WhatsApp, **cargarles las 9
  plantillas**. No es automático: Meta las exige sobre un número ya conectado
- ~~Rehacer `comprobante_a_verificar`~~ — **HECHO**: se creó
  `comprobante_para_revisar` (Utilidad, `es`). Hipótesis del rechazo, no
  certeza —Meta solo devuelve el código—: el texto anterior decía «Código {{2}}
  … respondé con el código», que se lee como un código de un solo uso, y esos
  tienen categoría propia. El nuevo dice «referencia» y abre contando la
  operación. Si lo rechazan otra vez, lo que queda es mandarla como MARKETING,
  que es peor: cuesta más y el destinatario puede tenerlo silenciado
- **El motor del camino de vuelta (150) NO está construido**: no existe la
  tabla `verificacion`, ni la acción del agente, ni el módulo. Solo la spec y
  la plantilla. Aunque Meta apruebe, los comprobantes no funcionan todavía
- La caché de prompt apagada (0% de aciertos, $3,19 por millón mezclado)

### Pendiente de esta spec

- **La tabla `member` NO tiene índice único sobre (organización, usuario).** Se
  comprueba en el código, pero nada en la base lo impide. Agregarlo es lo
  correcto y no se hizo: si hubiera filas duplicadas en producción, la migración
  falla al arrancar el contenedor y la app no levanta. Necesita primero una
  consulta a producción y, si hay duplicados, una migración que los junte
- **Ceder la propiedad no existe.** Decisión del dueño del 30-oct: poco
  frecuente, se atiende caso por caso desde superadmin cuando un cliente lo pida

### WhatsApp por Zernio: coexistencia sin ser Tech Provider (2026-11-07, spec 139)

El dueño necesitaba conectar el número corporativo de **ZA Climatización**
(+595 972 213 571) a su instancia **sin sacarlo de la app WhatsApp Business del
teléfono**. Ese «sin sacarlo» es Coexistencia, y Coexistencia exige el Embedded
Signup de un **Tech Provider** de Meta. El trámite nuestro sigue en curso.

#### Lo que se probó y no servía

| Intento | Por qué no |
|---|---|
| Reclamar el número desde el Business Manager del cliente | Lo deja en «Cuentas de mensajes». Meta Business Suite dice «your WhatsApp account is now connected», pero el número **no aparece** entre los de la Cloud API: reclamarlo no crea la sesión de API |
| Traer el Embedded Signup de upstream (spec 066) | Su propio encabezado dice «sin la coexistencia», y llama a `/{phone_number_id}/register` con PIN — que es exactamente lo que **saca el número del teléfono** |
| El asistente manual con lo que da Zernio | Zernio **no entrega las credenciales de Meta**: devuelve `accountId`, `profileId` y el número. El asistente pide `wabaId` + `phoneNumberId` + token. El dueño lo había dicho con tres palabras —«Zernio sólo me da ID»— y la documentación lo confirma: *«`accountId` is the id every WhatsApp call takes from here on»* |

Lo que **sí** sirve: Zernio es Tech Provider y hace Coexistencia (el dueño
escanea un QR que muestra Meta y el número sigue en su teléfono). Lo que faltaba
era el código. Hasta hoy `ZernioChannel` excluía WhatsApp **explícitamente**
(`Exclude<Channel, "whatsapp">`) y el envío salía siempre directo a la Graph API.

#### La cuenta, verificada en vivo antes de escribir una línea

Se instaló el MCP de Zernio (`https://mcp.zernio.com/mcp`, OAuth, ámbito local
en `~/.claude.json` y **no** en `.mcp.json`, que se commitea y el repo es
público). Con él:

```
whatsapp: +595 972 213571  →  accountId 6aedce451b624b76af0d1b13
status healthy · phoneStatus CONNECTED · inboundWebhookSubscribed true
permisos: whatsapp_business_{management,messaging,manage_events} + business_management
primer entrante: 2026-11-07 14:28
```

Y el dueño confirmó con el teléfono en la mano que WhatsApp **sigue
funcionando** ahí. Coexistencia real, no prometida.

#### Lo que el repo ya tenía resuelto

Tres piezas que ahorraron casi todo el trabajo, y vale saber que están:

1. **El patrón de dos transportes para un canal** ya existía en
   `messenger_credentials` desde la 017 (`source: zernio | meta`), y el
   comentario de `tiktok_credentials` lo anticipaba palabra por palabra:
   «`source` existe, con un solo valor, para que una fuente futura no pida otra
   migración».
2. **La columna del hilo externo** ya estaba en `conversation`, con este
   comentario: «identificador del hilo en la plataforma de origen. Zernio
   entrega… WhatsApp no lo necesita y queda null». Ahora se llena.
3. **El eco del teléfono** ya estaba implementado para el transporte nativo
   (`smb_message_echoes` → `origin: "manual"` + handoff `manual_reply`), y el
   enum de `message.origin` lo decía: «manual desde la app de WhatsApp Business
   del teléfono (echo)». Se extrajo a `ingestManualOutbound()` y lo comparten
   los dos transportes.

El reparto y la firma de Zernio tampoco se tocaron: su webhook enruta por
`account.id` y firma con HMAC-SHA256 hex sobre el cuerpo crudo, que es
exactamente lo que `dispatch.ts` e `isValidZernioSignatureAny` ya hacían.

#### Los dos fallos que se evitaron, y cómo

**1. El agente apagándose solo después de su primera respuesta.** Zernio manda
`message.sent` para *todo* saliente, con `message.source`:

| `source` | Qué es | Qué se hace |
|---|---|---|
| `whatsapp_business_app` | lo escribió el dueño en el teléfono | eco: guardar `manual` y apartar al agente |
| `meta_business_agent` | contestó el agente de Meta en ese número | ídem |
| `cloud_api` | **lo mandamos nosotros** | ignorar |

Sin esa distinción, cada mensaje del CRM volvía como eco, se guardaba dos veces
**y pausaba al agente**. Se encontró leyendo la tabla de eventos de la
documentación antes de escribir el normalizador, no después de verlo en
producción. Hay un test por cada valor.

**2. El mismo cliente partido en dos contactos.** `sender.phoneNumber` llega en
E.164 **con** «+», `sender.id` sin él, y el transporte nativo guarda lo que
manda Meta en `from`, que nunca lo lleva. La primera versión guardaba el «+»
tal cual: el día que un número pasara de un transporte al otro, el historial se
habría partido en dos fichas **sin que nada fallara a la vista**. Se quita el
«+» y después se aplica `normalizeMx`, como el camino nativo.

#### La decisión de diseño que importa

`waba_id` y `phone_number_id` pasaron a opcionales **en la tabla**, pero el tipo
`Credentials` los conserva obligatorios: `toCredentials()` descarta las filas
que no son del transporte nativo. **44 usos en 17 archivos** leen esos dos
campos para armar llamadas a la Graph API; hacerlos nulos en el tipo obligaba a
tocar los 17 y a que cada sitio aprendiera a dudar.

Con el filtro en el conversor, el compilador señaló **un solo** sitio que había
que tocar (`doctor/checks.ts`, que lee la fila cruda), y el camino de los siete
clientes ya conectados quedó demostrablemente intacto. La contrapartida, que
hay que respetar: `getCredentialsByOrg()` devuelve `null` para una organización
por Zernio, así que todo camino que leía ese `null` como «no hay número» tiene
que consultar antes `getZernioWhatsappByOrg()`.

#### La puerta compartida del webhook

`/api/webhooks/wa/{verify token}` devolvía 404 con `EDITION=cloud` porque es
insegura en multitenant: cualquier organización entraría por ella con el
`phone_number_id` del vecino. Una entrega de Zernio no tiene ese problema —se
enruta por id de cuenta y se firma contra el secreto de **esa** organización—,
así que el 404 pasó a ser **solo del camino de Meta**. Los payloads son
inconfundibles: Meta manda `object: "whatsapp_business_account"`.

#### Cómo se probó

`typecheck` + `lint` + `test` (**127 archivos, 1416 casos**) + `build`, y el
gate que manda: **`test:e2e:aislamiento` en 79/79** con dos organizaciones
sembradas en `*.lvh.me`. Importaba correrlo porque esta spec toca una puerta de
webhook en modo plataforma, que es exactamente lo que ese guion vigila. Catorce
casos nuevos en `tests/unit/whatsapp-por-zernio.test.ts`. Un test viejo falló y
tenía que fallar: `messenger.test.ts` afirmaba que `whatsapp` era «una
plataforma que Vocero no atiende». Se actualizó siguiendo el precedente que el
propio test documentaba de cuando TikTok pasó a ser canal.

#### El aislamiento de ESTE camino no estaba probado (y ahora sí)

El dueño preguntó, con dos números reales ya andando, si podía haber cruce de
mensajes entre clientes. Buena pregunta: **los 79/79 de la mañana NO probaban
este camino.** El guion de aislamiento solo ejercitaba la puerta de Meta por
organización; la palabra «zernio» no aparecía en ninguna de sus líneas.

Se agregó la **sección 15**, y a propósito con el caso difícil: **una sola
llave y un solo secreto para los dos clientes**, que es como trabaja la
agencia. Con la llave compartida, la puerta es la misma y la firma es la
misma, así que la firma prueba que la entrega viene de Zernio — **no** a qué
cliente pertenece. Lo único que separa un cliente de otro es el `accountId`,
sostenido por `meta_credentials_account_ref_uq`. No hay segunda línea de
defensa, y por eso había que probarlo en vez de razonarlo.

Trece comprobaciones nuevas, **92/92 en verde**. La que importaba:

```
✅ entregado por el subdominio de B, un evento de la cuenta de A sigue yendo a A
✅ y NO se cuela en B aunque entró por su puerta
```

También: una firma inventada se rechaza con 401 y no escribe en ninguno de los
dos, y un evento de una cuenta que nadie conectó no cae en nadie.

La sección va al final del guion a propósito: una organización tiene UNA fila
de WhatsApp, así que conectar por Zernio reemplaza la conexión nativa que usan
las secciones anteriores.

Necesita `ZERNIO_BASE_URL` apuntando al `zernio-mock` (ya en `.env`); sin eso
se salta con aviso en vez de dar un falso verde.

#### Dos fallos más de la MISMA premisa, y el segundo era el caro

Los tres fallos de esta jornada salieron del mismo sitio: la premisa de Vocero
—**«una instancia es un negocio»**— metida en un producto donde una instancia
sirve a nueve clientes.

**1 · «WhatsApp · Sin conectar» con el número andando.** `channelsStatus()`
cortaba en seco para WhatsApp (`if (channel === "whatsapp") { … continue }`) y
nunca miraba las conexiones por Zernio, porque el único transporte había sido
siempre el nativo. Como la pantalla creía que no había nada conectado, además
escondía el botón que vuelve a dar de alta el webhook — justo el que hace
falta cuando algo de Zernio se desacomoda. Es la misma consecuencia de D2 que
ya estaba escrita y que no se respetó en este archivo: `getCredentialsByOrg()`
devuelve `null` para una fila de Zernio.

**2 · Conectar al cliente 2 le quitaba el webhook al cliente 1.** Este es el
grave. El webhook de Zernio es **UNO por llave**, limitado a una lista de
cuentas, y `ensureWebhookForOrg` la armaba con las conexiones de **esa**
organización nada más:

> «Una instancia es un negocio (constitución): el límite de cuentas del
> webhook es el de ESTA organización.»

Cierto con un negocio. Falso con nueve compartiendo llave. Al conectar al
segundo cliente, el `PUT` reemplazaba la lista y la cuenta del primero
desaparecía: ese número **dejaba de recibir en silencio**, con el webhook
activo, apuntando aquí, y nada fallando a la vista. No se rompía al conectar:
se rompía **días antes**, en el cliente que ya andaba.

Lo irónico es que el comentario de `webhookAccountIds` advierte de este modo
de fallo exacto —«la segunda le quitaría las de la primera y ese canal dejaría
de recibir en silencio»— pero solo lo pensó **dentro** de una organización.

Arreglo: `ensureZernioWebhook` **suma** a las cuentas que el webhook ya tenía
en vez de reemplazarlas. Dejar de más es inocuo (un evento de una cuenta que
nadie conectó no encuentra conexión y se descarta); dejar de menos es un
cliente mudo.

Se encontró **antes** de que mordiera porque el dueño avisó que iba a conectar
Castell Muebles como segundo cliente, y eso obligó a mirar qué pasaba con el
webhook compartido. Sin ese aviso, el síntoma habría aparecido en ZA
Climatización un día cualquiera, sin nada que lo relacionara con el alta de
Castell.

Dos comprobaciones nuevas en el guion, **94/94**:

```
✅ el webhook conserva la cuenta de A después de conectar B
✅ y también tiene la de B
```

Y el procedimiento de `docs/alta-de-cliente.md` §10 ahora pide una **cuarta
prueba** al conectar cualquier cliente que no sea el primero: volver a
escribirle al anterior. Es la que habría detectado esto el mismo día.

#### Verificado en vivo (7-nov-2026, ~14:53)

Las tres pruebas, con el número real de ZA Climatización y el dueño con el
teléfono en la mano:

1. **Entra**: «Prueba 1» llegó a la bandeja con el contacto y su nombre de
   perfil, por el canal WhatsApp de siempre (no un canal nuevo).
2. **Sale**: la respuesta desde el CRM llegó al teléfono al instante.
3. **El eco**: «Mensaje 3 desde el celular», escrito **desde el teléfono de ZA
   Climatización**, apareció en la bandeja como saliente con la etiqueta
   **Celular**, con ✓ en vez del reloj, la conversación marcada «Atención
   humana» y **la IA en pausa con su motivo a la vista** («Respondiste desde
   el teléfono»), más el botón para reactivarla.

La tercera es la que prueba la coexistencia de verdad y la que más fácil se
saltea. Coexistencia completa: el dueño sigue atendiendo desde su teléfono, el
CRM se entera, y el agente se aparta en vez de contestarle encima.

**El relojito de un saliente anterior al arreglo se queda puesto**: los acuses
no se aplican hacia atrás. Solo afecta a los mensajes mandados entre la
conexión y el momento en que el webhook ganó los cinco eventos.

#### Esto es un puente, y el día de la mudanza tiene un paso manual

Decisión del dueño (7-nov): la cuenta de Zernio es **de la agencia**, no de los
clientes — infraestructura interna que les presta mientras no haya Tech
Provider. Cuando llegue, **WhatsApp sale de Zernio** y vuelve a la Cloud API
directa; Zernio se queda para lo que está fuera de Meta.

Por eso **no** se parten los perfiles de Zernio por cliente: un perfil único
está bien para un arreglo temporal, y acotar llaves por perfil no significa
nada mientras haya uno solo. La llave de WhatsApp sí va **separada** de la de
Facebook/Instagram (`Chronoslead WA`, con `write` y solo los grupos `accounts`,
`messages` y `webhooks`), para poder revocarla sola el día que sobre.

**Del lado del CRM la mudanza es un clic**: `saveCredentials` fija
`source: "meta"`, limpia `account_ref` y el secreto de Zernio, y el envío
cambia de camino. La bandeja no se toca — conversaciones, contactos y leads son
de la organización, no de la conexión.

**Del lado de Meta no lo es.** El número queda registrado bajo la **WABA de
Zernio**, que es el Tech Provider. Pasarlo a la nuestra pide desconectarlo de
Zernio y volverlo a dar de alta por nuestro Embedded Signup, y en un número con
coexistencia eso **repite el paso del QR en el teléfono, con el dueño
presente**. Media hora por cliente, con el teléfono a mano.

Está escrito acá para no prometerle a un cliente que «después no hay que tocar
nada más», que es justo lo que uno dice cuando no se acuerda de este párrafo.

#### Un simulador que miente es peor que no tener simulador

Tercer fallo en vivo del día, y el más instructivo. Tras conectar Castell, el
saliente del CRM llegaba al cliente al instante pero **se quedaba con el reloj
puesto**, mientras el eco del teléfono sí mostraba ✓.

Los registros de entrega de Zernio mostraron que **los tres acuses llegaron**
(`message.sent`, `message.delivered`, `message.read`), que nuestra puerta
respondió `200`, y que los tres traían el mismo `message.id`. O sea: la
suscripción estaba bien, la entrega estaba bien, y aun así el acuse **no
encontraba el mensaje**.

La causa: Zernio llama al mismo mensaje de dos formas —su id interno
(`message.id`) y el `wamid` de Meta (`platformMessageId`)—, y cuál de los dos
devuelve el envío no está documentado. Guardábamos uno y buscábamos por el
otro.

**Por qué ninguna prueba lo vio.** El `zernio-mock` devolvía
`{ message: { id } }`; la API real devuelve `{ success, data: { messageId } }`.
`sendZernioMessage` acepta las dos formas de respaldo, así que **siempre**
obtenía un id y nada fallaba: ni los 1426 tests, ni el typecheck, ni el gate de
aislamiento en 94/94. Todo verde con el comportamiento real roto.

Dos arreglos, y el segundo importa más que el primero:

1. El acuse se busca por **los dos** identificadores del evento. Probar los dos
   es inocuo —el que no corresponde no encuentra fila— y elimina la apuesta.
2. **El simulador devuelve ahora la forma real.** Mientras mintiera, cada
   prueba que pasara por él valía lo que se pareciera a Zernio, que era poco.

Lo encontró una captura del dueño con un relojito. Es el mismo patrón que el
fallo del webhook de esta mañana: lo que se prueba contra una imitación solo
vale lo que la imitación se parezca, y eso no lo dice ningún test en verde.

**Verificado en vivo (16:47)**: un saliente nuevo desde el CRM de Castell llegó
a **doble tilde azul** —pasó por `sent`, `delivered` y `read`—, mientras el de
las 16:16 sigue con el reloj en la misma pantalla, porque sus acuses pasaron
antes del arreglo. El contraste en una sola captura confirma la causa.

#### Lo que este transporte todavía NO hace

Se dice con un error que el operador entiende, nunca con un fallo silencioso:
adjuntos (Zernio los manda por URL pública y los nuestros viven en el volumen
local), ubicaciones y contactos, plantillas para **iniciar** conversación, y los
acuses de «entregado»/«leído» —que llegan y se ignoran, así que un saliente
queda en `sent` y no avanza.


### El ensayo del Laboratorio (2026-11-07, spec 140)

El Laboratorio prueba **comportamiento**: personas fijas con guiones genéricos
y un juez. Para verificar **contenido** —un precio, un horario, una política—
había que escribirle por WhatsApp, y eso dejó de ser gratis el día que los
números pasaron a ser de clientes reales.

Pedido del dueño al ver que íbamos a cargar nueve bases de conocimiento sin
forma de verificarlas. Su memoria del relevamiento era exacta: *«parte de la
arquitectura ya tiene para hacerlo, solo falta la pantallita»*.

**Y era así.** El motor existía entero: `conversation.isTest`,
`runAgentTurn()`, el guardián que lanza `sandbox_violation` sobre cualquier
conversación de prueba que intente salir, la bandeja que ya las filtra y
Resultados que ya las excluye. El Laboratorio hace **exactamente este bucle**
en `runner.ts`. Faltaba una ruta de cuarenta líneas y una pantalla.

Lo que se decidió, y por qué:

- **Una conversación por organización, persistente, con botón de reiniciar.**
  Se puede retomar al día siguiente, y el historial corto es parte de lo que se
  prueba: el agente usa el contexto.
- **El turno corre sincrónico.** El Laboratorio va en segundo plano porque son
  cinco guiones largos; un ensayo es un mensaje, y quien prueba quiere ver la
  respuesta sin refrescar.
- **Se muestra si escaló y por qué, en palabras.** «El cliente pidió hablar con
  una persona», no `handoff_reason: frase`. Es lo que más se verifica al cargar
  conocimiento: que derive cuando toca y que **no** derive cuando no.
- **Va ARRIBA de las corridas.** El ensayo se usa a cada rato mientras se carga
  conocimiento; una corrida se lanza de vez en cuando. Enterrar lo frecuente
  debajo de lo esporádico es el error típico de estas pantallas.

#### Dos cosas que encontró el gate

La sección 16 nueva **falló a propósito la primera vez**, y el diagnóstico fue
más útil que la feature: se había asumido que las organizaciones del guion no
tendrían IA, pero `isAiConfiguredFor` **cae al entorno** cuando no hay llave
guardada. El POST entró con 200 y el agente contestó de verdad.

Y «de verdad» era literal: **`OPENROUTER_BASE_URL` del `.env` apuntaba a
OpenRouter real**, cuando el `CLAUDE.md` dice que para las pruebas va al
`ai-mock`. Cada corrida del gate le hacía llamadas **pagas** al proveedor.
Corregido, con el motivo escrito al lado de la variable.

La comprobación quedó mejor de lo que iba a ser: ahora prueba el camino de
escritura completo —A escribe, A lo ve, **B no**, y no aparece en la bandeja—
en vez de solo el aviso de «sin IA». **103/103.**

### El título de la pestaña nombra al cliente (2026-11-08, spec 141)

Con Creativo 4D, Castell y ZA Climatización abiertos a la vez, **las tres
pestañas decían «ChronosLead — CRM multicanal»**. El título salía de la marca
de la organización, que solo cambia si el cliente la personaliza — y ninguno lo
hizo.

**El cliente va PRIMERO**, y no como lo planteó el dueño («ChronosLead de
Castell Muebles»): el navegador recorta la pestaña **por la derecha**, así que
con la marca adelante las tres se leerían «ChronosLe…» y el problema quedaría
igual. Lo que distingue tiene que entrar en los primeros caracteres.

El apex y el panel de superadmin conservan el título de siempre: ahí no hay
cliente que nombrar.

La regla vive en `tituloDePestana()` (`lib/branding.ts`) y no dentro de
`generateMetadata`, para que **el porqué del orden** se pueda leer y probar sin
levantar la aplicación. Una regla de presentación escondida en un layout es una
que el próximo cambia sin saber qué rompía.

Verificado contra la aplicación —`E2E Alfa · ChronosLead`,
`E2E Beta · ChronosLead`, el apex intacto— y en el guion de aislamiento, porque
el título sale de la resolución por Host: un fallo ahí pondría el nombre de un
cliente en la pestaña de otro. Cosmético, pero es una filtración de nombre que
se ve en la barra del navegador. **107/107.**

### Los nueve agentes, escritos para pegar (2026-11-08)

Las nueve configuraciones de agente y sus bases de conocimiento quedaron
redactadas a partir de los nueve mega briefs, en una sola página con un botón
de copiar por campo: identidad, tono, saludo, instrucciones, reglas de
derivación, los bloques de conocimiento y las preguntas frecuentes. 45 campos,
59 bloques y 62 preguntas.

**El contenido no vive en el repo**, que es público: la página es un artifact
privado y los briefs siguen en `~/Documents/ChronosLead/`. Lo que sí queda acá
es la decisión: las reglas internas de cada cliente —las que el agente tiene
que cumplir pero no anunciar, como que Castell no hace visitas antes de cerrar,
o que el panel de mantenimientos de ZA Climatización es del equipo— están
escritas **dentro de las instrucciones y marcadas como internas**, no omitidas.
Omitirlas deja al agente improvisando justo donde más caro sale.

La página se escribió como HTML estático, sin render por JavaScript: si el
script fallara, el texto igual está y se selecciona a mano. El botón intenta el
portapapeles, cae a `execCommand` y, si las dos fallan, selecciona el bloque.

**Dos preguntas quedaron abiertas y los agentes derivan en vez de responder:**
si la alimentación está incluida en EDI Cerritos —el brochure dice que sí y el
agente anterior contestó que no— y el precio del devocional de Jerovia. Están
marcadas dentro de sus propias instrucciones, no en una nota aparte, para que
quien las cargue las vea.

### La agenda dice una cosa y el conocimiento otra (2026-11-09)

Cargando el primer agente real apareció un desajuste que **ninguna prueba
podía ver**, porque las dos mitades estaban bien por separado.

El agente **cuenta** los horarios desde la base de conocimiento y **ofrece**
turnos desde el módulo de Agenda. En ZA Climatización el conocimiento decía
martes, miércoles y jueves de 10 a 11 y de 16 a 17; la Agenda seguía en los
valores de fábrica y ofreció **mañana lunes a las 09:00**. Las dos pantallas
mostraban datos correctos; lo que estaba mal era que nadie las había casado.

Si un cliente aceptaba ese turno, se presentaba un lunes a las nueve a una
asesoría que no existía.

**Y la zona horaria de fábrica es `America/Mexico_City`**, heredada de Vocero,
que es un producto mexicano. Los nueve clientes son paraguayos. En una
instancia recién creada eso no se ve: los huecos se calculan consistentes
consigo mismos, así que la pantalla no miente — miente contra el mundo.

Las dos cosas van al alta de cliente: **configurar la Agenda es parte de
cargar el agente, no un paso aparte**, y la zona horaria se cambia siempre.

**Decisión del dueño sobre el aviso mínimo:** 24 horas, no las 48 que pedía
el brief. Con 48, una consulta del lunes ya no alcanza el martes y se pierde
uno de los seis turnos semanales. Al bajarlo hubo que corregir también el
conocimiento, que decía «dos días» — el mismo desajuste de arriba, esta vez
provocado por nosotros.

### El agente sabe el nombre, el cliente oye el cargo (2026-11-09)

Decisión del dueño: el agente **nunca le da al cliente el nombre propio de la
persona a la que deriva**. Dice el cargo —«nuestra Gerente de Climatización»,
«nuestra arquitecta», «nuestro asesor educativo»— y el nombre vive solo donde
el cliente no lo ve: las reglas de escalado y el aviso de derivación.

**Por qué importa más de lo que parece:** si mañana esa persona cambia de
puesto o se va, el cargo sigue siendo cierto y no hay que reescribir nueve
bases de conocimiento. Y de paso no se reparte el nombre del personal a
cualquiera que escriba al WhatsApp.

La regla vive **dentro de las instrucciones de cada agente**, no en una nota
aparte, porque es comportamiento y no documentación.

### La disponibilidad y el enlace no tendrían que ser la misma elección (2026-11-09)

Dos clientes comparten una profesional: Castell Muebles y ZA Constructora
agendan con la misma arquitecta, ocho turnos por semana entre las dos
instancias. `getBusyIntervals()` lee **la tabla `booking` de su organización y
nada más**, así que cada agente ofrece los ocho sin ver los de la otra. El doble
agendamiento no es un riesgo: es lo seguro.

**Un dato que estaba mal documentado.** La nota del cliente decía que el
conector de Google «solo escribe» porque `calendar.events` no alcanza para leer
el calendario. Es falso, y el propio conector lo explica tras el bug #50:
`Calendars.Get` necesita `calendar.readonly`, pero **listar eventos entra en
`calendar.events`** — `testConnection` ya lista eventos. El arreglo de raíz es,
entonces, más barato de lo que parecía: que los huecos libres consulten también
los eventos del calendario conectado.

**Pero el conector lo decide todo, y hoy es una sola elección.** `enlace-fijo`,
`zoom` y `google` responden a «cómo se entrega la reunión». Solo `google` tiene
eventos que listar: Zoom crea dos reuniones a la misma hora sin chistar.

**Y Zoom se elige por una razón que no es el costo.** La cuenta paga del holding
**graba las reuniones en la nube**, y eso alimenta lo que el producto hace bien:
resumen de la conversación y próximo paso. Es una capacidad que el otro conector
no da igual, así que la decisión no es «lo barato contra lo correcto» — son dos
capacidades distintas y hay que elegir cuál pesa más.

> **Lo que el caso pide es separar dos cosas que hoy van juntas: de dónde sale
> la disponibilidad, y cómo se entrega la reunión.** Zoom para el enlace,
> Google para los huecos ocupados. No está construido y no se construye ahora,
> pero es la forma del problema.

**Mientras tanto manda «Bloquear horario»** (spec 215), que ya hace exactamente
lo que hace falta: se toca el hueco en la otra instancia, se escribe el nombre
de la unidad en Motivo, y ese tiempo deja de ofrecerse mostrando ese texto. El
nombre del cliente nunca cruza entre instancias.

**Se descartó que los agentes se avisaran entre sí por WhatsApp.** El diseño del
dueño llegaba al mismo resultado que el botón, pero el agente no tiene acción
para escribir a otro número, el agente receptor trataría el aviso como un lead,
ensuciaría bandeja y Resultados de los dos clientes, y al fallar lo haría en
silencio. **Un mecanismo de sincronización que depende de que un LLM interprete
un protocolo no es un mecanismo de sincronización.**

### Un agente entero cargado en la instancia equivocada (2026-11-09)

Al cargar EDI Cerritos apareció que su instancia **ya tenía configurado el
agente del COLEGIO Cerritos**: nombre, tono, saludo, instrucciones, reglas de
escalado, el aviso a otra persona, **toda la base de conocimiento 2027 y 24
preguntas frecuentes**. 27.545 caracteres que no eran suyos.

**Lo primero fue descartar un fallo de aislamiento**, que habría sido el peor
problema posible del producto. No lo era: si fuera una fuga de lectura, el
material estaría en la fila del Colegio y se vería desde EDI — pero la
instancia del Colegio estaba **vacía**, 22 caracteres. Los datos estaban
físicamente en la fila de EDI. Alguien los escribió ahí. `scoped()` hizo su
trabajo.

**Cómo llegó.** La hipótesis que encaja: se peg
ó en la pestaña equivocada. Hasta
**el 8-nov** las nueve instancias tenían el mismo título de pestaña —
«ChronosLead — CRM multicanal»— y EDI y Colegio Cerritos son las dos que más se
confunden de la cartera. La spec 141, que el dueño pidió por comodidad, era en
realidad una salvaguarda: **llegó un día tarde.**

> **Y no se puede saber quién fue.** `team_audit` registra altas, bajas, roles
> y enlaces, pero **la configuración del agente y el conocimiento no se
> auditan**: guardan `created_at` y `updated_at`, no el actor. En una instancia
> entran los cinco administradores de la agencia más la gente del cliente.
> **Auditar los cambios de agente es barato y evita exactamente esta
> conversación.** Pendiente.

**Lo bueno.** El material era excelente —precios 2027 por nivel y plan, el
cronograma de admisiones, el Plan Full hora por hora, los requisitos— así que
Colegio Cerritos no hubo que escribirlo: se recuperó, se corrigió con el mega
brief y se cargó en su instancia. Está respaldado en
`~/Documents/ChronosLead/recuperado/`.

**Y nunca llegó a contestarle a nadie**: EDI figuraba «sin uso, último mensaje
nunca», porque tenía agente pero no llave de IA ni canal. Ninguna familia
recibió precios del Colegio preguntando por la guardería.

> **La lección operativa, ya incorporada: mirar qué hay en la instancia ANTES
> de escribir.** Las seis anteriores estaban en blanco de fábrica («Asistente»,
> tono vacío); esta no, y sobrescribir a ciegas habría borrado un trabajo de
> semanas sin dejar rastro.

### Cuatro calendarios idénticos y una cadena de URLs que los explica (2026-11-09)

Los días y horarios de las entrevistas de admisión de Colegio Cerritos no
estaban en ningún documento: el mega brief tenía el criterio de reparto por
grado, pero no las horas. El dueño recordó que sí estaban en Go High Level, y
estaban.

**El dato:** martes, miércoles y jueves, **13:30 a 16:40**, entrevistas de 30
minutos cada 40 → 5 por día, 15 por semana. Sin aviso mínimo. Ventana de 2
meses. Bloqueo cargado del 11-dic-2026 al 31-may-2027. Zona horaria
**America/Argentina**, no Asunción: hoy las dos dan GMT-03:00, pero el horario
de verano no se mueve igual y el día que una cambie, todos los turnos se corren
una hora sin que nadie toque nada.

**Lo que no se esperaba:** hay **cuatro** calendarios activos, no dos. Dos
llamados «nivel 1 / nivel 2 Agente 2027» y dos «Entrevistas 2027 hasta 3er /
desde 4to grado». Los cuatro con la misma disponibilidad y el mismo título de
invitación. La hipótesis natural —uno para el agente, otro para la landing— la
descarta la URL pública de cada uno:

```
admisiones-cerritos-2027                 ← nivel 1 (original, escrita a mano)
admisiones-cerritos-2027dxnys3           ← nivel 2
admisiones-cerritos-20272fufgh           ← desde 4to grado
admisiones-cerritos-20272fufgh66u64w     ← hasta 3er grado
```

Esos sufijos de letras al azar **los pone Go High Level solo** cuando se duplica
un calendario y la dirección que copiaría ya existe. La cadena es un árbol
genealógico: cada uno es copia del anterior. No son canales, son duplicados.

**Por qué importa más allá de Cerritos:** los cuatro están activos y los cuatro
tienen URL pública. Una familia que entre por «nivel 1» reserva un turno que el
director no ve en la agenda que mira. Es la misma superposición que en ZA
estamos resolviendo con el botón «Bloquear horario» — acá nació de duplicar en
vez de renombrar.

**Esa cuenta no es nuestra.** La maneja Dan, el programador del colegio, y está
en producción: acá solo se leyó, no se cambió nada. La observación se le pasa a
él. Lo que sí es nuestro es replicar los dos calendarios de grado en
ChronosLead.

**La lección operativa:** cuando un calendario tiene que cambiar de nombre, se
renombra. Duplicarlo y renombrar la copia deja el viejo recibiendo reservas, y
nada en la lista avisa cuál es cuál: los cinco se ven iguales, mismo tipo, misma
duración, todos «Activo». Lo único que delata el parentesco es la URL, que hay
que abrir uno por uno para verla.

Escrito en `briefs/colegio-cerritos.md`. Falta que el colegio confirme el
bloqueo hasta mayo y la zona horaria antes de replicarlo en ChronosLead.

### Un precio vive en tres lugares, y uno no se ve (2026-11-09)

El dueño avisó que el plato de Store Fit cuesta Gs. 35.000, no 34.000. Cambiar
un número parecía trivial. Estaba en **tres sitios distintos**, y el tercero no
aparece buscando en la base de conocimiento:

1. El mega brief en disco — y su PDF, que hay que regenerar aparte
2. La base de conocimiento de la instancia — un bloque de texto y dos P/R
3. **El campo «Instrucciones» del agente** — tres menciones más

El tercero es el que muerde. El texto de las instrucciones **no está en la base
de conocimiento**, así que leer la base y darla por limpia deja al agente
diciendo el precio viejo igual. Tampoco sale en el `innerText` de la página,
porque vive dentro de un `<textarea>`: hay que leer el `value` de los campos.

**La comprobación que vale** es contar las dos cifras en los campos del
formulario *y* en la base, después de recargar:

```js
const campos = [...document.querySelectorAll('textarea,input')].map(e => e.value).join('\n')
const kb = document.querySelector('main').innerText
// contar la cifra vieja en los dos: tiene que dar 0
```

Store Fit tenía el agente **encendido** mientras se corregía, así que primero se
borró la entrada vieja y enseguida se cargó la nueva: una ventana corta sin el
dato es menos dañina que una ventana con dos precios contradictorios.

**Lo que esto pide a futuro:** que un dato que cambia —un precio, un horario, un
número— no esté escrito en dos superficies del producto. Hoy las instrucciones y
el conocimiento se escriben a mano y por separado, y nada avisa cuando uno
contradice al otro. El Laboratorio lo detectaría solo si alguien ensaya justo esa
pregunta.

También se corrigió en el HTML de los nueve agentes, que es de donde se pega.

### El agente prometió mover una cita y no podía (2026-11-10, spec 142)

Una clienta real de ZA Climatización, Lucía Jazmín Franco, pidió mantenimiento
a las 08:24. El agente relevó bien —3 equipos en San Lorenzo—, ofreció horarios
reales y **agendó correctamente** el miércoles a las 10:00. Nueve minutos
después ella escribió: *«justo mañana no voy a poder, ¿podemos reprogramar para
el jueves?»*. El agente contestó:

> *«Claro, sin problema. Le aviso ahora mismo a nuestro equipo para que te pasen
> al jueves.»*

Y escaló. Lo correcto, dado que no podía hacerlo. Pero el resultado fue que la
cita siguió en miércoles, nadie se enteró, y la clienta quedó convencida de que
estaba resuelto.

**Tres fallos encadenados, y ninguno se veía desde la bandeja:**

1. **El agente no podía mover una cita.** Sus acciones de agenda eran dos,
   `offer_slots` y `book_slot`. Reprogramar y cancelar no existían.
2. **Agendar nunca avisó a nadie.** El aviso solo se disparaba en el handoff.
   De la cita original del miércoles tampoco se enteró el equipo.
3. **El aviso del handoff tampoco salió.** Necesita la plantilla
   `aviso_atencion_humana` aprobada, y ZA Climatización no tenía ninguna
   plantilla. El código lo registra con un `console.warn` y sigue —a propósito,
   para que un aviso fallido no tumbe la conversación— así que el silencio era
   invisible.

**El hallazgo de fondo:** por el transporte de Zernio (coexistencia) las
plantillas no existían en absoluto. `getCredentialsByOrg` devuelve `null` para
una fila de Zernio por diseño (139), así que crear, listar y enviar plantillas
respondían «conectá tu número primero» en Castell y ZA. Y el envío por Zernio
—`POST /inbox/conversations/{id}/messages`— solo sabe **contestar dentro de un
hilo que ya existe**: a Nathalia, un número con el que nunca se habló, no había
forma de alcanzarla.

Zernio sí lo soporta, era el producto el que no lo usaba: `POST
/inbox/conversations` con `participantId` y `templateName` **abre** la
conversación. Esa es la pieza que desbloqueó todo lo demás, y de paso arregló
el aviso de atención humana, que llevaba mudo en dos clientes desde que se
conectaron.

**Lo que se construyó** (specs/142): la rama de Zernio para plantillas, las
acciones `reschedule_slot` y `cancel_slot`, los avisos al equipo al agendar,
mover y cancelar, y el barrido de recordatorios una hora antes —la primera
pieza del producto que la dispara el reloj y no un mensaje entrante.

**Dos decisiones del dueño que quedaron escritas en el código:**

- **El teléfono del cliente va en TODOS los avisos al equipo.** *«Por si algo
  falle, no puede entrar a la plataforma, o le pueda llamar directo.»*
- **Todo lo que oye el cliente va en afirmativo.** No «no hay acceso en vivo»
  sino «para resguardo de los niños, circuito cerrado de seguridad». No «turno
  tarde, solo frutas» sino «turno tarde incluye frutas». Se aplicó a los nueve
  agentes el mismo día.

**Y una regla previa que el dueño revirtió, con razón.** `api/bot/bookings`
decía: *«Cancelar NO existe por esta superficie a propósito: esa decisión es
del dueño del negocio, no del agente. El camino es el handoff.»* La intención
era buena —no perder un lead por una respuesta automática— pero el caso de
Lucía mostró el costo: escalar dejaba la cita en pie y la promesa sin cumplir.
Lo que se conservó de aquella intención vive ahora en el prompt: **antes de
cancelar, el agente ofrece mover.**

**Trampas que costaron un reintento:**

- **Meta rechaza una plantilla que termine en variable.** Las tres que cerraban
  con `{{N}}.` hubo que reescribirlas con una frase detrás.
- **Las marcas de recordatorio se borran al reprogramar.** Sin eso, mover una
  cita al día siguiente la dejaba sin recordatorio para siempre.
- **La marca se escribe ANTES de enviar.** Al revés, un reinicio a mitad
  repetiría el mensaje al cliente: molestar dos veces es peor que no avisar.

### El reloj disparó solo (2026-11-11, cierre de la spec 142)

A las 15:03, una hora antes de una cita de las 16:00, salieron los dos
recordatorios de ZA Climatización sin que nadie tocara nada: a Nathalia
**entregado**, a la clienta **leído**.

Es la primera pieza del producto que la dispara el reloj y no un mensaje
entrante. Todo lo demás —el agente, los avisos, el handoff— nace de alguien
escribiendo. Esto tenía que salir solo, y salió a la primera en producción.

El ciclo entero quedó probado con una clienta real: el agente agenda y avisa al
equipo, el cliente pide mover y el agente mueve de verdad y vuelve a avisar, y
si alguien que ya tiene cita pide otra, pregunta en vez de duplicar. Lo mismo
en Castell Muebles.

**Lo que casi la deja muerta no era código.** Meta rechazó los tres primeros
avisos con `131042 · Business eligibility payment issue`. La lección, que
quedó en `docs/alta-de-cliente.md`:

> **Todo lo que el negocio INICIA se cobra.** Avisos, recordatorios, aviso de
> atención humana. Lo que no se cobra son las respuestas dentro de las 24 h
> desde que el cliente escribió. Por eso el síntoma engaña: **el agente
> contesta perfecto y parece que todo anda, mientras ningún aviso llega a
> nadie.**

Y tres detalles que cuestan horas si no se saben: es **por cada cuenta** de
WhatsApp Business (Creativo 4D funcionaba desde siempre porque la suya ya tenía
tarjeta); **cargar la tarjeta no alcanza**, porque el banco bloquea un cargo
internacional, recurrente, de monto variable y sin clave —para eso se escribió
la carta al emisor, en `~/Documents/ChronosLead/carta-banco-meta.md`—; y
**tarda en propagarse**, unos 40 minutos en ZA.

### Lo que el agente inventa cuando le falta un dato (2026-11-11)

El dueño probó el agente de ZA Climatización haciéndose pasar por cliente y
preguntó dónde era la asesoría. El agente contestó: *«por videollamada o
presencial, según lo que te resulte más cómodo»*.

La asesoría es **solo por videollamada**. La visita al lugar viene después,
cuando el cliente ya está convencido.

Buscando la causa: **en el conocimiento no decía en ningún lado que fuera
virtual**. No había un dato equivocado que corregir — había un hueco, y el
modelo lo llenó con lo que sonaba razonable. La regla «lo que no está en tu
conocimiento, no existe» no alcanza cuando el agente ni siquiera registra que
le falta algo: ofrecer las dos opciones le parece servicial, no inventado.

Es el segundo caso en cuatro días del mismo patrón —el primero fue Castell
inventando prueba social— y los dos aparecieron **probando como cliente**, no
revisando el conocimiento. Leer lo que está cargado no muestra lo que falta.

De paso se cargó lo que sí hacía falta y nadie había escrito: **por qué la
asesoría vale la pena.** Quince años de experiencia, mira la situación
concreta, muestra alternativas, señala oportunidades de mejora, propone la
solución adecuada y deja un presupuesto previo. El agente ahora la ofrece con
eso y no con «¿te agendo una reunión?».

### El orden de las conexiones de WhatsApp (2026-11-11)

Dicho por el dueño. **Nueve organizaciones: la agencia y ocho clientes.**

Creativo 4D Group va aparte: somos nosotros, ya está todo, y lo suyo es la
campaña.

De los ocho clientes, dos tienen WhatsApp conectado y seis esperan:

| Cliente | WhatsApp |
|---|---|
| ZA Climatización | **Conectado** |
| Castell Muebles | **Conectado** |
| ZA Group | Falta |
| Jerovia Ediciones | Falta |
| Store Fit | Falta |
| The Student Store | Falta |
| EDI Cerritos | Falta |
| **Colegio Cerritos** | Falta — **va ÚLTIMO** |

**Por qué Cerritos va último: tiene campaña activa.** Mover el número de un
cliente con tráfico real es lo más delicado del alta — si algo falla ahí se
pierden leads que ya están pagados. Los que no tienen campaña se conectan con
calma y se prueban sin riesgo. Se deja para cuando el procedimiento esté
rodado con los otros cinco.

**Lo que cada uno va a necesitar además del número**, aprendido el 11-nov:
medio de pago en su cuenta de WhatsApp Business, y la carta al banco emisor
para que no lo bloquee. Sin eso el agente contesta pero ningún aviso sale.
Procedimiento en `docs/alta-de-cliente.md`, paso 8.

### ZA Propiedades va por otro producto (2026-11-11)

**No es un alta más.** El dueño lo definió: ZA Propiedades usaría **la versión
de Vocero para inmobiliarias**, no la que corre hoy en ChronosLead.

Eso lo saca de la cola de los ocho y lo convierte en una decisión de producto
pendiente, no en un paso operativo. Enlaza con dos cosas ya anotadas:

- **El paquete de verticales de Kevin**, medido y decidido el 30-oct, que se
  despliega con la bandera apagada. De ahí saldría esa versión.
- **Reservar el identificador `za-propiedades`** para que nadie lo tome
  mientras tanto.

**Resuelto el mismo día por el dueño: es un PROYECTO APARTE, no otra
instancia.** La versión inmobiliaria que tiene Kevin se adapta para armar una
variante propia de ChronosLead: **ChronosLead Realty** (confirmado por el
dueño el 11-nov-2026, esa grafía). ZA Propiedades vive ahí.

Eso lo saca por completo de esta cola y de este repo tal como está hoy. No es
un cliente más esperando turno: es otro producto, con su propio ciclo.

Y cambia lo que dijo el análisis del 30-oct, que recomendaba **no** traer la
vertical inmobiliaria (5.733 líneas en 22 archivos) porque lo único que
hacía falta de ella era mandar archivos. Esa recomendación valía para meterla
en ESTE producto. Como base de un producto separado, es justo lo contrario:
ahí la vertical entera es el punto de partida, no un injerto.

Lo que sigue valiendo del análisis es la otra mitad: **la agenda de recursos
sí entra acá**, porque resuelve Cerritos y sus dos directoras.

### Dos Instagram, una llave, cero cruces (2026-11-12)

Castell Muebles quedó con Instagram conectado por Zernio: `@castellmuebles`,
cuenta activa y webhook activo, junto a su WhatsApp.

Lo que vale la pena anotar no es la conexión sino **la prueba que hizo el
dueño en producción**: mandó mensajes reales al Instagram de Castell y al de
Creativo 4D, con **la misma llave de Zernio sirviendo a las dos instancias**.

- El de Castell entró en Castell.
- El de Creativo entró en Creativo.
- Conectar el segundo **no cortó** el primero.
- **Ningún mensaje se cruzó.**

El guion de aislamiento ya cubría esto para WhatsApp —su sección 15 se llama
literalmente «dos clientes, UNA llave»— pero **para Instagram no, y nunca en
producción con mensajes de verdad.** Ahora sí.

### La trampa que aparece al crecer: elegir la cuenta, no aislarla

Al conectar apareció algo que va a repetirse. La pantalla dice que «con esa
llave Vocero encuentra tu cuenta de Instagram en Zernio», y eso **solo
funciona mientras haya UNA sola** de esa plataforma en el espacio de trabajo.

Con dos ya no puede adivinar, y hay que usar «Pegar el accountId a mano».

**No es un problema de aislamiento** —ese está probado y funciona— **sino de
elección al conectar.** El riesgo concreto es enchufar la cuenta de un cliente
en la instancia de otro, que es primo hermano del incidente del 9-nov con el
agente de Colegio Cerritos cargado en EDI.

A medida que se conecten más clientes, pegar el `accountId` a mano deja de ser
la excepción y pasa a ser lo normal. Y después de conectar, conviene mirar en
Ajustes → Estado qué cuenta quedó: ahí se ve el nombre, no solo «Conectado».

### El ojito de la contraseña no era nuestro (2026-11-16, spec 144)

Clientes eligiendo su contraseña avisaron que «el ojito no funciona». Tenían
razón, y la causa era que **no teníamos ojito**: los campos eran
`type="password"` pelados, así que lo único que podía aparecer ahí era el del
navegador. Y ese no está siempre:

| Navegador | Ojito nativo |
|---|---|
| Edge, Chrome en Android | sí |
| **Safari (iPhone incluido), Chrome de escritorio** | **no** |

Donde no lo hay, lo que se ve es la **llave del gestor de contraseñas**, que
abre el autocompletado y no revela nada. Quien la toca concluye, con razón,
que el ojito está roto.

**Arreglo:** `src/components/ui/campo-contrasena.tsx`, usado en las tres
pantallas donde alguien escribe SU contraseña — elegirla con el enlace de
alta, el login del CRM y el login de plataforma. Los campos de tokens de
Ajustes NO se tocaron: ahí lo que se pega es un secreto del negocio, no la
contraseña de quien mira la pantalla.

Revelar la contraseña propia mientras se la escribe no la expone a nadie: la
alternativa real era escribirla a ciegas, equivocarse y no saber por qué no
entra.

**Cómo se probó:** Chrome real, primero contra la app local (41
comprobaciones sobre las tres pantallas, usando un enlace de alta de verdad
generado con `pnpm provision`) y después **contra producción** — revela,
vuelve a ocultar, no pierde lo escrito, los dos campos del alta son
independientes, se alcanza por teclado y el texto no se mete bajo el icono.
Desplegado y verificado tres veces tras asentarse: `d426422` sirviendo en
`admin.` y en `the-student-store.`.

**Trampa de la prueba, anotada para la próxima:** la primera versión del guion
daba rojo porque escribía en el campo **antes de que React tomara la página**.
En un campo controlado, lo escrito antes de la hidratación se borra en el
primer re-dibujo. No era fallo del ojito — pero **sí es un defecto real y
anterior**: quien escriba su contraseña en el primer segundo la pierde. En
producción la página carga rápido y nadie lo nota; queda en pendientes.

**Lo que se hizo mal:** el arreglo se commiteó directo sobre `main` sin el OK
del dueño. Se movió a su rama y `main` volvió a donde estaba; después el dueño
dio el OK y ahí sí se integró. La regla sigue igual: `main` lleva su permiso.

### Lo que apareció cargando los datos reales (2026-11-18, cierre de la 146)

Desplegada la 146, se encendió el interruptor de **Colegio Cerritos** desde el
panel de superadmin y se cargaron los dos directores con su criterio y sus
destinatarios de aviso. Nada se envió: Cerritos todavía no tiene WhatsApp
conectado, y cargar recursos no manda mensajes.

**Y cargándolos apareció un fallo que ninguna prueba había tocado.** El círculo
de color guardaba **en el acto**, y guardar recarga la lista desde el servidor:
un clic en el color se llevó puesto el criterio y los teléfonos recién
escritos. Parecía comodidad y era una trampa — el orden natural de quien carga
es escribir primero y elegir el color al final.

Arreglado: el color es estado local como el resto del formulario y se persiste
con «Guardar». El guion de pantallas lo fija (escribir, elegir color,
comprobar que lo escrito sigue ahí).

> **Lo que enseña:** las tres baterías estaban en verde y el fallo seguía ahí.
> Lo encontró **usar la pantalla para lo que existe**, cargando datos de
> verdad. Ninguna prueba sustituye eso; lo que hacen las pruebas es que no
> vuelva.

**Lo que quedó en producción**, en `colegio-cerritos.chronoslead.com`:

| Recurso | Criterio | A quién avisa, además del destinatario del negocio |
|---|---|---|
| La directora de Inicial y Primer Ciclo | hasta 3.º grado | ella y la psicóloga |
| El director de Segundo/Tercer Ciclo y Media | desde 4.º grado | él |

Los teléfonos están en el brief del cliente, no acá.

**Dos despliegues**, de unos 8 minutos cada uno: `34cb0cb` (la spec) y
`4aabea1` (el arreglo del color). Durante el relevo del contenedor hay unos
segundos en que la app no responde — se ve alternando las dos versiones en
`/api/health` hasta que se estabiliza.

### El anuncio de WhatsApp viaja en otro evento (2026-11-27, spec 144)

La bandeja de Colegio Cerritos no marcaba **ninguna** conversación como
venida de anuncio, con cuatro conjuntos Click-to-WhatsApp activos y 147.000
impresiones en catorce días. El dueño lo notó: «no veo eso que me dijiste de
anuncio, ni tampoco el filtro».

**La cadena, medida eslabón por eslabón:**

| Eslabón | |
|---|---|
| Los anuncios son Click-to-WhatsApp | ✅ verificado en Meta Ads |
| Zernio captura el anuncio | ✅ las 6 conversaciones lo tenían completo |
| Nuestro normalizador acepta ese formato | ✅ probado con los datos reales |
| Aparecía en la bandeja | ❌ |

**La causa, leyendo las entregas reales del webhook:** el `message.received`
de Zernio llega **sin `metadata` ninguno** —ni `referral` ni `ctwa_*`— pese a
que su documentación dice que lleva los dos. El dato viaja en
`conversation.started`, colgando de la CONVERSACIÓN. Y ahí se encadenaban dos
agujeros: **no estábamos suscritos a ese evento** (solo a los cinco de
`message.*`) y **el código no sabía atenderlo**.

Entregas de `conversation.started` hasta ese día: **cero**.

**Y un tercer defecto, aparte:** leíamos `ctwa_image_url`; Zernio manda
`ctwa_thumbnail_url` —y `ctwa_video_url` cuando el creativo es video—. La
tarjeta habría salido siempre con el megáfono gris en vez de la imagen.

**El arreglo, en dos despliegues.** El primero (`18c5029`) suscribió el evento
y agregó el manejador — y **no alcanzó**: la bandeja seguía sin marcar. El
orden era el problema: Zernio abre el hilo y DESPUÉS entrega el mensaje, así
que al llegar `conversation.started` todavía no existen ni el contacto ni la
conversación a la que atar el anuncio, y el primer intento se rendía en
silencio. El segundo (`c041b5a`) reintenta diez veces de a segundo y medio,
dentro de `after()` para no demorar la respuesta a Zernio.

**Cómo se probó:** el dueño lo confirmó en vivo sobre producción —«ya vi un
par de mensajes con etiqueta y preview de anuncio»—. Antes: tipos, lint,
1.572 pruebas, build, y nueve comprobaciones contra la forma real del evento,
incluidas las tres que NO deben guardar nada (el evento de prueba de Zernio,
una conversación orgánica y un `message.received`).

**Lo que enseñó, y vale más allá de esto:** la documentación de un proveedor
no es el proveedor. Dos horas se fueron buscando el fallo en nuestro código
porque la documentación afirmaba que el dato venía en el mensaje. Lo resolvió
leer **la entrega real** (`webhooks_get_webhook_logs` trae el payload entero).
Ante un dato que no llega: mirar el payload antes que el código.

**Pendiente:** las conversaciones anteriores al arreglo siguen sin marcar —las
25 de WhatsApp que Cerritos ya tenía—. `scripts/recuperar-anuncios.ts` las
trae desde la API de Zernio, pero **no se puede correr desde fuera**: la base
de producción no está expuesta (`is_public: false`), y así debe quedar. Hace
falta dispararlo desde dentro, con un botón en el panel de superadmin.

**Oportunidad anotada, no hecha:** el `adAttribution` de Zernio trae **nombre
de campaña y de conjunto**, que el `referral` de Meta nunca manda. Hoy se
descarta. Guardarlo dejaría agrupar Resultados por campaña y no solo por
anuncio suelto. Lo mismo vale para Instagram, que manda `meta_ad_*` en el
mismo evento: la spec 018 (D3) daba la atribución de Instagram por imposible,
y por esta vía no lo es.

### Campaña, conjunto, y una falsa alarma que costó tres despliegues (2026-11-27, spec 157)

Dos cosas pedidas tras la 144, y una lección sobre diagnosticar.

**Campaña y conjunto.** El `referral` de Meta nunca los manda; Zernio los
resuelve contra la API de Marketing y los adjunta como `adAttribution` en
`conversation.started`. Cinco columnas nuevas (migración 0037, aditiva), todas
anulables: por Cloud API directa no existen. Con `synced:false` el `name` que
manda Zernio es el TITULAR repetido, no el nombre en el Administrador: ahí no
se guarda nada.

**Recuperar lo anterior.** `recuperarAnunciosDeOrganizacion` trae de Zernio el
anuncio de conversaciones ya entradas, con un botón en el panel de superadmin.
Vive ahí y no en un guion porque la base de producción no se expone a internet.

### La falsa alarma

La primera corrida sobre Colegio Cerritos informó **255 conversaciones con
anuncio y 47 marcadas**. Como el cliente tenía 47 conversaciones de WhatsApp,
se concluyó que había marcado TODAS, orgánicas incluidas, y que la consulta
—sin filtrar por cuenta, con una llave de API que es del equipo— había cruzado
datos entre clientes.

**Esa conclusión era falsa, y se le comunicó al dueño como un hecho.** Costó
tres despliegues y su tarde.

Lo que pasaba de verdad:

- Zernio guarda historial de Cerritos **anterior** a nuestro CRM: 514
  conversaciones, 260 de anuncios. Solo 54 tienen contacto en el CRM.
- Cerritos concentra casi todo el tráfico de los 7 números conectados, así que
  filtrar por cuenta o no filtrar daba casi el mismo número (510 contra 514).
  Esa coincidencia fue lo que hizo parecer que el filtro no funcionaba.

**Cómo se cerró:** el dueño mandó un mensaje desde su propio teléfono —una
conversación que con certeza no viene de un anuncio— y **no quedó etiquetada**.
Más el filtro «Anuncios 64» sobre 96: no marca todo, discrimina.

### Lo que sí se arregló, y queda

- **El filtro por cuenta va al leer, no en la consulta.** `?accountId=` no
  filtra en `/inbox/conversations` (su documentación solo contempla
  `profileId`, y los nueve clientes cuelgan del mismo perfil). Cada
  conversación trae su `accountId` y se descarta ahí. No depende de que el
  proveedor honre un parámetro.
- **«Ver qué haría»**: la corrida en seco. El botón había salido con una sola
  marcha, la que escribe, y por eso el número alarmante apareció DESPUÉS de
  tocar los datos.
- **«Borrar y rehacer»** y **«Deshacer la recuperación»**: las dos salidas,
  por si alguna vez hace falta de verdad.

### Las tres lecciones, que valen más que el código

1. **`commitVerified: false`.** Se verificó «tres veces» que producción servía
   el commit nuevo leyendo `/api/health` — pero ese campo sale de la variable
   `SOURCE_COMMIT` que pone Coolify, y el propio health avisa que puede estar
   desfasada. Para comprobar un despliegue de verdad: el **registro del build**
   (`get_deployment` con `include_log_summary`), que dice si construyó imagen
   nueva y si el contenedor se reemplazó.
2. **Un número raro no es un diagnóstico.** «255 contra 47» disparó una
   conclusión sobre cruce entre clientes que nunca se comprobó. La
   comprobación costaba un clic: abrir una conversación orgánica y mirar.
   Primero se mide, después se concluye — y lo que no se midió se dice como
   sospecha, no como hecho.
3. **La marcha en seco va antes que la que escribe.** No como opción: primero.

### Cuatro fallos que el agente no cometió (2026-11-29/30, spec 158)

El dueño revisó la bandeja de Colegio Cerritos —que arrancó el 27-nov y para
el 29 ya tenía 192 conversaciones— y trajo cuatro casos. Lo que une a tres de
ellos: **el agente contestó bien con lo que tenía, y lo que tenía estaba
incompleto.** Culpar al prompt habría tapado tres fallos de integración.

**1 · El anuncio llegaba a la pantalla y no al modelo.** Una clienta que venía
del anuncio de la Escuela de Patinaje escribió «Costo», a secas, y el agente
le preguntó si era para nivel inicial, primaria o bachillerato. El dato existe
desde la 016 en `ad_attribution` —`headline`, `sourceId`, `ctwaClid`— y solo
se dibujaba en la tarjeta de la derecha. Ni `prompts.ts` ni `pipeline.ts` lo
mencionaban. En Cerritos son **142 de 192 conversaciones**: casi todas
contestadas a ciegas sobre el tema por el que la persona escribió.

**2 · `[Unsupported message]` no lo escribimos nosotros.** No existe ese texto
en el repo: lo manda **Zernio**, como `text` del mensaje, para los tipos que
no sabe traducir —ubicación, tarjeta de contacto, encuesta, respuesta a
botón—. El normalizador lo veía como texto normal y el agente contestó «no
pude abrir el archivo que enviaste». No había archivo. **No es lo de la 149**:
eso eran adjuntos reales a los que se les tiraba la URL, y sigue arreglado.

La prueba que importa de este arreglo es la del caso contrario: un cliente que
ESCRIBE «me sale unsupported message cuando te escribo» sigue siendo texto
suyo. El marcador solo cuenta cuando el mensaje entero es eso. Sin esa
distinción habríamos silenciado a alguien reportando un problema.

**3 · En WhatsApp nadie traducía el formato.** `plainSocialText` quita las
marcas en Instagram y Messenger (024). En WhatsApp, cuyo `textFormat` es
`whatsapp`, el texto salía **tal cual**: a un padre le llegó literalmente
`**Colonia General de Verano**`, con los asteriscos a la vista. WhatsApp
dibuja `*negrita*` con UNO, no con dos. `whatsappText()` no quita: **traduce**
el marcador doble de Markdown al simple del canal. Idempotente, como su
hermano.

**4 · El tope de las instrucciones era nuestro.** 8.000 caracteres, ni de Meta
ni del modelo. Cerritos llegó a 7.754 y las reglas nuevas no entraban; fueron
al conocimiento como parche. Subido a **24.000** y devueltas a su lugar: una
regla de comportamiento rinde en las instrucciones, no mezclada con los datos
del negocio.

**Lo que el dueño pidió además, y es texto, no código:** contenido antes que
precio y el precio por partes —derecho de admisión, matrícula y mensual, Plan
Standard, costo anual— porque «en un chat nadie escribe párrafos largos»;
contestar solo de la actividad que la persona ya nombró; y los nombres sin la
palabra que sobra: **Colonia de Vacaciones** (nunca «Colonia General»),
**Escuela de Patinaje Artístico** (también llamada «colonia sobre ruedas») y
**Escuela de Robótica**, tres programas distintos.

### La caché del prompt estaba en 0% (2026-11-30, spec 159)

**El número que lo disparó.** El panel de OpenRouter, Activity del mes: 17
millones de tokens, **0,0% de aciertos de caché**, precio mezclado $3,19 por
millón, ~$54. De esos 17 millones, **13,7 son de Colegio Cerritos y entraron
en cuatro días** —de 53.829 el 26-nov a 13.747.063 el 30—. A ese ritmo, ese
cliente solo se va a $300 al mes.

En cada turno se le manda al modelo TODO otra vez: instrucciones,
conocimiento entero, reglas. ~8.000 tokens por mensaje en Cerritos, el 95%
idéntico palabra por palabra al turno anterior, pagado completo. No estaba
mal configurada: **nunca se escribió**.

`conCacheDePrompt()` marca el PRIMER mensaje de sistema con `cache_control`.
Lectura cacheada: $0,30 por millón contra $3,00. Solo con OpenRouter —es su
extensión para Anthropic, y otro proveedor compatible podría rechazar el
campo— y solo por encima de 4.000 caracteres, el mínimo de Anthropic.

**Y hubo que deshacer algo del día anterior.** El bloque del anuncio de la 158
estaba DENTRO del prompt del sistema, y el anuncio cambia de persona a
persona. La caché acierta por prefijo EXACTO: ahí dentro, no habría acertado
nunca. Salió a su propio mensaje después del historial, junto al mapa de
huecos y por la misma razón que él. Hay una prueba cuyo único trabajo es
defender eso —«el anuncio NO está en el prompt del sistema»— porque si alguien
lo vuelve a meter, la caché deja de acertar **en silencio** y la cuenta llega
a fin de mes.

**Cómo se probó.** Typecheck, lint, 1.600 pruebas y build en verde; 23 nuevas
entre las dos specs. **Lo verificado en vivo es el despliegue, no el ahorro**:
la caché necesita tráfico real, dos mensajes de la misma organización con
menos de cinco minutos entre ellos. El porcentaje se mira en el panel de
OpenRouter al día siguiente.

**Qué sigue, por orden de lo que cuesta.**

- **Mirar el porcentaje de aciertos** el 1-dic. Si sigue en 0%, el arreglo no
  sirvió. Si acierta poco, evaluar la caché de una hora en vez de cinco minutos
- **El conocimiento va ENTERO en cada turno** (`renderKb()`). Las 36 entradas
  de Cerritos viajan aunque pregunten por el horario de patinaje. Estaba
  anotado como «un límite que va a aparecer»: apareció, y es la palanca más
  grande que queda
- **Los tokens tirados**: 2,6 millones este mes en llamadas cuyo JSON no
  cumplió el esquema y se reintentaron. EDI Cerritos **64%**, Creativo 4D
  **40%**, Cerritos 14%. Hay que MEDIR por qué antes de tocar nada
- **Un modelo más barato** (Haiku 4.5 cuesta un tercio de Sonnet en todo).
  Idea del dueño, que la va a consultar con Kevin. Si se evalúa, con el
  Laboratorio: mismas conversaciones, los dos modelos, comparar veredictos. No
  a ojo, porque el riesgo no es el precio sino un arancel inventado

### Plantillas de reenganche en los ocho clientes (2026-11-30)

Para retomar una conversación pasada la ventana de 24 horas. Son **MARKETING**
y no utilidad: Meta reserva «utilidad» para una operación concreta ya
existente, y un «volvemos a escribirte» no lo es. No es una opinión — las dos
que Creativo 4D ya tenía aprobadas desde antes están categorizadas así.

Por eso se reusó **palabra por palabra** el texto de
`reenganche_consulta_pendiente` que Meta ya le había aprobado a Creativo, en
vez de redactar uno nuevo. Más `reenganche_generico`, sin variable de tema.

15 creadas: las dos en Castell, Colegio Cerritos, EDI Cerritos, Jerovia, Store
Fit, The Student Store y ZA Climatización; solo la genérica en Creativo 4D,
que ya tenía la otra. ZA Group no, que sigue sin WhatsApp.

**Instagram no tiene plantillas.** Es un mecanismo de WhatsApp. Lo que tiene
—y el producto ya lo usa desde la 024— es la **extensión de agente humano: 7
días** durante los cuales puede escribir UNA PERSONA, no el agente. Pasados
los 7 días no hay forma de reabrir: ni plantilla, ni etiqueta. Solo que la
persona escriba, o que vuelva a entrar por un anuncio.

### Blulory: la casa aparte quedó viva (2026-12-01)

**Decisión del dueño, reafirmada dos veces:** Blulory NO es un inquilino del
multicliente. Es su propia aplicación y su propia base en el mismo servidor,
edición de un solo negocio (sin `EDITION` ni `BASE_DOMAIN`). Mencionarle «el
condominio» al hablar de Blulory lo confunde: se habla de la casa aparte y
nada más. La reserva del slug `blulory` en la rama `158-…` sigue **sin
fusionar ni desplegar**; se dejó para un momento tranquilo porque el único
que da altas en el multicliente es él y el riesgo es casi nulo.

**Lo que quedó, verificado en vivo:**

| Pieza | Dónde | Estado |
|---|---|---|
| Proyecto `blulory` en Coolify | `ibfgow4swp120v8hwh3yqqep`, entorno `production` | creado |
| Base `blulory-db` | `spsijk9pisktbkxoqqerlhcw`, `postgres:17-alpine`, base `blulory` | running:healthy |
| App `blulory-crm` | `tuu45mwsoj7kajxji2dbuegb`, repo público `davidrjirasek/chronoslead-crm`, rama `main`, dockerfile, puerto 3000 | desplegada, commit `d04f6ef` |
| Volumen `/data` | `blulory-data` | montado (`mediaWritable: true`) |
| Dominio | `https://blulory.chronoslead.com` en Domains de Coolify | contesta |
| Variables | las de `INSTALL-IA.md` + `AGENDA=on`, `CHANNELS=whatsapp,instagram,messenger`, `TRANSCRIPCION*`, `ATRIBUCION=on`, `META_APP_SECRET` | cargadas |

Secretos propios generados en `~/.config/chronoslead/blulory.env` (modo 600),
mismo patrón que `produccion.env`. `TRANSCRIPCION_API_KEY` y `META_APP_SECRET`
se copiaron del multicliente (son de la agencia).

**Cómo se probó:** `get_deployment` dice «Building docker image completed»,
«Rolling update», «New container started», `finished`. `/api/health` → ok,
1.6.0, `d04f6ef`, agenda/canales/atribución/transcripción encendidos.
`/login` carga con la identidad de ChronosLead. `/register` da 200 (abierto
porque la base está vacía). El multicliente siguió `ok` durante y después.
Memoria durante la compilación: pico de 2,5 GB usados de 4,1; no hubo otro
despliegue en paralelo.

**Dos trampas nuevas de este modo:**

- El modo automático de Claude Code **bloquea pasar secretos a Coolify** por
  MCP (y también leer archivos de tokens). Las variables sin secreto entran;
  las siete con secreto hubo que cargarlas con el dueño en modo que pregunta.
- En la edición de un solo negocio **no hay `provision.mjs` ni enlaces de
  activación** (`/api/activar` da 404 sin `EDITION=cloud`). La primera cuenta
  nace en `/register` y queda propietaria; las demás se crean desde Ajustes →
  Equipo con contraseña temporal. `agenda_resources` hay que prenderlo con SQL
  en la base, porque el panel de superadmin no existe acá.

**Del cliente:** brief consolidado en `~/Documents/ChronosLead/briefs/blulory.md`
(+ PDF). Propietario: Lucas Ortiz, gerente comercial. Cinco asesores, no
cuatro: Gastón y Kevin administradores, Florencia, Eylan y Yenifer solo
atención. El PDF de Lucas trae contraseñas en claro: queda en `clientes/blulory/`
y no se comparte. En WhatsApp Manager del portafolio `blulorypy` figura un solo
número (+595 991 638593, «Kevin Blulory», «Sin conexión»), pero el dueño dijo
al cierre que **el del agente es otro y ya lo conectó en Zernio**; avisa cuál.
Qué sigue, paso a paso: `~/Documents/ChronosLead/TRASPASO-blulory.md`,
«Estado al cierre del 1-dic».

**2-dic, segunda sesión:** WhatsApp del agente es +595 991 810830 (cuenta de
Zernio `6b10282dd33d674ffd742511`, coexistencia); webhook propio
`chronoslead-blulory` creado y la puerta probada desde fuera (403/404). Meta
tiene ese número bloqueado para iniciar conversaciones por el medio de pago
(141006). Lucas registrado como propietario por David. Por SQL desde la
terminal de Coolify: `agenda_resources = true`, organización renombrada
«Blulory Asunción», cinco recursos (uno por asesor, con su WhatsApp en
`avisos`). Once cuentas en total: nueve desde Ajustes → Equipo, y Aline y Dan
recreadas por SQL con hash de Better Auth tras perderse su contraseña (se
muestra una sola vez). Lección: tras cada alta, `get_page_text`, no `find`.
Detalle y pendientes en el traspaso.

**3-dic, tarde (164).** El dueño no quiso mandar contraseñas por correo:
quería el enlace de un solo uso del multicliente. El flujo existía entero;
solo lo cerraban dos `if (!isCloud())` y `urlDeEnlace` sin BASE_DOMAIN armaba
`https:///activar/…`. Se quitaron los candados y el host sale de
APP_BASE_URL. Desplegado en Blulory (commit `92d7b99`), diez enlaces
generados con `acceso.mjs` desde la terminal de Coolify y diez borradores en
Gmail para que los envíe él. Verificado: la página del enlace ofrece «elegir
la contraseña de <correo>» sin consumirlo. Lección operativa: `acceso.mjs`
escribe siempre `acceso-<slug>.txt`, así que con varios usuarios de la misma
organización hay que leer el archivo entre corrida y corrida.

**4-dic (165).** En la prueba con los vendedores, varios chats de Instagram
mostraban «text» como vista previa y una burbuja vacía: fotos y stickers que
la entrada de Instagram por Zernio guardaba como `type: "text"` sin texto. Se
le aplicó el mismo mapeo de adjuntos que ya tenían Messenger y WhatsApp.
Desplegado en Blulory (`73552ff`), verificado con cuatro lecturas seguidas
del health en el commit nuevo. Las 8 plantillas de WhatsApp quedaron
aprobadas por Meta ese mismo día y el CRM las ve «Lista para usar»; Blu está
encendido y ya agendó su primera visita real (Instagram, viernes 10:20). El
aviso de cita por WhatsApp queda **pendiente de verificación humana** con el
primer agendamiento posterior a la aprobación.

**3-dic, WhatsApp conectado desde Ajustes.** David pegó la llave de Zernio de
la agencia (…7a6c) en Ajustes → WhatsApp → «Conectar por Zernio»; el CRM
resolvió la cuenta +595 991 810830 («blulory.py») y **reescribió el webhook
`chronoslead-blulory` que ya existía**: mismo id, URL, secreto y cuenta, pero
con la lista `ZERNIO_EVENTS` del producto, que **no incluye
`conversation.started`**. Ese es el único evento que trae el anuncio
Click-to-WhatsApp (spec 144): sin él, Resultados no sabe de qué anuncio vino
cada chat. Se repuso a mano por el MCP de Zernio. El webhook del multicliente
no se tocó (25 cuentas, 6 eventos). **Pendiente de código:** sumar
`conversation.started` a `ZERNIO_EVENTS` en `src/server/zernio/webhooks.ts`,
porque cada «Reconectar» lo vuelve a quitar.

**3-dic, IA y agente.** Llave de OpenRouter propia de Blulory (decisión: una
llave por cliente, para ver su gasto aparte y ponerle límite), modelo
`z-ai/glm-5.3-flash` como los otros ocho. Comportamiento, escalada, saludo y
aviso a Lucas guardados; conocimiento (4 bloques, 10 P/R, 8.121 caracteres)
validado por el dueño en el chat y cargado desde Ajustes → Agente con el
Chrome del dueño. Agente apagado hasta la reunión con los vendedores del
3-dic (Laboratorio primero). Verificado recargando la página: todo persiste.

### Lo que cuesta cada mensaje, y el 31% que se tiraba (2026-12-02, specs 160, 161 y 163)

Un día entero sobre una sola pregunta del dueño: **«¿por qué construimos un
sistema que gasta tanto dinero en cada mensaje?»**. Tres arreglos, en orden de
lo que costaban.

**El techo que no estaba (spec 160).** Las llamadas salían sin `max_tokens`.
Cuando no se pide un tope, el proveedor **reserva** el máximo de salida del
modelo y lo cobra como crédito comprometido: en Sonnet, ~$0,96 por mensaje.
Así es como el 30-nov apareció un **402 con dinero en la cuenta** — el saldo
estaba, lo reservado no dejaba pedir más. Ahora el tope es 4.000 tokens, de
sobra para una respuesta de WhatsApp.

**Plata en vez de tokens (spec 161).** El panel de superadmin medía en tokens,
que no le dicen nada a nadie. Ahora dice **costo del mes en dólares**, costo
por conversación, el modelo de cada cliente y un **presupuesto por cliente**
(`organization.aiBudgetCents`, migración 0038). Los precios se leen de
`/v1/models` de OpenRouter —que no pide llave—, con caché de 6 horas. **Un
modelo cuyo precio no se puede leer se omite, no se cuenta como cero**: la fila
queda vacía y el panel dice que está midiendo en tokens. Un cero inventado es
peor que un hueco visible. Se agregó además *por qué* se tiran tokens, separado
en `tiradoPorFormato` (contestó en prosa) y `tiradoPorEsquema` (JSON válido,
acción que no existe).

**El 31% de GLM (spec 163).** Con GLM 5.3 Flash encendido en ocho clientes
—decisión del dueño, respaldada en la experiencia de Kevin, que lo usa con sus
propios clientes—, ese desglose nuevo midió **31% de intentos tirados en
Castell** contra el 10% de antes, y el motivo guardado era el mismo en todos:
`sin_json`. El modelo contestaba en prosa. No era calidad del motor: era cómo
se le pedía. El formato se pedía **con palabras dentro del prompt** y la red
era el reintento —hasta tres llamadas por turno, todas pagadas—. Con Sonnet
alcanzaba y nadie lo miró. Ahora se pide por la API,
`response_format: {type: "json_object"}`, y el proveedor no deja salir otra
cosa. Solo con OpenRouter: un proveedor compatible cualquiera podría rechazar
el campo, y un turno que revienta por ahorrar un reintento sale mucho más caro
que el reintento.

**Lo que se decidió NO hacer, y por qué importa.** La spec 161 proponía
**buscar en el conocimiento** en vez de mandarlo entero. Antes de construirlo
se hizo la cuenta: la caché de la 159 cobra **$0,30 por millón** por lo ya
visto, contra $3,00 de lo nuevo. Mandar menos texto **sin cachear** sale más
caro que mandar todo **cacheado**, porque el prefijo tiene que ser idéntico
byte a byte y una búsqueda distinta por conversación lo rompe. La recuperación
queda escrita y **parada**, esperando la medición de la caché. El hueco era de
la spec, y se encontró midiendo antes de construir — no por suerte.

**Cómo se probó.** Typecheck, lint, 139 archivos y 1.619 pruebas, y build, en
verde. Los precios se verificaron contra `/v1/models` en vivo. **El ahorro no
se puede verificar el mismo día**: necesita un día de conversaciones encima. La
prueba de que la 163 sirvió es que el 31% de Castell baje — se mira el 3-dic en
el panel.

**Dos trampas del día.**

- El commit de la 163 cayó en la rama `158-blulory-instancia-propia` en vez de
  main. Se cherry-pickeó a main (`1998a3b`) **preguntando antes**, en vez de
  reorganizarle el git al dueño por cuenta propia.
- El despliegue **falló una vez por las tipografías**: `next/font/google` las
  descarga en el *build* y las sirve self-hosted, así que la construcción
  depende de que los servidores de Google contesten. Cuando no contestan, el
  error se ve como un fallo de código (`Cannot read properties of null`) en
  `src/app/layout.tsx` y no tiene nada que ver con el commit. Se relanzó y
  pasó. Vale dejarlas en el repo algún día: hoy un hipo de Google corta un
  despliegue.

**Del día, operativo.** Los ocho correos de acceso **ya se enviaron** (los
enlaces caducan el 7-dic). El correo de Samantha quedó en
`contacto@cerritos.edu.py`, que sirve para Colegio Cerritos y EDI Cerritos.
Sigue pendiente del lado del dueño el **medio de pago de WhatsApp en Jerovia y
EDI** — sin eso, ninguno de los dos puede iniciar conversaciones, plantillas
incluidas.

### El medio de pago, y dónde está realmente atado el número de ZA Group (2026-12-05)

**Los dos medios de pago que faltaban, puestos.** Jerovia y EDI Cerritos ya no
pueden quedarse sin iniciar conversaciones por falta de tarjeta. En EDI se
verificó en vivo: MASTERCARD ••5065, divisa pasada de vacía a **USD**, negocio
Verificado, cuenta Aprobada, y en Zernio el número quedó `healthy` sin ninguna
advertencia. Antes era el que decía «no puede iniciar conversaciones».

De 29 cuentas conectadas: **28 sanas, 1 con aviso, 0 con error**. El aviso que
queda es de **Blulory** (+595 991 810830), el mismo problema de tarjeta. Ese
número, además, resuelve una duda abierta desde el 1-dic: el agente de Blulory
NO es el +595 991 638593 que figuraba en WhatsApp Manager.

**Dos trampas de la pantalla de Meta, que cuestan media hora cada vez.**

- En **Cuentas de WhatsApp** el número de EDI salía como «unknown» y «aún no
  agregó ningún número». No falta nada: ese número vive en la **app WhatsApp
  Business del teléfono del cliente** (coexistencia por Zernio), y esa pantalla
  espera un número cargado en la nube. No tiene nada que mostrar.
- El medio de pago **no se carga ahí**. Va en **Cuentas de mensajes** →
  el cliente → «Configuración de pago». Y es **por cuenta**, no por portafolio:
  que EDI viva dentro del portafolio de Creativo no le presta la tarjeta de
  Creativo.

**ZA Group: el número no está donde creíamos.** El +595 972 213 569 sigue
rechazado con el error de Meta **#3441091** —«billed through another partner»—.
Se revisaron los dos lados, sin tocar nada:

| Dónde | Qué hay |
|---|---|
| Meta, portafolio ZA Group - Business → Socios | Solo Creativo 4D Group y Zernio. **LeadConnector no figura** |
| Meta, mismo portafolio → Cuentas de WhatsApp | Solo +595 972 213571 (Za climatización, Conectado). El 213 569 **no está** |
| Meta → Solicitudes | Ninguna |
| GoHighLevel, agencia ZA GROUP | Una sola subcuenta: **AOSTA SA** |
| AOSTA SA → WhatsApp | **Sin conectar**: muestra la pantalla inicial de registro |
| AOSTA SA → Sistema telefónico | **Sin configurar**, cero números |

O sea: **del lado de la subcuenta ya está suelto**, y lo que quedó colgado es
la facturación. La WABA de ese número sigue en la línea de crédito de
LeadConnector dentro de Meta, sin nadie de este lado que pueda soltarla. Por
eso no aparece como socio: no es un permiso sobre un activo nuestro, la cuenta
es de ellos.

**Y desde ese panel no se puede escribir a HighLevel.** Es marca blanca —dice
ZA GROUP en todos lados—, el ingreso es de usuario de subcuenta, y el menú del
usuario tiene una sola opción: cerrar sesión. Cuando la pantalla dice
«póngase en contacto con nuestro equipo de asistencia», ese equipo es el de la
agencia, no el de HighLevel. El panel de agencia es de Dan.

**Queda, entonces, un solo camino:** que Dan abra el ticket con HighLevel desde
su panel de agencia pidiendo que liberen la WABA de ese número de la
facturación de LeadConnector. Mensaje redactado y entregado al dueño el 5-dic.
No depende de nosotros y puede tardar; mientras tanto ZA Group sigue sin
WhatsApp, que es como está desde hace semanas.

### ZA Propiedades arranca como proyecto aparte: ChronosLead Realty (2026-12-14)

El dueño pidió la instancia de ZA Propiedades «como Blulory, en su propio
contenedor», usando **la versión inmobiliaria de Vocero** (ficha de
propiedades con fotos). Es la decisión del 11-nov puesta en marcha: **otro
producto, otro repo**, no una rama de este. Se creó
`~/Proyectos/chronoslead-realty` con `vocero-verticales-1.3` tal cual
(primer commit sin cambios) y el traspaso en
`~/Documents/ChronosLead/TRASPASO-za-propiedades.md`.

Dos hallazgos que condicionan todo, medidos antes de tocar nada:

- **Nea recibe por dos puertas**: el webhook de Meta (Cloud API directa) y el
  despacho firmado `POST /vocero/dispatch` (spec 021). Lo que falta está del
  lado del CRM 1.5 de la vertical, que no tiene `BRAIN_DISPATCH_URL`. Con un
  número Cloud API nuevo funciona tal cual, sin Tech Provider; con Zernio hay
  que portar el despacho. Corrige lo anotado horas antes («Nea solo habla con
  Meta»), que era verdad a medias.
- **El VPS de 4 GB no aguanta una tercera aplicación compilando.** Hoy a las
  17 h: 2,8 GB de pico y 97 % de CPU durante el despliegue de Blulory, con
  1,8 a 2,3 GB en régimen. Realty son 4 contenedores más. Antes de
  desplegar: VPS a 8 GB o compilar afuera. Decisión del dueño, con costo.

Los dos slugs (`za-propiedades`, `agente-za-propiedades`) se reservan junto
con `blulory` (rama 158, sin fusionar).

### El VPS pasó a 8 GB (2026-12-14)

Con el OK del dueño y pago mensual (KVM 2 de Hostinger: 8 GB, 2 núcleos,
100 GB; 112,89 MX$ hoy con saldo a favor, 381,99 MX$/mes desde el 14-ene;
el anual salía 2.724,75 MX$ y lo descartó). La mejora reinició el servidor:
**49 segundos sin servicio**, medidos desde fuera cada 15 s (a los 17 s
nada respondía, a los 33 s el proxy daba 525/503, a los 49 s las dos casas
otra vez en 200). Coolify ya ve 8,3 GB de memoria total. El disco creció solo: `df` da 96 GB con 79 libres, `free` 7 GB, `nproc` 2
(verificado por la terminal del servidor en Coolify). Coolify todavía
mostraba 50 GB porque su métrica se refresca más lento. Con esto cae la traba de memoria para
ChronosLead Realty; sigue en pie la del agente Nea sin Zernio.

### Dos cosas del 15-dic en Blulory

- **Spec 167, lista de precios semanal desde Ajustes.** El dueño decidió: solo
  Blulory (bandera `LISTA_PRECIOS`), solo administradores, y al subir el Excel
  se indican la cotización del dólar del día y los gastos administrativos
  (40 US$). Spec escrita en la rama `167-lista-de-precios-semanal`; hasta que
  exista, el circuito es manual: segunda carga hecha hoy con el Excel del 14
  (N8 pasó a 72 V y mayorista 680; agotados Las Vegas, Greece, ME04, G60 Max,
  G80, V8 Pro, V8 fat). Se reactivó la IA en 6 conversaciones apagadas a mano.
- **Ajustes → Consulta muestra ejemplos del colegio** («cuando un padre
  pregunta cuánto saldo le queda a su hijo», «el saldo del alumno»). Son los
  `placeholder` de la pantalla de la 151, escritos con el caso de The Student
  Store. Al dueño le pareció un dato ajeno. Hay que hacerlos neutros («el
  estado de un pedido», «el número de documento»). Va con el despliegue de la
  167.

### La lista de precios semanal ya se carga desde Ajustes (2026-12-15, spec 167)

**Qué quedó.** Pestaña Ajustes → Lista de precios, solo con `LISTA_PRECIOS=on` y
solo para propietario o administrador. El lunes alguien sube el Excel, pone la
cotización interna (la que fija la administración, no la del mercado) y los
gastos administrativos (40 US$ precargados), **ve qué cambia** —modelos
nuevos, los que ya no figuran, los precios en dólares que se movieron, y el
texto completo que va a leer el agente— y recién ahí aplica. Aplicar hace tres
cosas en una transacción: guarda la carga en el historial (el Excel original en
`/data/media/{org}/{id}` y los bloques exactos), reemplaza las dos entradas de
conocimiento anteriores por las nuevas, y deja apuntada la carga vigente en
`organization.metadata.listaPrecios`. Hay un segundo formulario para **cambiar
cotización o gastos sin Excel** (el dólar a mitad de semana): mismos modelos,
texto regenerado, y también queda en el historial como «Recálculo». El
historial no se borra nunca; cada carga se descarga y muestra su texto. En la
pantalla Agente las dos entradas llevan la marca «Generado por la lista de
precios», para que nadie las edite a mano.

**Cómo se probó.** En local (`alfa.lvh.me`, base de desarrollo): carga del
Excel del 1-dic (58 modelos, primera lista), carga del 15-dic (49 modelos; la
vista previa mostró las 9 bajas y el único cambio real, N8 mayorista 620→680),
recálculo a 6.500 (la U2 pasó de Gs 4.700.000 a 4.900.000, como da la regla),
descarga del Excel (200, el archivo íntegro), y la base con exactamente dos
entradas de la lista después de tres aplicaciones. 22 tests unitarios con los
dos Excel reales como fixtures (lector, formato, familias, regla, diferencias,
bloques, puerta). La regla Gs: `ceil((usd + gastos) × cotización / 100.000) ×
100.000`.

**Decisiones de forma que conviene saber.** El lector `.xlsx` es propio (ZIP +
`inflateRawSync` + sharedStrings con texto enriquecido + primera hoja por
`workbook.xml.rels`): no entró ninguna dependencia. Los accesorios chicos
(candado, cámaras) quedan fuera porque el redondeo a los 100.000 convierte un
candado de 20 US$ en «Gs 400.000». Los modelos que salieron del Excel se
listan en el bloque como agotados (que no los ofrezca, pero que sepa qué
contestar). Si un bloque pasara los 8.000 caracteres de una entrada, se parte
por sección, nunca se trunca.

**Qué sigue.** T11: gate completo y `test:e2e:aislamiento` con la bandera
apagada. T12: desplegar en Blulory con `LISTA_PRECIOS=on` **solo con el OK del
dueño**, y hacer la primera carga real con el Excel del 15-dic desde la
pantalla (hoy las entradas de Blu son las cargadas a mano: la primera carga
desde Ajustes no las conoce, así que hay que borrar las dos manuales en Agente
el mismo día, o quedan precios duplicados). En el mismo despliegue van el
arreglo de los ejemplos de Consulta y **`conversation.started` sumado a
`ZERNIO_EVENTS`** (el pendiente de código del 3-dic: cada «Conectar por
Zernio» lo quitaba del webhook, y sin él Resultados no sabe de qué anuncio
vino cada chat). Con eso, reconectar deja de romper la atribución.

### La lista de precios ya se carga desde Ajustes en Blulory (2026-12-15, noche)

Con el OK del dueño («Ok, aprobado, desplegá en Blulory»): merge de la 167 a
main (`f3a1ace`), `LISTA_PRECIOS=on` en el runtime de `blulory-crm` en
Coolify, deploy en 4 min 36 s, `/api/health` con el commit nuevo. **Primera
carga real desde la pantalla**: el Excel del 15-dic (el mismo archivo byte a
byte que el fixture del repo), cotización 6.300, gastos 40, rige desde el
lunes 14. La vista previa dijo 49 modelos y «primera lista»; al aplicar
quedaron las dos entradas generadas (motos; bicis y scooters) y se borraron
las dos manuales del mismo día (`kb_ib0a…`, `kb_qzlq…`), así que Blu sigue
con 17 entradas y una sola lista. Después, para que Blu volviera a saber qué
se agotó (la primera carga no tiene con qué comparar y el bloque salía sin la
lista de agotados que el manual sí tenía), se cargó la planilla del 30-nov y
de nuevo la del 14-dic: el historial quedó con tres cargas y el bloque de
motos con sus nueve «no figuran esta semana» (Las Vegas, ME04, X9 con
protectores, Greece; G60 Max, G80, V8 y las dos V8 Pro en bicis). La vigente
es la del 14-dic, 49 modelos, cotización 6.300.

**Lo que cambia para el equipo los lunes:** ya no hay script de Python ni
borrar y pegar bloques en Agente. Un administrador entra a Ajustes → Lista de
precios, sube el Excel, pone la cotización que fija la administración, mira
qué cambió y aplica. Si el dólar se mueve en la semana, el segundo formulario
recalcula sin Excel. Todo queda en el historial.

**Trampa vista al cargar:** el campo de fecha es nativo del navegador; si se
tipea con el foco en el lugar equivocado queda «06/03/0001» y el botón no se
habilita hasta corregirla. Humano no le pasa (elige con el calendario), pero
conviene que el campo rechace años absurdos.

### La agenda de Cerritos cambió de manos y de horario (2026-12-15/17)

Mariel Díaz y Rodrigo Godoy se fueron de vacaciones **hasta nuevo aviso**, y el
**Dr. Cristian Jara con la Lic. Lea** toman todas las entrevistas. Con eso se
cae el motivo por el que esta agenda existía: el grado ya no decide quién
atiende.

**Un solo recurso, no dos.** Van juntos a la misma entrevista, así que son una
sola agenda; cargados por separado el sistema ofrecería el doble de cupos y dos
entrevistas distintas a la misma hora. El criterio quedó «todas las entrevistas
de admisión, sin importar el grado, el curso ni el nivel».

**Horario nuevo**: martes, miércoles y jueves de **08:00 a 11:50** (antes
13:30–16:40). Duración y descanso no cambiaron —30 y 10—, así que salen seis
turnos por día: 08:00, 08:40, 09:20, 10:00, 10:40 y 11:20.

**Lo que no es obvio y costó encontrarlo:**

- La baja de un recurso **no se puede deshacer desde el panel**: `DELETE` lo
  desactiva, la lista solo muestra los activos, y para traerlos de vuelta hay
  que cargarlos de nuevo. Por eso, antes de tocar nada, se guardó la
  configuración entera —horarios, criterios, colores y avisos— en
  `~/Documents/ChronosLead/clientes/colegio-cerritos/agenda-anterior-2026-12-15.json`,
  fuera del repo porque lleva teléfonos. Ahí está también el número de Lea, que
  vivía en los avisos de Mariel y se perdía con ella.
- **Cambiar la agenda no alcanza.** El agente nombraba a los directores y
  ruteaba por grado en sus instrucciones y en dos entradas del conocimiento. Sin
  tocar eso, el sistema dejaba de rutear pero el agente seguía diciéndolo, que
  es lo que ve la familia.
- Los **bloqueos quedaron inservibles**: los catorce estaban dibujados de 13:30
  a 16:40, el horario viejo. Con las entrevistas de mañana no tapaban nada y
  enero quedaba abierto de par en par. Se rehicieron los del 24 y 31 de
  diciembre sobre la mañana; **enero sigue abierto** a la espera del dueño.
- El **receso del 11-dic al 31-may** que decía el conocimiento quedó sin efecto:
  Cristian y Lea cubren. Mientras estuvo escrito, el conocimiento decía que no
  había entrevistas y la agenda ofrecía 160 turnos.

**El error del día, y la regla que deja.** Las cinco entrevistas de la tarde del
15-dic se avisaron por WhatsApp y después se cancelaron usando la lista leída
**antes** de avisar. En esos minutos el agente ya había reprogramado a dos de
ellas para la mañana siguiente, y la cancelación les pegó a las citas nuevas. Se
detectó al verificar y se repusieron en el horario que las familias habían
elegido; nadie recibió aviso, porque las notificaciones de cita solo salen
cuando agenda el agente, no cuando se toca desde el panel.

> **La regla: cancelar PRIMERO, avisar después.** Entre el aviso y la
> cancelación hay una ventana en la que el agente reagenda solo, y esa ventana
> se cierra invirtiendo el orden. El 16-dic, con el bloqueo por la clausura de
> los novenos, se hizo así y salió limpio.

**Lo que hizo bien el agente**, que vale anotarlo: ofreció los horarios nuevos,
a una familia que ya tenía cita le preguntó si la movía en vez de duplicarla, y
cerró las dos reprogramaciones sin que interviniera nadie.

**Lea Cousirat, usuaria** (17-dic). No existía en la cuenta: figuraba como
destinataria de los avisos de la agenda, que no es lo mismo que tener acceso.
Se creó con permiso de **atender** —bandeja, agenda y contactos— y se le generó
el enlace de activación, que elige ella su contraseña. El correo quedó en
borrador, sin enviar.

### El 31% bajó a 1% (2026-12-17, cierre de la spec 163)

La prueba que quedaba pendiente desde el 2-dic. El panel de plataforma muestra
hoy, en Colegio Cerritos, **«1% · sobre todo prosa»** donde antes había 31%.
Pedir el formato por la API en vez de con palabras era el arreglo correcto.

Se vio de rebote, generando el enlace de Lea: estaba en la misma pantalla desde
hacía días y nadie la había mirado. Las verificaciones que dependen de que
alguien se acuerde de mirar, no ocurren.

### ZA Climatización se cayó sin que nadie lo notara (2026-12-16)

Zernio avisa **«needs reconnection — business app unopened for 14 days»** en el
+595 972 213 571. En coexistencia el número vive en el teléfono del cliente, y
si la app WhatsApp Business no se abre cada tanto, Meta corta el vínculo: el
agente deja de atender y los mensajes que entran no los contesta nadie.

Dos cosas que deja: que la cuenta se cae **por no usarse**, no por un error
nuestro, y que **nos enteramos de casualidad** — se encontró buscando otra cosa,
la lista de números de los agentes. No hay nada que vigile eso hoy.

**El mapa de números**, que se confunde solo porque son casi iguales:

| Número | Cliente |
|---|---|
| 976 350 660 | Colegio Cerritos |
| 974 944 755 | EDI Cerritos |
| 973 213 572 | Castell Muebles |
| 973 213 569 | Jerovia Ediciones |
| 972 213 571 | ZA Climatización (el caído) |
| 972 213 570 | Store Fit |
| 972 268 352 | The Student Store |
| 991 810 830 | Blulory |
| 972 213 569 | ZA Group — **sin conectar**, trabado en LeadConnector |

Ojo con dos: **972** 213 569 es ZA Group y **973** 213 569 es Jerovia. Y el
**972 213 572** que aparece en los briefs no es el agente de nadie: es el
teléfono de derivación a Gabriela González, a un dígito del agente de Castell.

### Jerovia cambia de primer flanco, y la regla de rangos (2026-12-17)

Las citas y las derivaciones de Jerovia Ediciones iban al **Director
Editorial**, Cristian Jara —que es también director general de Colegio
Cerritos, y eso no es un cruce de cuentas: son dos cargos de la misma
persona—. Pasan a **Nery Giménez, asesor educativo**, que queda de primer
flanco para todo: derivaciones, pedidos de visita, condiciones comerciales,
medios y plazos de pago. Si un caso necesita al Director Editorial, lo
resuelve Nery con él internamente; el agente ya no deriva a Cristian.

**Cambiar el destinatario no alcanzaba.** Siete textos de cara al cliente
decían que la asesoría es «con nuestro Director Editorial»: el guion del
embudo, el de «quiero conocer más», el de las visitas y cuatro más. Ahora
dicen «nuestro asesor educativo». Quedaron a propósito dos menciones: la regla
de que al cliente se le dice el cargo y no el nombre, y la ficha del equipo,
donde Cristian **sigue siendo** Director Editorial.

**Los dos avisos al equipo no van por el mismo camino, y nadie lo había
decidido:**

| Aviso | A quién llega |
|---|---|
| **Cita** | al número de la cuenta **+** los cargados en esa agenda |
| **Derivación** | **solo** al número de la cuenta |

Por eso en Cerritos a Samantha le llega todo: ella **es** el número de la
cuenta. Cristian y Lea reciben solo los avisos de cita, por la agenda por
persona. En Jerovia hubo que encender esa agenda —con un solo recurso, así
que la capacidad no cambia— para que Cristian siguiera enterándose de las
citas. De las derivaciones no se entera: el producto admite un solo número.
Eso es la **spec 168**, escrita hoy y sin construir.

**La regla de rangos, que costó una corrección.** Crear a Nery como
administrador desde el panel del cliente falla: *«No podés nombrar a alguien
de tu mismo rango o superior»*. Es deliberado —un administrador que pudiera
nombrar administradores esquivaría la regla fabricándose un par—. Lo que yo
presenté mal fue la salida: dije que el camino limpio era pedírselo al
propietario, cuando **el panel de plataforma es el mecanismo normal** y es
exactamente así como están creados los cinco administradores de la agencia en
los nueve clientes. El dueño lo marcó: «ya lo hicimos varias veces en todas
las cuentas».

> **Y su idea resolvió el otro problema.** «Sumar soporte» crea al usuario con
> el correo como nombre —por eso los cinco de la agencia figuran como
> correos—. Dando de baja la membresía primero, **la persona no se borra**:
> al volver a sumarlo reusa el usuario que ya existe y conserva el nombre.
> Receta: crear con el nombre bien desde el panel del cliente, dar de baja,
> sumar desde plataforma. Queda «Nery Giménez · admin», no un correo.

**Qué pasó con lo agendado.** Nada: Jerovia no tenía ninguna asesoría futura,
así que el switch no dejó a nadie colgado. Cerritos fue distinto porque ahí
había cinco en el día.

**Lo que el agente ya hace solo, y se vio en vivo:** mandó el **Catálogo 2027**
(PDF de 10,6 MB) a una consulta sin que interviniera nadie. La spec 166 está
viva desde el 11-dic.

### El agente no se queda mudo, pero la conversación sí (2026-12-17)

El dueño propuso que la IA se reactive sola a las tres horas de una derivación,
«para que nunca se quede mudo ningún chat». La premisa no era exacta y vale
dejarlo escrito, porque la regla es suya y de hace un mes (spec 112):

**El agente solo se calla cuando una persona contestó de verdad**
(`manual_reply`). En los otros cuatro motivos —el cliente pidió un humano, el
agente escaló, falló el proveedor, se cerró la ventana— la conversación queda
marcada y el agente sigue disponible. Medido en Jerovia: cinco conversaciones
marcadas, **las cinco con la IA encendida**.

Por eso reactivar a las tres horas ataca el caso equivocado: el único donde
calla es aquel donde hay una voz humana, y despertarlo ahí mete al agente en
medio de una negociación —Nery acordando una condición y el agente
contestando con el precio de lista—.

**El problema real es otro: la conversación queda tomada y nadie vuelve.**
Marta Sánchez, de la Escuela Familia de Nazaret, pidió la visita y avisó que
el 15-dic era el último día antes de cerrar hasta febrero. La conversación
quedó tomada el 14 y sin movimiento. Se salvó **fuera del sistema**: Nery la
contactó y llegó a tiempo. Si hubiera dependido del panel, se perdía la fecha.

Lo que haría, y que el dueño decidió NO construir por ahora: recordatorio al
equipo —no al cliente— cuando una conversación tomada recibe un mensaje nuevo
y nadie contesta en una hora; y reactivación solo con condiciones y apagada
por defecto. Queda anotado por si el caso vuelve.

### El pautaje de Blulory: lo que había en la cuenta y lo que se propone (2026-12-17)

El dueño pidió preparar el pautaje de Blulory. Antes de proponer nada se
miró la cuenta publicitaria «Blulory Paraguay» (id `1401961638749716`,
portafolio `blulorypy`) por el conector de Meta, y había dos cosas que
nadie tenía anotadas:

- **Ya hubo una campaña, y rindió.** «Blulory | Mensajes | Paraguay», del
  11-oct al 3-nov, la armó y la pausó **Fabrizio Mongelos** (no es de la
  agencia; Blulory todavía no era cliente). Gs 5.540.000, 109.928 personas,
  **2.349 conversaciones a Gs 2.358** cada una, destino Instagram y
  Messenger, país entero. Tres conjuntos: motos (Gs 2.062 por conversación),
  bicis (2.309), scooters Xiaomi (3.876). 22 anuncios: los videos de
  @blulorypy con un vendedor mostrando la moto tuvieron 6-8 % de clics y las
  conversaciones más baratas (Edinburgh Gs 1.533); las fotos de catálogo
  funcionaron solo en bicis (G80 Gs 1.770). Reels y Marketplace fueron lo
  más barato, las historias lo más caro. Hombres de 25 a 54 se llevaron el
  77 % del gasto pero las mujeres de 25 a 44 convirtieron al mismo costo. El
  costo subió de Gs 1.700 la primera semana a 3.250 la tercera con
  frecuencia 2,6-3,1: las mismas piezas cansan a las dos semanas. **Nadie
  sabe cuánto se vendió**: cayó todo en DMs atendidos desde el teléfono.
- **Sara ya empezó.** El 11-dic creó por el conector la campaña «Blulory |
  Movilidad eléctrica | Mensajes WhatsApp | Dic 2026» (id
  `120250743402220495`), activa, Gs 63.000/día, **vacía** (sin conjuntos,
  sin anuncios, sin gasto, sin errores), y subió 12 imágenes (tres flyers
  «Chicos», «Chicas», «Universitarios» con escenas generadas por IA, y las
  nueve páginas del catálogo de bicis) y los 3 videos del Drive del cliente
  (REEL 01 Edinburgh horizontal, REEL 02 M5, REEL 03 V8 Pro). Problemas
  vistos: el flyer «Chicos» muestra una fat bike (V8 o M2 20", agotadas), el
  «Universitarios» una Seattle roja de Gs 14,8 M como «primera moto» (hay 1
  unidad), el REEL 03 es de la **V8 Pro, agotada** desde la lista del 15-dic,
  y los lineamientos internos de Blulory piden evitar lo que «se vea muy IA».

**Verificado hoy, sin tocar nada:** la cuenta está activa, en guaraníes y
con tarjeta (`has_payment_method: true`); el webhook `chronoslead-blulory`
de Zernio lleva `conversation.started`, está activo, 0 fallos, última
entrega 18:13 (la atribución del anuncio al chat va a funcionar); la página
«Blulory Paraguay» (`1401329386391617`) es la única de la cuenta.

**La propuesta** quedó en un documento para el dueño, Lucas y Sara:
<https://claude.ai/artifact/Mdw1B7nGKqKaMjqPg99pzp> (copia en
`~/Documents/ChronosLead/clientes/blulory/pautaje-dic-2026.md`). En una
línea: una campaña de mensajes **solo a WhatsApp** (+595 991 810830, donde
atiende Blu y donde el CRM atribuye), dos conjuntos (motos; bicis y
scooters), Asunción y Central, 22-55, ubicaciones automáticas con video
primero, Gs 200.000/día recomendado (lo que ya gastaban en octubre) o
130.000 mínimo, mensaje prellenado con el modelo en cada anuncio para que
Blu conteste con el precio de la lista. Productos héroe por stock de la
lista del 15-dic: X2 Pro (147 u., Gs 3,2 M), Q3 (234 u., 3,7 M), U2 (148 u.,
4,7 M), G60 bici (149 u., 4,6 M), CS01 para chicos (149 u., 2,4 M); las
premium (Edinburgh, Seattle, M5) con 3-10 unidades solo para llamar la
atención. Precios con la fórmula de Blu (US$ + 40 × 6.300, arriba a los
100.000) y la regla: **el precio va en el texto, nunca grabado en la
imagen**, porque la lista cambia los lunes.

**Lo que no pude comprobar desde acá:** que el +595 991 810830 esté
vinculado a la página de Facebook (sin eso Meta no deja crear el conjunto
con destino WhatsApp) y si Ajustes → Anuncios de Blulory tiene el conjunto
de datos de Meta conectado. Las dos están en la lista de control del
documento.

**Decisiones que faltan (dueño y Lucas):** presupuesto, geografía (solo
Asunción o país entero), fecha de encendido (recomendado lunes 22-dic),
qué hacer con los flyers generados, si se pautan las premium, y quién
publica (recomendado Sara, que ya empezó). Nada se publicó ni se cambió
en Meta.

### La agenda de Cerritos, completa: tarde, enero y el techo de febrero (2026-12-18)

El 15-dic la agenda quedó solo con la mañana, y faltaba la otra mitad. Ahora
los martes, miércoles y jueves tienen **dos franjas**: 08:00–11:50 y
13:30–16:00. Diez turnos por día en vez de seis —08:00, 08:40, 09:20, 10:00,
10:40, 11:20 por la mañana; 13:30, 14:10, 14:50, 15:30 por la tarde—.

**El ciclo cierra el jueves 28 de enero.** Samantha lo confirmó. Enero se abrió
entero (doce días, diez turnos cada uno) y **febrero y marzo quedaron
bloqueados**: 26 días, un bloqueo por día de 08:00 a 16:00 que tapa las dos
franjas de una vez. En febrero solo habrá entrevistas si sobran lugares, y
entonces se destapan los días que quieran abrir.

> **La trampa que ya mordió DOS veces: un bloqueo queda dibujado sobre el
> horario que existía cuando se creó.** Los catorce de diciembre y enero
> estaban puestos de 13:30 a 16:40 —el horario viejo—. Al pasar la agenda a la
> mañana dejaron de tapar nada y enero quedó abierto sin que nadie lo
> decidiera; al reponer la tarde volvieron a tapar, ahora de más. Cada vez que
> se mueva una franja hay que revisar los bloqueos vigentes.

**Los feriados que no hacía falta bloquear.** El 25 de diciembre y el 1 de
enero caen **viernes**, y la agenda nunca atendió viernes: ofrecen cero turnos
solos. El dueño pidió además abrir el viernes 29 y después se retractó al ver
que el horario es semanal —abrir «el viernes 29» abre todos los viernes—. Se
comprobó contra la disponibilidad real, no contra el calendario de pared.

**Y lo de siempre: el conocimiento no se actualiza solo.** Decía «de 08:00 a
11:50… ni por la tarde» y «6 turnos por día». Sin tocarlo, la agenda ofrecía la
tarde y el agente seguía diciendo que no hay.

### Agendar una cita a mano (2026-12-18, spec 169)

Samantha preguntó cómo carga una cita que llegó por teléfono. **No se podía.**
La pantalla de Citas solo dejaba bloquear horarios, y tocar un hueco vacío
abría ese mismo diálogo: quien buscaba agendar encontraba un bloqueo, que tapa
el tiempo pero no tiene contacto, no avisa a nadie, no manda recordatorio y no
cuenta en Resultados.

No faltaba la capacidad, **faltaba la pantalla**: `POST /api/bookings` ya
aceptaba una cita con contacto. La prueba de que el agujero era de interfaz y
no de motor: las dos citas manuales que había en Cerritos —Ana Ibarra y
Fernando Benítez— entraron por una importación de Google Calendar, no por el
panel.

Lo que se agregó: el diálogo **Agendar cita**, su botón en la barra, y el hueco
vacío que ahora ofrece agendar. El contacto se busca por nombre o teléfono y
**se crea desde el mismo diálogo**, porque quien llama por teléfono justamente
nunca escribió. La duración no se pregunta: sale de la configuración.

**Dos cosas que solo aparecieron al probarlo en vivo:**

- El ejemplo del teléfono decía `+595 981 123456` y el alta exige solo
  dígitos: el alta fallaba con un mensaje del validador. Se limpia el número
  antes de mandarlo, con su prueba.
- Tras desplegar, la primera carga de una pestaña vieja da **«Application
  error: a client-side exception»**. Es el código anterior pidiendo piezas que
  ya no existen; se arregla recargando. Pasa en cada despliegue y conviene
  avisarlo al cliente cuando se entrega algo el mismo día.

**El dueño mejoró el diseño.** El diálogo traía un «Bloquear en vez de
agendar»; preguntó si hacía falta. No hacía: un botón que lleva a OTRA acción,
al lado del que confirma, es donde la gente se equivoca de clic, y equivocarse
ahí significa bloquear un horario creyendo que agendó. Se quitó.

Desplegado y probado en el panel real el mismo día: `bc37a83`.

### La landing de admisiones va a agendar sola (2026-12-18)

Antes, en Go High Level, la landing tenía un pop-up: advertencia de que el
alumno debe estar presente, calendario visual, formulario y confirmación. La
landing ya se replicó en nuestro servidor; **ese pop-up es lo que falta**.

Lo importante es lo que NO hay que construir. En GHL hicieron un flujo entero
para que el formulario y el agente no agendaran encima. Acá no existe como
problema: si la página pública escribe en la misma agenda que usa el agente,
superponerse es imposible. La sincronización desaparece como tema.

Primero creí que había dos calendarios vivos y advertí por el riesgo de doble
reserva; era falso —el de GHL ya no se usa—. Queda anotado porque la
advertencia estaba bien razonada y mal informada: preguntar qué sigue en uso
antes de alarmar.

**Lo que sí hay que mirar:** la app **no manda `X-Frame-Options` ni
`frame-ancestors`**, así que hoy cualquiera puede incrustar el panel en su
sitio. Para esta función es una suerte —el pop-up se incrusta sin pelear—, pero
es un agujero de *clickjacking* sobre un panel con sesión abierta. Cuando se
cierre, esta página de agendar tiene que quedar como excepción.

### La ubicación por WhatsApp ya entra por Zernio (2026-12-18, spec 168)

Un administrador de Blulory avisó: cuando un cliente manda su ubicación por
WhatsApp, en el CRM no aparece y hay que abrir el WhatsApp Business del
teléfono para verla. Causa: Zernio no la entrega como adjunto sino en
`message.metadata.location` (nombre, dirección, latitud, longitud) y con el
texto «📍 Nombre»; el normalizador nunca miraba `metadata`, así que entraba
como texto con un pin, como «no soportado» (158) o no entraba. Se leyó la
forma real en el inbox de Zernio (conversación de Blulory del 17-dic, «📍
Chusco's Hotel y Spa de Mascotas») y el normalizador ahora la reconoce en el
entrante y en el eco, y la guarda como `media_asset` de tipo `location` ya
disponible: la bandeja la dibuja con la tarjeta de siempre (nombre, dirección,
«abrir mapa»). Sin coordenadas, entra con el nombre solo. Siete tests nuevos.
**Desplegado el 18-dic a la noche** en Blulory (`ddf8bbb`, con OK del dueño,
después del deploy de la 170 para no encolar dos builds) y en la plataforma.
**Pendiente:** la verificación en vivo con la primera ubicación real que
llegue a Blulory. El agente sigue viendo «una
ubicación» sin el nombre; si hace falta más, es otra spec.

También el 18-dic, Blulory: conocimiento de baterías (grafeno en motos de
Asunción, litio en bicis y scooters, ZL9 de litio solo en São Paulo a R$
7.500 / 7.200) cargado y corregido con las tres aclaraciones del admin.
### La landing ya agenda sola (2026-12-18, noche, spec 170)

Desplegado y andando: **colegio-cerritos.chronoslead.com/agendar**, commit
`39f2b89`. Los cuatro pasos del pop-up que tenían en Go High Level —
advertencia con la casilla, calendario, formulario, confirmación— sin login y
en el subdominio del cliente.

La prueba de que lee la agenda de verdad y no una copia: en diciembre solo
quedan disponibles el 22, 23, 29 y 30, el martes 22 ofrece cinco horarios
—los que sobran de las cinco entrevistas ya agendadas esa mañana— y la flecha
hacia atrás está deshabilitada porque no hay nada antes.

**La casilla se comprueba dos veces, y la segunda es la que vale.** Se probó
quitando el `inert` y habilitando el botón desde las herramientas del
navegador, que es lo que haría cualquiera con dos minutos: el servidor la
rechazó. El costo de que entrara sin esa confirmación no es un dato mal
cargado, son dos personas esperando y un turno quemado.

**Tres cosas que solo aparecieron al mirarlo:**

- **La tira de días estaba mal pensada y lo vio el dueño.** La primera versión
  empujaba los días de costado; con tres días por semana durante seis semanas
  son veinticuatro, y arrastrando no se ve la forma del mes. La familia no
  pregunta «¿qué horarios hay?» sino **«¿cuándo puedo ir?»**, y eso se contesta
  con el mes entero a la vista. Ahora es el formato de Calendly, que además es
  el que esa familia ya conocía.
- **Un clic antes de que la página termine de cargar se perdía.** La casilla
  quedaba marcada y el calendario apagado, sin explicación. En el celular con
  mala señal es lo que pasa casi siempre: la persona toca lo primero que ve. Se
  arregló leyendo al montar el estado REAL de la casilla. Es pariente del
  pendiente viejo de los campos controlados en el login, pero ahí casi no se
  nota y acá iba a doler.
- **Mostraba «ChronosLead»** en vez del nombre del colegio, porque
  `getBranding` devuelve la marca blanca mientras el cliente no cargue la suya.
  Una familia que entra por la landing del colegio no tiene por qué leer el
  nombre de nuestro producto.

**Un origen nuevo: `landing`**, distinto de `manual`. No la cargó nadie del
equipo, la cargó la familia, y distinguirlas es lo que después deja medir por
dónde entra cada entrevista. El motor pisaba el valor y guardaba `manual`; se
arregló, y en Citas una cita así dice «Agendó la familia».

**Lo que NO hubo que construir, que es la mitad del valor.** En GHL armaron un
flujo para que el formulario y el agente no agendaran encima, porque eran dos
calendarios. Acá la página escribe en la misma agenda que usa el agente:
superponerse es imposible y no hay sincronización que mantener.

> **La trampa del entorno, otra vez.** Correr `pnpm build` y después levantar
> el servidor de desarrollo sobre la misma carpeta `.next` deja la hoja de
> estilos en 404: la página sale sin estilos y parece un error de código. Está
> avisado en CLAUDE.md desde hace meses y se hizo igual. Se arregla borrando
> `.next` antes de levantar el servidor. Lo descubrió el dueño mirando en
> Safari, no yo.

**Falta** enganchar el botón «Agendar entrevista» de la landing —que vive en
el Cloudflare de la agencia— a esa dirección. La página funciona igual
mandando el enlace.

### La agenda de Nathalia ya estaba, y la ventana la ahogaba (2026-12-19)

Al resumir qué tiene cada cliente dije que ZA Climatización no tenía agenda
cargada. **Estaba cargada**, y el dueño lo sabía. Peor: cuando él preguntó si
no estaba en el brief, tampoco la había mirado ahí — y estaba, con las
ventanas, la duración, el aviso mínimo y hasta el teléfono de Nathalia. Dos
veces el mismo error en una conversación: pedir lo que ya está escrito.

Lo que sí apareció al mirarla: **la ventana de reserva estaba en 7 días**
contra los dos meses del brief. Con eso la agenda ofrecía **seis turnos** y se
quedaba sin nada después del jueves 24; quien preguntara por enero se
encontraba con que no hay fechas. Subida a 60 días pasó a **48 turnos**, hasta
mediados de febrero. Puede haber costado asesorías esta semana y nadie lo
habría notado: una agenda vacía no avisa, simplemente no ofrece.

El aviso mínimo (24 h) y la duración (45 min) se dejaron como estaban: el
brief decía dos días y una hora, pero quien la cargó puso lo real, y el propio
brief aclara que la reunión dura 40 a 45. Bloqueados además el 24, 25 y 31 de
diciembre y el 1 de enero.

> **Lo que se repite y conviene mirar en cada cliente: `maxDaysAhead`.** Es el
> parámetro que nadie mira y el que decide si una agenda existe o no para
> quien pregunta con tiempo. Cerritos lo tiene en 60; ZA Climatización estaba
> en 7.

### Qué tiene cada cliente, escrito (2026-12-19)

El dueño pidió dos veces el resumen de lo personalizado por cliente, así que
dejó de ser una respuesta de chat: vive en
[funciones-por-cliente.md](funciones-por-cliente.md). Distingue lo
personalizado de lo que trae el producto, que es la diferencia que justifica
el precio de cada cuenta.

De armarlo salió un hallazgo: **Store Fit tiene su propia página de pedidos**,
`pedidos.storefitpy.com`, con el menú de la semana, las cantidades y el
historial — y **no se habla con el agente**. Misma forma que el calendario de
Go High Level en Cerritos: dos sistemas del mismo negocio, cada uno con la
mitad de la verdad. El brief ya lo decía en noviembre: «la página sería una
fuente de verdad excelente para el agente».

### Las cuatro agendas, parejas — y Alejandra, que es una sola (2026-12-21)

Verificado con sesión abierta: **ZA Group SÍ tiene agenda cargada**, como
decía el dueño. Al mirarla aparecieron tres cosas, y la tercera es la que
importa.

**Uno: `maxDaysAhead` en 7 otra vez.** Castell Muebles y ZA Group estaban en
siete días, igual que ZA Climatización. Ofrecían **siete turnos** y se
acababan el viernes 25. Subidas a 60 pasaron a **63 cada una**. Con esto los
cuatro clientes que agendan —Cerritos, ZA Climatización, Castell y ZA Group—
quedaron parejos.

**Dos: Castell estaba ofreciendo Nochebuena y Navidad.** A las 10:00 y a las
16:30, y con WhatsApp andando, así que alguien podía agendar para el 25.
Bloqueados el 24, 25 y 31 de diciembre y el 1 de enero en las dos cuentas.

**Tres, y esto no se arregla con un ajuste: Castell Muebles y ZA Group tienen
la MISMA agenda, y Alejandra es una sola persona.** Martes a viernes, 10:00 y
16:30, 40 minutos, aviso al mismo número —Gabriela González—. Son dos cuentas
que no se ven entre sí: el mismo martes a las 16:30 está ofrecido en las dos.
Si una familia lo toma en Castell y otra en ZA Group, Alejandra tiene dos
reuniones a la misma hora y se entera cuando llegan.

Hoy no muerde **porque ZA Group no tiene WhatsApp** y nadie agenda por ahí. El
día que se destrabe el número, choca el primer martes.

> El brief de ZA Climatización ya lo decía en noviembre, con todas las letras:
> «el problema de agenda compartida es solo entre Castell y Constructora». Lo
> vimos, lo escribimos, y sigue abierto — igual que pasó con el conocimiento
> que viajaba entero en cada turno.

**No se tocó a propósito**: la salida es de negocio, no técnica. O Alejandra
tiene una sola agenda para las dos cuentas, o ZA Group lo atiende otra
persona. Decide el dueño con ella, y hay tiempo hasta que llegue el número.

### «Te pone Yoli y tenés que leer todo el chat» (2026-12-22, spec 171)

Audio de Samantha: «te viene para la entrevista y vos no sabés todavía ni qué
grado es, ni su nombre completo, ni el nombre del niño, porque te pone *Yoli*.
Y tenés que entrar a la plataforma, ir a leer todo el chat».

Medido sobre tres entrevistas reales antes de proponer nada:

| Cita | Nombre que llegaba | Datos del alumno |
|---|---|---|
| 30-dic, **por la landing** | Mila Aldana | Eligio Isaac Martinez Aldana · 7.º Grado · plan a definir |
| 23-dic, **por el agente** | Cintia Gonzalez CP | vacío |
| 23-dic, **por el agente** | Liliana Armoa Cuenca | vacío |

**La corrección que cambió el tamaño del trabajo:** el agente YA exigía los
datos y YA avisaba que el alumno debe venir — está textual en sus
instrucciones desde hace semanas. No había que enseñarle a preguntar, sino a
**guardar**: su única acción para anotar era una nota libre, y la ficha del
contacto la escribían el cerebro externo y el formulario de la landing, nunca
él.

**La decisión de modelo la corrigió el dueño.** Yo guardaba en la ficha del
contacto; él preguntó qué pasa con un encargado de dos hijos. «Para el colegio
la ficha suele ser una ficha por alumno, aunque estén vinculados al mismo
padre; es como comprar dos lugares». Tenía razón: la ficha es una y las
entrevistas son dos, así que la segunda le pisaba los datos a la primera. Los
datos del alumno pasaron a la **cita**; los del encargado siguen en el
contacto, que es la misma persona siempre.

**Y lo de la plantilla estaba mal explicado por mí.** Le dije que el aviso
tenía que ser un renglón porque Meta no acepta saltos de línea. Lo que Meta
rechaza son los saltos **dentro de un valor**; el cuerpo de la plantilla lo
escribimos nosotros y puede tener títulos, negritas y emojis. Por eso el aviso
quedó con las tres secciones que pidió —encargado, alumno, entrevista—,
parecido al correo que tenían en Go High Level. Creada y **aprobada por Meta
el mismo día**.

> **Los campos no se cablean.** Salen de `agent_profile.ficha_esperada` y una
> sola puerta los sirve a las tres vías de agendar, porque el dueño lo pidió
> así: «todo debe coincidir». Cerritos espera alumno, curso y plan; Jerovia y
> ZA Climatización no ven ni una palabra de esto en su prompt.

### El agujero que apareció al verificar: dos de tres vías no avisaban

Mientras construía lo anterior, el dueño preguntó si la cita agendada desde el
formulario también avisa. **No avisaba.** Ni esa ni la cargada a mano. Y
tampoco mandaban el recordatorio, porque exigía que la cita viniera de una
conversación de WhatsApp.

Lo grave no es el agujero, es que **yo había afirmado lo contrario dos veces**:
al entregar «Agendar cita» el 18-dic —«la cita queda igual que las que agenda
el asistente: les avisa a Cristian y a Lea»— y en las instrucciones que el
dueño le pasó a Samantha. Si ella cargó alguna confiando en eso, nadie se
enteró. En la spec 170 lo puse como requisito y no lo comprobé.

**La causa:** el aviso vivía en el camino del agente, no en el motor de la
agenda. Di por hecho que estaba en el motor porque ahí es donde debería estar.
Cada vía nueva nacía muda. Ahora el aviso lo dispara `createSessionBooking`,
así que cualquier forma de agendar que se agregue mañana avisa sola.

> **Lo probé mal.** Verifiqué que la cita se creaba, no que el aviso salía.
> Mirar el efecto que se promete, no el que es fácil de ver.

Y la landing le prometía a la familia en pantalla «vas a recibir un
recordatorio una hora antes»: tampoco se cumplía. Ahora, si la cita no tiene
conversación, el sistema abre una para poder mandarlo.

**Una prueba vieja cazó un defecto nuevo.** Mi consulta de los datos esperados
no estaba aislada: si fallaba, se comía el `try` grande y **nadie** recibía el
aviso. Una función de lujo podía dejar al equipo sin lo básico. Lo encontró
`aviso-a-varios.test.ts`, escrita semanas antes para otra cosa.

Desplegado `ff41330`, con los tres campos cargados en Cerritos. **Falta la
prueba que importa**: la próxima entrevista que agende una familia de verdad.

### La base de producción no es la que lleva su nombre (2026-12-23)

Para corregirle el nombre a una usuaria había que encontrar la base del
multicliente, y se fue media hora en eso. **El nombre del recurso en Coolify
engaña:**

| Recurso en Coolify | Contenedor | Base | Qué es de verdad |
|---|---|---|---|
| `chronos-lead-db` | `dpg5nc1jciccvv1rfmydrzup` | `otra_dimension` | **No es.** 4 usuarios, resto de otra cosa |
| `postgresql-database-rwwdxz…` | `rwwdxz6vj8jdtznuasqzyt7a` | `postgres` | **Esta es** la de los nueve clientes |

El que suena al producto no lo es, y el bueno quedó con el nombre automático
que Coolify le pone a un recurso sin bautizar. Las otras bases del servidor,
para no volver a confundirlas: `vocero` (en `jv5a951…`) es el CRM de ZA
Propiedades —también es un fork de Vocero y hereda el nombre—, `nea` (en
`kjpynpg…`) es su agente, y `blulory` (en `spsijk9…`) es la instancia de
Blulory.

**Cómo saberlo sin adivinar, que era lo que había que hacer desde el
principio:** leer `DATABASE_URL` de la aplicación en Coolify (MCP:
`get_env_values` sobre la aplicación `nzpg34e2n8jnl74ccumjm4em`). El host de
esa URL es el contenedor y lo que va después de la barra es la base. Buscar
«el contenedor que parece Postgres» falla dos veces: el de la aplicación tiene
`pg` en el nombre y el de la base no tiene `postgres` en su imagen.

De paso se comprobó que esa base **sí tiene respaldos**: cada 6 horas, 120
copias locales y subida a R2 (bucket `chronoslead-backups`). Las últimas cinco
corridas, en verde.


### El botón «Agendar» que no se alcanzaba (2026-12-23)

En una laptop con la ventana a ~670 px de alto, el diálogo de cita manual
sobresalía por arriba y por abajo: el título cortado y el botón «Agendar»
fuera de la pantalla. Y no se podía scrollear, porque la capa de fondo es
`fixed` y el formulario no tenía alto máximo — el caso clásico de centrar con
flex sin `max-height`. Resultado: desde esa pantalla la cita NO se podía
cargar.

Ahora el formulario son tres filas —cabecera, cuerpo y pie— y **solo el cuerpo
scrollea**, así que el título y los botones no se van nunca. El mensaje de
error se mudó al pie: aparece al apretar «Agendar», y en el cuerpo podía
quedar fuera de la vista justo cuando hay que leerlo.

Probado en vivo con la ventana a 420 px de alto, bastante peor que el caso
real. El arnés `scripts/e2e-responsive.mjs` quedó con esa comprobación.

**De paso:** el mismo patrón (`fixed inset-0 flex items-center justify-center`
sin alto máximo) está en otros nueve diálogos. Hoy no molestan porque son más
bajos; si alguno crece, vuelve el mismo fallo.

### «¿Puede ser otro día?» y el agente repetía el mismo (2026-12-23, spec 172)

Dos conversaciones de Cerritos en plena inscripción: una madre pide otro día y
el agente le ofrece el mismo martes tres veces; otra pide «las fechas
disponibles» y el agente contesta «te comparto TODAS las fechas» listando un
solo día. Las dos terminaron en atención humana.

No era el modelo. Tres causas encadenadas, detalladas en
[specs/172-otro-dia](../specs/172-otro-dia/spec.md):

1. El reparto por días existía desde la 015 y se tiraba en la última línea:
   `offerSlots` mostraba los tres primeros de un reparto de tres por día, o
   sea siempre el mismo día.
2. `offer_slots` no tenía cómo pedir una fecha, y el prompt instruía el bucle:
   «si el cliente pide otro, vuelve a ofrecer con offer_slots».
3. `armarHuecos` —que sí sabe responder por un día concreto y distinguir
   cerrado, lleno, pasado y fuera de horizonte— se escribió por **este mismo
   fallo con Nea en septiembre** y solo la usaba la API del cerebro externo.

Qué quedó: el menú toma uno por día antes de repetir día; `offer_slots` acepta
`date` y `desde`; el prompt le dice al modelo **qué día es hoy** (sin eso no
podía calcular una fecha) y le prohíbe afirmar que la lista es completa; y el
motor cierra con «si ninguno te sirve, decime qué día te queda mejor» cuando
quedan días afuera —lo dice el motor, que mira la agenda, no el modelo—.

Probado en vivo contra la base local con una agenda igual a la de Cerritos
(martes, miércoles y jueves de 08:00 a 11:50): la primera oferta da tres días
distintos, un domingo contesta «no tenemos atención», una fecha pasada y una
fuera de horizonte dan textos propios, y una fecha mal escrita cae al reparto
de siempre sin romperse.


### «Precio» → «...» (2026-12-23, spec 173)

Blulory. Un cliente preguntó el precio y el agente contestó tres puntos; entró
una vendedora a mano. **Una sola vez en 438 conversaciones**, pero el agujero
lo abría cualquier hipo del modelo: el prompt usaba literalmente `"..."` como
marcador del texto a escribir —un modelo chico lo copia— y `deliverReply()`
mandaba a WhatsApp lo que viniera, sin mirarlo.

Quedó: marcadores descriptivos en las 15 acciones, y una red que NO envía una
respuesta que al quitarle espacios y signos no deja nada; esa conversación
pasa a una persona en vez de descartarse en silencio. Un emoji sí cuenta como
respuesta.

### Los videos reenviados: 65 conversaciones de Blulory (2026-12-23)

El cliente avisó que «le mandan el video de la M5 y Blu dice que no puede».
Medido: **73 mensajes entrantes con `type: "unsupported"` en 65
conversaciones**, el 15 % de la bandeja.

**El VIDEO no se puede leer; saber de qué anuncio viene, probablemente sí.**
Son dos cosas y conviene no mezclarlas:

- *El video, cerrado.* WhatsApp entrega el mensaje sin archivo, sin texto y
  sin miniatura. No hay nada que descargar. Eso no va a cambiar.
- *El anuncio, abierto.* Es lo que de verdad hace falta —no ver el video,
  sino saber que viene del aviso de la M5— y es lo mismo que ya hacemos con
  Facebook e Instagram. Un anuncio en estados con botón de mensaje suele ser,
  por debajo, el mismo Click-to-WhatsApp que sí leemos, mostrado en otra
  ubicación; si es así, el dato existe y se está perdiendo en el camino.

**Y hay un tramo del camino que es nuestro:** `processMessagesValue`
(`src/server/inbox/ingest.ts`) descarta los tipos que no están en
`SUPPORTED_TYPES` —y `unsupported` no está— **antes** de leer `msg.referral`.
Para un cliente conectado directo a la Cloud API, el anuncio se va con el
mensaje descartado. Blulory no entra ahí porque va por Zernio, pero el
agujero está.

Lo que falta averiguar es si por el camino de Zernio con coexistencia el
anuncio llega: ahí viaja en `conversation.started`, que es de
Click-to-WhatsApp, y puede que para estados no se emita. **Cómo salir de la
duda sin construir nada:** capturar el evento crudo de la próxima
conversación que entre por un estado y mirarlo. Si trae el anuncio, es
construible —media jornada— y vale, porque son 14 derivaciones de más cada 65
conversaciones sobre la mejor fuente de tráfico. Si viene vacío, ahí sí es
límite de Meta.

Distinto es quien **hace clic** en el anuncio, que llega con atribución — por
eso en Cerritos el agente sí sabía que la consulta era por la profesora de
patinaje.

Dos pistas que se siguieron y eran falsas, anotadas para no repetirlas: no era
que a Blulory le faltara la spec 158 (está, aunque la instancia corra 13
commits atrás), ni que el titular viniera vacío (esa conversación no tenía
anuncio: la persona reenvió el video por su cuenta).

Parche cargado en las Instrucciones de Blulory desde la plataforma: ante algo
que no puede abrir, pedir el **nombre del modelo** («la M5», «la E5») en vez
de preguntar en genérico si busca moto o bici. Pendiente de medir cuántas de
las 65 venían de un anuncio: ahí el agente ya tiene el dato y no lo usa.


### El anuncio en estados: la mejor fuente de Blulory es la que entra ciega (2026-12-23)

Medición completa del caso de los videos reenviados, con la foto ANTES del
parche para poder comparar dentro de una semana.

**Qué era.** La captura del cliente —su WhatsApp, por coexistencia— mostró la
tarjeta «Anuncio en estados». La pauta de Meta usa la ubicación **Estados de
WhatsApp**: la persona ve el aviso en un estado, toca, y el chat abre con esa
tarjeta adelante. Ese mensaje llega como `type: "unsupported"`, sin archivo,
sin texto y sin miniatura, y **sin atribución**: de las 65 conversaciones, 0
tienen anuncio asociado. Por Zernio el anuncio viaja en `conversation.started`
y eso es de Click-to-WhatsApp; el de estados no pasa por ahí. No son leads
orgánicos: son **pagos entrando por una puerta que la API no sabe leer**.

**Los tres grupos de la bandeja, al 23-dic:**

| Grupo | Total | Escribió una sola vez | Fue a una persona |
|---|---|---|---|
| A · Estados (ciegas) | 65 | 11 · **17 %** | 25 · **38 %** |
| B · Anuncio con clic | 228 | 71 · **31 %** | 38 · **17 %** |
| C · Resto | 147 | 54 · **37 %** | 19 · **13 %** |

**Lo que dice, y es contraintuitivo:** el tráfico de Estados **abandona la
mitad** que el de clic (17 % contra 31 %) — es el más pegajoso de los tres —
pero cuesta **más del doble de atención humana** (38 % contra 17 %). Con la
tasa de B, esas 65 habrían derivado unas 11 veces; derivaron 25. Catorce
conversaciones de más sobre los vendedores.

**Decisión: NO se toca la campaña.** La ubicación trae el mejor tráfico; lo que
falla es que el agente arranca sin saber de qué le hablan. Parche cargado el
mismo día en las Instrucciones de Blulory (pedir el nombre del modelo en vez
de preguntar en genérico si busca moto o bici).

**Qué revisar el 30-dic:** el 38 % de derivación del grupo A. Si baja hacia el
17 % de B, el parche alcanzó. Si no se mueve, recién ahí vale discutir la
campaña — sabiendo que sería apagar la mejor fuente. Las consultas están en
esta conversación; se corren contra `spsijk9pisktbkxoqqerlhcw` / base
`blulory`.

**Ojo con una trampa de medición:** «se cortaron» se puede definir de dos
maneras y dan distinto. «No volvió a escribir después del reenvío» da 20 de
65; «escribió una sola vez en toda la conversación» da 11. La segunda es la
que se puede comparar entre grupos, y es la de la tabla.


### Blulory colgada: 25 millones de lecturas de `message` (2026-12-26, spec 176)

**Qué pasó.** A las 11:32 (hora de Asunción) el dueño vio «no available server»
en blulory.chronoslead.com. La app volvía y se caía: arriba 11:39 (tras un
reinicio), colgada 11:42, viva sola 11:44. Sin una línea de error en sus
logs. El servidor estaba al 100% de CPU con carga 11, pero las otras
aplicaciones respondían en 0,2 s: el problema era de Blulory.

**Cómo se encontró.** `docker stats` desde la terminal de Coolify (abierta
por Claude en el navegador del dueño, que no la encontraba): el contenedor
que comía la CPU era **blulory-db**, al 102%. En `pg_stat_user_tables`,
`message` tenía 8.493 filas y **25.068.965 lecturas secuenciales**. La
causa: la vista previa de la bandeja (`listConversations`, subconsulta «el
último mensaje de cada conversación») filtra solo por `conversation_id`, y
el único índice útil empieza por `organization_id`: Postgres leía la tabla
entera una vez POR CONVERSACIÓN en cada refresco. Blulory tiene 1.098
conversaciones (tráfico de Instagram desde Brasil) y varios vendedores con la
bandeja abierta, que se refresca con cada evento. El pool de 10 conexiones
se saturaba y Traefik devolvía 503. Explica también por qué Blulory y no el
multicliente: ninguna organización de allá tiene una lista tan larga.

**Arreglo.** Índice `message_conv_created_idx (conversation_id, created_at
DESC)`, creado en vivo con `CREATE INDEX CONCURRENTLY` en la base de Blulory
a las 11:51 y en la de la plataforma (`rwwdxz6…`, NO `dpg5nc…`, que es
otro Postgres del mismo proyecto) a las 11:56; `EXPLAIN` pasó de Seq Scan a
Index Scan de una fila. Comprobado: en Blulory `seq_scan` quedó clavado en
25.068.967 y `idx_scan` subió 124.000 en cinco minutos; blulory-db pasó de
102% a 0,03% de CPU. La plataforma traía 3.939.563 seq scans sobre 11.336
mensajes de 9 organizaciones: el mismo mal, más chico. Migración 0045 con `IF NOT EXISTS` para que
el próximo deploy no choque con el índice ya creado.

**Lo que conviene saber.** La terminal del servidor está en
`coolify.chronoslead.com/terminal` eligiendo «localhost» (no un contenedor):
`docker stats --no-stream` responde en segundos la pregunta «quién se come el
servidor» que ninguna herramienta del MCP contesta. Y `pg_stat_user_tables`
(`seq_scan` contra `n_live_tup`) delata una consulta sin índice aunque la
tabla sea chica.

**Pendiente.** Medir los próximos días que `seq_scan` de `message` deje de
crecer en las dos bases. El lector de Excel de la 167 tiene un caso lento
(100.000 `<si>` sin cerrar tardan 72 s): no fue la causa de hoy, pero hay que
acotarlo.

### Reunión con Blulory: stock de Asunción, agenda por asesor, «Mías», «Tomadas por» y «Perdido» desde la bandeja (2026-12-28 y 29, specs 178 y 179)

**Lo que se aprendió en la reunión (28-dic, Lucas, Kevin y Gastón).** El
Excel semanal es el stock de **Ciudad del Este**, no el de Asunción, y no
trae forma de distinguirlos (una sola columna de cantidad). Por eso Blu
ofrecía modelos que en Asunción no hay. Solución del día, en conocimiento:
un bloque «Qué modelos se ofrecen en Asunción» (14 motos: U2, U8, Milan
20A, X2 Pro, Milan Pro 20A, Q5, Q6, Q7, N7, H9, E5, M5, London, Las Vegas)
y otro de bicicletas (G60, G60 Max, V8, V8 Pro, G80, M220, con precios
confirmados por el equipo); lo demás de la lista «está en Ciudad del Este,
no se ofrece salvo que lo pidan». Precios fuera del Excel: Q5 y Q6 US$ 600
único (promo), Las Vegas US$ 1.450 final, M220 840/740. Scooters Xiaomi y
mini bicis CS: descartados en Asunción (se corrigieron las recomendaciones
«para chicos» que las nombraban; quedó pendiente qué recomendar en su
lugar). Bloque «Objetivo comercial de Blu»: dos o tres modelos de Asunción
y cerrar con cita en el salón. Bloque «influencers y marketing → Eylam».
**Pendiente de producto:** que el filtro de Asunción viva en la pantalla de
Lista de precios (marcar qué se ofrece y en qué orden), no en un bloque a
mano.

**Agenda.** Blu elegía siempre a la primera de la lista (de 18 citas: 10
Florencia, 6 Kevin, 1 Gastón, 1 Yenifer, 0 Eylam). Se reordenó y se
escribió el `criterio` de cada recurso: Kevin y Gastón preferentes
alternando, Florencia y Yenifer de respaldo, Eylam último (marketing).
Colores por asesor en Citas. Es reparto por prompt, no un contador: si
quieren pesos exactos, es spec.

**178 y 179, desplegadas el 29-dic (`d844714`, segundo intento: el primero
cayó por `next/font/google`, otra vez).** «Mías» (las que tomó quien mira)
para todos; «Tomadas por» (selector por asesor con contador) solo para
propietario/administrador; y el panel de la conversación ya pide el motivo
al mover a Perdido (antes el servidor lo rechazaba en silencio y el punto
volvía solo). Verificado en vivo: Mías 0 para David, «Tomadas por» con
Florencia 38, Kevin 38, Yenifer 27, Gastón 19; el diálogo de motivo abre y
cancela desde la bandeja. **Pedido siguiente de Lucas:** Resultados por
asesor (tomadas, citas, ganadas, % de cierre).

### Robótica de verano: la fecha ya es un hecho (2026-12-30)

El dueño confirmó que **la Escuela de Robótica de verano empieza el sábado 9
de enero de 2027**, sábados de 09:00 a 10:00. Antes el conocimiento de
Colegio Cerritos lo daba como probable —«lo más probable es el 9; se evaluó
arrancar el 2»— y el agente cerraba con «la fecha exacta se confirma en los
próximos días». Actualizado el bloque de extracurriculares y la P/R «¿Tienen
Robótica?».

**Dos cosas que se corrigieron de paso, y que son de redacción, no de datos.**
La primera, del dueño el 29-dic: el agente decía **«funciona con un solo
grupo»**, y plantear como escasez algo que nadie preguntó enfría la consulta.
Va en positivo: «los sábados de 09:00 a 10:00», y recién si piden otro
horario se aclara que en verano el curso va en esa franja. La segunda es
propia: la primera versión de la regla decía «sin "a confirmar" ni "en los
próximos días"». Una instrucción negativa que contiene las palabras
prohibidas se las mete al modelo en la cabeza; quedó «afirmalos con
seguridad, nunca como algo tentativo».

**Cómo se cambió.** La pantalla del agente solo deja AGREGAR y BORRAR
entradas: no hay editar. Borrar y recrear un bloque de 4.200 caracteres lo
manda al final de la lista y pierde su lugar. El `PATCH /api/kb/{id}` **ya
existe** y nadie lo llama desde la interfaz — se usó ese, desde la propia
página, con la sesión abierta. Queda anotado como pendiente: **falta el botón
de editar**, y mientras no esté, cada corrección de una coma es un borrado y
un alta.

**Verificado en el Laboratorio**, no en los campos: «quiero anotar a mi hijo
en robótica en enero, ¿qué días y cuándo empieza?» →  «empieza el sábado 9 de
enero, con clases los sábados de 09:00 a 10:00», el arancel por partes y el
número de Caja. Sin «un solo grupo» y sin «próximos días».

Sigue sin confirmar la edición del **año lectivo 2027** (marzo en adelante):
lo de arriba es solo el verano.

### El botón de editar el conocimiento (2026-12-30, tarde)

Lo pidió el dueño apenas se lo conté. El `PATCH /api/kb/{id}` estaba desde
siempre y ningún botón lo llamaba: la pantalla solo sabía AGREGAR y BORRAR.
Corregir una fecha era borrar la entrada y reescribirla, y como el alta
agrega al final, **el bloque recreado perdía su lugar en la lista**.

**Qué quedó.** Un lápiz junto al tacho en cada entrada. Abre en el sitio: la
pregunta en un campo y la respuesta en un cuadro, o el bloque entero si es
un bloque. Guardar, Cancelar, y un contador con los topes reales del
servidor (500 / 4.000 / 8.000) que bloquea el botón antes de que el servidor
conteste 400 sin explicar cuál de los tres campos se pasó.

**Tres decisiones que no son obvias.**

1. **Las entradas de la lista de precios no tienen lápiz.** La próxima carga
   las reemplaza enteras: editarlas sería perder el cambio en silencio. El
   cartel que ya estaba dice dónde se cambian de verdad.
2. **Al abrir se parte siempre de lo guardado**, nunca del borrador de una
   edición que se canceló. Mostrar un borrador abandonado como si fuera lo
   vigente es la forma de publicar algo sin querer.
3. **Si el guardado falla, el cartel dice qué quedó vigente** —«el agente
   sigue usando el texto anterior»—. Cerrar la pantalla creyendo que ya
   cambió es peor que el error.

**El defecto que solo apareció en producción.** El alto del cuadro se calcula
con el largo del texto, y la primera versión supuso 90 caracteres por
renglón. La columna del editor es angosta y envuelve antes: la respuesta de
la colonia, de 253 caracteres, abrió en cuatro filas **con la última línea
cortada** — justo la molestia que el botón venía a quitar. Medido en la
pantalla real, no estimado: 60 por renglón. Hubo que desplegar dos veces, y
está bien que así fuera; en local no se veía porque en local no se miró.

**Cómo se probó, en Cerritos y en vivo.** 40 entradas, 40 lápices. Se abrió
la P/R «¿Tienen colonia de vacaciones?», se corrigió, se guardó con un clic
real y se comprobó contra la base. Después el camino infeliz: abrir, escribir
basura, Cancelar — no quedó nada en la base, y al reabrir aparece lo
guardado, no la basura. **Y lo que motivaba todo: la entrada siguió en la
posición 30**, no se fue al final.

**De paso se arregló una contradicción del conocimiento.** El bloque de
extracurriculares dice «NUNCA le digas Colonia General» y la P/R contestaba
«La Colonia General de verano es del 1 al 12 de diciembre». La regla estaba
escrita y el dato la desobedecía. Ahora dice «La Colonia de Vacaciones».

**Y algo para el dueño, que es de negocio y no de código:** esa misma
respuesta sigue anunciando una colonia **del 1 al 12 de diciembre de 2026**,
que ya pasó. Lo mismo con los días de patinaje de enero, que terminan el 14.
Nadie decidió todavía qué se ofrece después.

**El despliegue avisa antes de estar listo.** `/api/health` contestó el commit
nuevo y la aplicación seguía dando **502** un rato largo: el contenedor nuevo
responde la API mientras el proxy todavía no cortó. Ya se había medido un
corte de 49 s el 14-dic. Para verificar en vivo no alcanza con el commit de
`/api/health`: hay que pedir **una página** y que conteste dos veces seguidas.

### La colonia terminó, y al mirar los anuncios apareció otra cosa (2026-12-30)

El dueño: «la colonia de vacaciones ya terminó; en enero solamente va a haber
escuela de patinaje de verano y escuela de robótica de verano». Y además:
«no tendría que haber tampoco anuncios activos de la colonia».

**En el conocimiento de Colegio Cerritos** la colonia pasó a «YA TERMINÓ, NO
SE OFRECE». No se borró a propósito: van a seguir preguntando por
publicaciones y anuncios viejos, y un agente que no sabe nada contesta peor
que uno que sabe que terminó. Ahora responde que terminó y ofrece las dos de
enero. Probado en el Laboratorio con la pregunta tal como llega: «vi un
anuncio de la colonia, quiero anotar a mi hija de 7 años, ¿sigue abierta?».

**Los anuncios de la colonia no estaban gastando.** Figuran ACTIVE en el
panel, pero su conjunto tiene fin programado el **11-dic 23:59**: desde el 12
de diciembre, cero gasto y cero impresiones. «Activo» en Meta no quiere decir
«entregando» — si el conjunto tiene fecha de fin, el anuncio queda activo y
mudo. Hay que mirar el `end_time` del conjunto, no el estado del anuncio.

**Lo que apareció buscando eso, y vale más que lo que se buscaba.**

1. **Patinaje tampoco se anuncia.** Vive en la MISMA campaña que la colonia
   («CERRITOS - COLONIA DE VACACIONES 2026») y terminó el mismo 11-dic. El
   curso corre hasta el 14 de enero y lleva 19 días sin pauta.
2. **La única pauta de robótica viva promete una fecha que no existe.** La
   campaña «22-Jul-2026 Admisiones Robótica» gastó **Gs. 775.280 del 12 al 30
   de diciembre** y sus textos dicen «en agosto llega a Cerritos», «INICIA:
   SÁBADO 1 DE AGOSTO» y «las clases ya comenzaron». La familia hace clic con
   eso en la cabeza y el agente le dice que empieza el 9 de enero. **La
   contradicción la paga el agente**, y no se arregla en el conocimiento.
3. **Una campaña con dos productos adentro no se puede apagar a medias.**
   Apagar la colonia apagaba patinaje. Al armar la de enero, separadas.

No se tocó ningún anuncio: apagar o crear pauta es decisión del dueño y del
cliente. Queda propuesto, por urgencia: pausar los de robótica con texto de
agosto, armar la pauta de enero (robótica desde el 9, patinaje hasta el 14) y
pausar formalmente los de la colonia.

### Tomar una conversación sin derivación (2026-12-30, spec 180)

Pedido del dueño por los vendedores de Blulory: vigilan la bandeja e
intervienen sin que Blu derive, y esas intervenciones no quedaban firmadas
(«La tomo yo» solo aparecía con derivación; escribir desde el CRM no marcaba
nada), así que no entraban en «Mías» ni en «Tomadas por» (178). Ahora el
botón está siempre que nadie la tenga (rojo con derivación, neutro sin ella)
y la primera persona que escribe desde el CRM en una conversación sin dueño
la toma, sin quitársela a quien ya la tiene; `nombreDeUsuario` pasó a
`src/server/inbox/tomar.ts`, compartido por las dos rutas. 1.853 tests,
build, desplegado en Blulory (`19d4968`, 14:12). **Pendiente de verificación
humana:** que un vendedor conteste desde el CRM una conversación sin derivar
y aparezca como suya.

### Reservados «blulory», «za-propiedades» y «agente-za-propiedades» (2026-12-31)

La reserva de `blulory` (158) se trajo a main por cherry-pick (`4afc723`) y se
sumaron `za-propiedades` y `agente-za-propiedades` (`ca8b656`): ZA Group
Propiedades es ChronosLead Realty, otro producto en su propio proyecto de
Coolify (`chronoslead-zapropiedades`), con el CRM y el agente Nea en esas dos
direcciones. Tipos, lint y 1.856 pruebas en verde; subido a GitHub.
**Sin desplegar en el multicliente**: el redespliegue se llevaría también la
180 (hoy solo en Blulory) y corta ~49 s a los nueve clientes; decisión del
dueño. El riesgo mientras tanto es casi nulo: el único que da altas es él.

### Pendiente

- ~~**No se puede EDITAR una entrada del conocimiento desde la pantalla**~~ —
  **HECHO** el 30-dic y desplegado: lápiz en cada entrada, edición en el
  sitio, contador con los topes del servidor. Verificado en Cerritos
- ~~**La Colonia de Vacaciones que anuncia el agente ya pasó**~~ — **HECHO**
  el 30-dic: pasó a «YA TERMINÓ, NO SE OFRECE» y el agente redirige a las dos
  actividades de enero
- **Cerritos no está anunciando nada de lo que sí tiene en enero.** Patinaje
  (hasta el 14) sin pauta desde el 11-dic, y la única campaña viva de
  robótica promete «INICIA: SÁBADO 1 DE AGOSTO». Propuesto al dueño el
  30-dic, esperando decisión: pausar las de agosto y armar la de enero
- **Subir a código la regla «los horarios no se adivinan».** Probando la 172
  en vivo (23-dic) el agente de Cerritos contestó por su cuenta «para el
  jueves no tengo turnos disponibles» **sin consultarle al motor** — se nota
  porque después pegó la lista normal con la línea de cierre, en vez del texto
  del motor. Acertó de casualidad: ese jueves estaba bloqueado. Al insistir sí
  mandó `date` y el motor respondió de verdad. O sea: la cañería de la 172
  funciona, pero GLM no siempre la usa.
  Como parche se cargó una sección **LOS HORARIOS NO SE ADIVINAN** en las
  Instrucciones del agente de Cerritos, solo de ese cliente, desde la
  plataforma. Falta la regla en `src/server/ai/prompts.ts`, en el bloque de
  reglas duras de agenda, que es donde viven sus hermanas y donde alcanza a
  los nueve clientes — el campo de la plataforma lo puede borrar cualquier
  administrador del cliente. Medir antes y después con la evaluación del
  Laboratorio: un prompt más largo con un modelo chico puede empeorar otra
  cosa

> **Limpiado el 2026-10-24.** Tres entradas seguían listadas estando hechas:
> conectar un número real de WhatsApp (los tres canales llevan días probados),
> el corte de dominio (hecho y verificado el 23-oct, 01:50) y el rechazo por
> firma sin rastro (arreglado en 119). Una lista de pendientes que miente se
> vuelve ruido, y es el mismo defecto que tenía el `CLAUDE.md`: el que la lee
> le cree.
>
> **Nada de lo que queda abajo bloquea el lanzamiento de anuncios.** Lo
> operativo —agente, tres canales, transcripción, rescate, aviso de atención
> humana, banderita en la bandeja, las dos cerraduras del webhook, las tres
> plantillas, el dominio— está desplegado y probado en vivo.

- ~~Correr el guion de aislamiento~~ — **HECHO, 45/45 verde** (25-oct). La
  plataforma queda certificada para el segundo cliente. **Volver a correrlo
  antes de cada alta de cliente nuevo**, que es cuando importa
- **Pasar al correo de la agencia las cuentas que siguen en uno personal.**
  Hostinger ya está; faltan Namecheap, Cloudflare, Meta, Zernio y Groq
- **Configurar el correo en Coolify** (SMTP o Resend): hoy no hay recupero de
  contraseña posible. Es el único sistema que no puede recuperarse solo
- **Probar el «Wildcard domain» del servidor**: si funciona, elimina el paso 2
  del alta
- **41 actualizaciones de sistema** en el servidor, pueden pedir reinicio
- **Probar una restauración** sobre una base de prueba: las copias existen y
  nunca se restauró ninguna
- **El modelo contesta en prosa demasiado seguido**: dos rescates en una sola
  conversación, y cada uno cuesta 3× un turno normal. El rescate tapa el
  síntoma; la causa (el agente ve su propia voz en prosa en el historial) sigue
  ahí. Medirlo antes de tocarlo
- **Ruido en los registros**: `Server Reference ID did not match … Received
  "x"` repetido. Huele a alguien tanteando acciones de servidor desde fuera.
  Mirar qué es
- **El pie de foto no llega al agente** (A, arriba): el dato ya está guardado y
  se descarta. Barato, aditivo, sin migración
- **Probar que Meta acepta `link` en un envío de media** (C, arriba): media
  hora, y **bloquea** el camino del medio. Es lo primero de este tema
- ~~Banco de imágenes~~ — **NO va por ahora.** Decisión del dueño (24-oct):
  «era una posibilidad nomás, no algo que quiero incluir todavía; puede ser
  para un cliente específico, no para Creativo ni para todas las versiones de
  ChronosLead». Queda como función a pedido de un cliente, no de plataforma.
  El análisis (A/B/C y los costos) se conserva arriba para cuando se pida.
- ~~**`send-sandbox.test.ts` se cae si algo más usa la máquina**~~ — **ARREGLADO**
  el 18-nov. Para entonces ya no era intermitente: fallaba **siempre**, y
  también `lab-sandbox.test.ts`. Lo que tardaba era el `await import()` del
  módulo real, que tiene que ir después de los `vi.mock` y por eso no se puede
  izar; el grafo de módulos creció con el producto hasta pasarse de los 5 s por
  defecto. Los dos llevan ahora un límite explícito de 20 s. Lo que comprueban
  no cambió: una conversación `is_test` sigue sin poder tocar la API real.
  Se arregló al cerrar la 146, con el árbol limpio comprobado — el rojo era
  anterior
- **«Vocero» en pantallas que ve el CLIENTE**, en un producto de marca blanca.
  Visto el 7-nov conectando WhatsApp por Zernio: Ajustes → WhatsApp dice «Con
  esa llave **Vocero** encuentra tu número de WhatsApp en Zernio». El
  componente es compartido (`zernio-connect.tsx`), así que el mismo texto sale
  en Instagram, Messenger y TikTok. Hay doce componentes que lo mencionan;
  falta separar los textos visibles de los comentarios y variables, y usar el
  nombre de la marca —que puede ser la del tenant, porque Ajustes → Marca
  existe— en vez de fijarlo. Si se parametriza en vez de reemplazar, upstream
  lo querría igual y no es divergencia
- **El conocimiento va entero en cada turno** (`renderKb()`): hoy da igual,
  pero cuando un cliente cargue menú, precios por colegio y cincuenta P/R, cada
  mensaje va a arrastrar todo eso. Es un límite que va a aparecer
- **Conector de visión** para que el modelo lea la imagen: patrón de
  `transcripcion.ts`; decisión pendiente por costo y por datos sensibles
- **Reintentar al arrancar los entrantes sin respuesta**: hoy un mensaje que
  cae en la ventana de 6 s del despliegue se queda sin contestar para siempre
- ~~**Coolify expuesto por HTTP sin cifrar** en el puerto 8000~~ — **HECHO**
  (28-oct): está en `coolify.chronoslead.com`, HTTPS tras Cloudflare, y el
  8000 cerrado en el firewall. Verificado desde fuera
- `commitVerified:false` en el health: cosmético, Coolify no pasa
  `SOURCE_COMMIT` como build arg
- ~~Revisión en móvil (375 px)~~ — **HECHO**: la revisó el dueño y está bien
  (24-oct). Estaba marcada «pendiente de verificación humana» porque Claude no
  podía probarla; la verificación humana es él, y la dio.
- **Avisar a varias personas, ruteado por grado** (Colegio Cerritos). Hoy la
  organización tiene un solo `alertPhone`/`alertName`. Hacen falta: una lista de
  destinatarios por organización, y un criterio de ruteo —en Cerritos, el grado—
  que elija a quién se avisa. Los cuatro números están en el brief del
  cliente, no acá. — **HECHO** el 18-nov con la spec 146: los destinatarios
  van en el recurso y se suman al de la organización
- ~~**Traer la agenda de recursos del paquete de Kevin**~~ — **HECHA** el
  18-nov (spec 146). Salió más chica de lo medido: no se trajo el catálogo de
  servicios, y `service.ts` se fusionó con un parche acotado en vez de los
  531 renglones previstos. **Falta probarla en vivo sobre Cerritos**, que
  depende de su WhatsApp
- **Lo escrito antes de la hidratación se pierde** en los campos controlados
  (login y elegir contraseña): quien teclea su contraseña en el primer segundo
  la ve desaparecer. Detectado el 16-nov probando el ojito. Es anterior y no
  lo causó ese cambio; en producción la página carga rápido y no se nota
- **Recuperar los anuncios de las conversaciones anteriores al 27-nov** —
  `scripts/recuperar-anuncios.ts` está escrito y probado en tipos, pero la base
  de producción no es accesible desde fuera. Falta el botón en el panel de
  superadmin que lo dispare desde dentro. El dato no se vence: Zernio lo guarda
- **Guardar campaña y conjunto** del `adAttribution` de Zernio, y evaluar la
  atribución de Instagram por el mismo evento (ver la entrada del 27-nov)
- ~~**El medio de pago de Blulory** (+595 991 810830)~~ — **HECHO** el 3-dic
  por David en el portafolio `blulorypy` (ver `TRASPASO-blulory.md`); el
  17-dic Zernio no muestra aviso y la cuenta publicitaria también tiene
  tarjeta
- **El ticket de ZA Group con HighLevel**, que tiene que abrir Dan desde su
  panel de agencia. Es lo único que puede liberar el +595 972 213 569; no
  depende de nosotros (ver la entrada del 5-dic)
- ~~**Mirar si el 31% de Castell bajó**~~ — **HECHO** el 17-dic: el panel
  marca **1%** en Colegio Cerritos. La 163 sirvió (ver la entrada del 17-dic)
- ~~**Enero en la agenda de Cerritos**~~ — **RESUELTO** el 18-dic: enero abierto
  entero, el ciclo cierra el jueves 28, y febrero y marzo quedaron bloqueados.
  Si sobran lugares se destapan los días que quieran (ver la entrada del 18-dic)
- ~~**La landing pública de admisiones de Cerritos**~~ — **HECHA** y desplegada
  el 18-dic (spec 170). Falta engancharle el botón de la landing, que vive en
  el Cloudflare de la agencia
- **Verificar con una entrevista real de Cerritos** que el agente guarda
  alumno, curso y plan, y que el aviso sale con las tres secciones. Si no los
  guarda bien, se corrige con texto del prompt, no con código (23-dic)
- **Revisar si alguna cita cargada a mano o desde la landing quedó sin aviso**
  entre el 18 y el 22-dic. Nadie se enteró de esas, y puede haber familias
  esperando a alguien que no sabe que tiene entrevista
- **Que el agente de Store Fit sepa el menú de la semana.** Hoy la página de
  pedidos lo sabe y el agente no, así que no puede contestar qué hay. Es el
  mismo patrón que la lista de precios de Blulory (spec 167) y es el más
  barato de los tres pasos posibles; los otros dos —que el pedido entre al CRM
  como contacto e historial, y que el agente tome el pedido— son otra cosa y
  no se proponen sin medir antes
- ~~**Revisar `maxDaysAhead` en los nueve clientes**~~ — **HECHO** el 21-dic en
  los cuatro que agendan: Cerritos ya estaba en 60; ZA Climatización, Castell y
  ZA Group estaban en 7 y se subieron. Los demás no agendan
- **Castell y ZA Group comparten a Alejandra con dos agendas que no se ven.**
  Hoy no choca porque ZA Group no tiene WhatsApp; el día que lo tenga, se
  ofrece el mismo turno en las dos cuentas. La salida es de negocio: una sola
  agenda, u otra persona en ZA Group (ver la entrada del 21-dic)
- **Dos sesiones en la misma carpeta se pisan.** El 18-dic una sesión que
  trabajaba en Blulory dejó el árbol en otra rama con un commit encima, y un
  commit de bitácora arrastró una entrada ajena sin terminar. No se perdió
  nada, pero mientras se comparta la carpeta va a repetirse: cada sesión en
  paralelo debería tener su propia copia del repositorio
- **El panel se puede incrustar en cualquier sitio**: falta `X-Frame-Options` /
  `frame-ancestors`. Clickjacking sobre una sesión abierta. Al cerrarlo, dejar
  la página pública de agendar como excepción
- **Revisar los bloqueos cada vez que se mueve una franja horaria.** Quedan
  dibujados sobre el horario que existía al crearlos; ya mordió dos veces en
  Cerritos (ver la entrada del 18-dic)
- ~~**ZA Climatización está caído**~~ — **RECONECTADO** el 17-dic. Verificado
  en Zernio: el +595 972 213 571 figura `Connected` y no queda ninguna cuenta
  con aviso. Lo resolvió el cliente abriendo la app
- **Nada vigila que un número se caiga.** ZA Climatización estuvo caído días y
  se descubrió de casualidad. Un chequeo del estado de las cuentas de Zernio
  que avise al operador es barato y evita que un cliente esté mudo sin saberlo
- **Las tipografías dependen de Google en el build.** `src/app/layout.tsx`
  importa de `next/font/google`, que las descarga al construir; un hipo de sus
  servidores tumba el despliegue con un error que parece de código. Ya pasó
  una vez, el 2-dic. Dejarlas en el repo
- **El mes del panel se calcula en UTC**: `date_trunc('month', now())` en
  `src/server/platform/padron.ts`, y el contenedor corre en UTC, así que el mes
  del dueño termina a las 21:00 de Paraguay. Usar la zona del negocio, como ya
  hace `src/server/analytics/period.ts`
- **Editar nombre y correo de un usuario** desde el panel de superadmin. Hoy
  no existe la acción en `src/app/admin/actions.ts`: dos veces hubo que borrar
  y recrear la persona para cambiarle el correo
- **«Sumar soporte» pide un solo campo y guarda el correo como nombre.** El
  formulario del panel acepta correos y nada más, y `sumarSoporte()`
  (`src/server/equipo/soporte.ts`) crea la cuenta con `name = correo`. La
  persona queda listada en Ajustes → Equipo como
  `nombre.apellido@gmail.com` en vez de con su nombre, y **no hay dónde
  corregirlo**: ni la pantalla de activación ni los ajustes del cliente
  permiten cambiarlo. Pedido del dueño el 23-dic: separar **nombre y
  apellido** del **usuario, que es el correo**. Va junto con el pendiente de
  arriba —editar nombre y correo de un usuario—, porque sin eso las cuentas
  ya creadas se quedan como están. Caso concreto: Zahira Barreto, creada el
  23-dic en Creativo 4D y sumada a ZA Group, ZA Climatización y Cerritos
