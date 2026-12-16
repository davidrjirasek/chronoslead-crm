# Feature Specification: La lista de precios semanal, cargada desde Ajustes

**Feature Branch**: `167-lista-de-precios-semanal`

**Created**: 2026-12-15

**Status**: Draft

**Input**: pedido del dueño del 3-dic-2026 en la reunión con los vendedores
de Blulory, precisado el 5 y el 15-dic. «Todos los lunes tienen su
consolidado de precios. Nos gustaría tener un lugar donde ellos carguen cada
lunes ese mismo Excel.» Decisiones del 15-dic: **solo para Blulory**, **solo
administradores**, y al subir se indican **la cotización del dólar del día y
los gastos administrativos (hoy 40 dólares)**.

**Carril**: completo (Principio VI). Suma una tabla chica (el historial de
cargas), un lector de `.xlsx`, rutas de subida y descarga, y una pestaña de
Ajustes detrás de bandera. Los bloques generados son entradas normales de
`kb_entry`.

## Contexto

Blulory recibe cada lunes un Excel (`LISTA_XIAOMI_DD-MM-AAAA.xlsx`) con todo
su inventario: una sola hoja, **tres grupos de columnas lado a lado**
(stock · producto · precio final · precio mayorista), con filas de título de
sección intercaladas (una celda de texto sin precios). Los precios están en
dólares. El precio que se le dice al cliente sale de una regla fija del
negocio: `(precio US$ + gastos administrativos US$) × cotización del día`,
redondeado **hacia arriba** a los 100.000 guaraníes. Ejemplo del dueño:
4.865.000 → 4.900.000.

Hoy ese circuito lo hace Claude a mano con un script
(`clientes/blulory/lista-precios-a-bloques.py`): lee el Excel, filtra lo que
es movilidad eléctrica, calcula los guaraníes y regenera dos bloques de
conocimiento («Motos eléctricas…» y «Bicicletas eléctricas y scooters…») que
se pegan en Ajustes → Agente borrando los anteriores. Se hizo el 3-dic y el
15-dic. Funciona, pero depende de que el Excel pase por la agencia; el dueño
quiere que lo suba el equipo de Blulory y que Blu tenga los precios nuevos en
el acto.

**Lo que no cambia:** el conocimiento sigue siendo la única fuente de verdad
de Blu; esta pantalla solo escribe dos bloques en él. El resto del
conocimiento (quiénes somos, P/R, recomendaciones) no se toca.

## User Scenarios & Testing *(mandatory)*

### Historia 1 — El lunes, Gastón sube el Excel (prioridad P1)

Gastón (administrador) entra a Ajustes → **Lista de precios**, elige el Excel
del lunes, escribe la cotización del día (p. ej. 6.300) y confirma que los
gastos administrativos siguen en 40. Aprieta «Cargar». La pantalla le muestra
**qué va a cambiar antes de guardar**: cuántos productos leyó, cuáles son
nuevos, cuáles desaparecieron (agotados) y cuáles cambiaron de precio, con el
precio final en guaraníes al lado. Aprieta «Aplicar». Desde ese momento Blu
contesta con los precios nuevos.

**Por qué la vista previa no es opcional:** el 15-dic el Excel traía la N8
con otra batería y otro precio mayorista, y cuatro bicicletas que
desaparecieron. Sin la vista previa, un Excel equivocado (la lista de CDE, la
del mes pasado) reemplaza los precios de Blu sin que nadie lo note hasta que
un cliente reciba un precio viejo.

**Criterios de aceptación**

1. Dado un administrador en Ajustes → Lista de precios, cuando sube un
   `.xlsx` con el formato de Blulory, entonces ve la vista previa con: total
   de productos de movilidad leídos, altas, bajas y cambios de precio
   respecto de la lista vigente, y la fecha de la lista vigente anterior.
2. Dado que aplica, entonces los dos bloques de conocimiento quedan
   reemplazados (no duplicados), el agente los usa en el siguiente turno sin
   reinicio, y la pantalla muestra «Lista vigente desde <fecha>, cargada por
   <quién> el <cuándo>».
3. Dado un Excel que no tiene el formato (otra hoja, sin las tres columnas,
   sin filas de productos), entonces la pantalla lo rechaza con un mensaje
   que dice qué esperaba, y **no toca** el conocimiento.
4. Dado que la cotización o los gastos quedan vacíos o en cero, entonces no
   deja aplicar: el precio en guaraníes saldría mal y es lo único que el
   cliente lee.
5. Dado que un miembro con rol de atención (no administrador) intenta entrar
   a la pantalla o llamar a la ruta, entonces recibe 403 y no ve la pestaña.

### Historia 2 — Cambiar la cotización o los gastos sin subir un Excel (P2)

La cotización no es el dólar de mercado: es un **valor interno que la
administración de Blulory fija cada lunes** junto con la lista. Por eso lo
normal es que entre con el Excel y no se toque en la semana. Pero puede pasar
que la administración decida cambiarla, o que cambien los gastos
administrativos, en un momento en que no hay Excel nuevo que subir. Lucas
entra a la misma pantalla, cambia el valor que corresponda y aprieta
«Recalcular». Los dos bloques se regeneran con la lista vigente y los valores
nuevos, y queda registrado en el historial.

**Criterios de aceptación**

1. Dado que existe una lista vigente, cuando cambia la cotización y
   recalcula, entonces los bloques se regeneran con los mismos productos y
   los guaraníes nuevos, y la pantalla registra la cotización usada.
2. Dado que no hay lista vigente todavía, entonces «Recalcular» no está
   disponible: no hay con qué.

### Historia 3 — Blu sabe que algo se agotó (P2)

Un cliente pregunta por la V8 Pro, que esta semana no vino en el Excel. Blu
no la ofrece como disponible: dice que esta semana no figura y propone la
alternativa más cercana.

**Criterios de aceptación**

1. Dado un modelo que estaba en la lista anterior y no está en la nueva,
   entonces el bloque generado lo lista como «no figura esta semana;
   consultar reposición», en vez de borrarlo en silencio.
2. Dado un modelo con stock bajo (umbral configurable, por defecto ≤ 3
   unidades sumando colores), entonces el bloque lo marca «pocas unidades».

### Historia 4 — «A mí me dieron otro precio el mes pasado» (P2)

Un cliente discute un precio. Lucas abre Ajustes → Lista de precios →
**Historial**, ve la lista de todas las cargas (fecha de vigencia, quién la
subió, cotización y gastos usados), abre la de ese mes y lee **el texto
exacto que Blu usaba esa semana**, o descarga el Excel original. Pedido del
dueño del 15-dic: «para poder corroborar o cruzar».

**Criterios de aceptación**

1. Dada una carga aplicada, entonces queda en el historial con: fecha de
   vigencia, quién, cuándo, cotización, gastos, el Excel original
   descargable y el texto de los bloques tal como se generaron.
2. Dado un recálculo (Historia 2), entonces también queda en el historial,
   marcado como recálculo, con los nuevos valores y el texto nuevo; el Excel
   es el de la carga que recalculó.
3. Nada del historial se borra desde la pantalla. Es registro.

### Casos borde

- Dos subidas el mismo día: la última aplicada manda; la vista previa lo
  compara contra la vigente, no contra el lunes.
- Un producto repetido en dos secciones del Excel (pasa con los scooters
  Xiaomi): se cuenta una vez, con el precio de la primera aparición.
- Celdas con precio en blanco en una de las dos columnas (cargadores sin
  mayorista, cepillos sin minorista): se muestra solo el precio que hay.
- Un Excel de 5 MB o más: se rechaza con mensaje; los de Blulory pesan
  menos de 100 KB.
- El bloque generado supera el tope de 8.000 caracteres de una entrada de
  conocimiento: se parte en dos entradas consecutivas (motos 60 V y 72 V,
  por ejemplo), nunca se trunca.
- La organización tiene la bandera apagada (cualquier cliente del
  multicliente): la pestaña no existe, la ruta da 404 y nada de esto se
  menciona en el prompt del agente.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Una pestaña «Lista de precios» en Ajustes, visible solo para
  roles `owner` y `admin`, y solo cuando la bandera de despliegue
  `LISTA_PRECIOS` está encendida. Blulory la tiene; el multicliente no.
- **FR-002**: Subida de un archivo `.xlsx` (máximo 5 MB) por `multipart`,
  con dos campos numéricos obligatorios: cotización interna (Gs por US$,
  entero positivo; la fija la administración del negocio, no es el dólar de
  mercado) y gastos administrativos (US$, entero ≥ 0). Los dos se guardan
  como ajuste de la organización y se precargan la próxima vez. La pantalla
  los llama «Cotización del dólar (la que fija administración)» y «Gastos
  administrativos por unidad».
- **FR-003**: Lectura del Excel con el formato de Blulory: tres grupos de
  columnas (stock, producto, precio final, precio mayorista) en posiciones
  fijas, filas de sección detectadas por «texto sin precios». Solo entran
  los productos de **movilidad eléctrica** (motos, bicicletas, scooters,
  triciclos, carritos, baterías y cargadores de esa línea), por el mismo
  filtro de palabras del script actual, revisable en código.
- **FR-004**: Cálculo del precio final en guaraníes: `ceil(((usd + gastos) ×
  cotización) / 100000) × 100000`, para el precio final y para el mayorista
  por separado.
- **FR-005**: Vista previa antes de aplicar: totales, altas, bajas y
  cambios de precio contra la lista vigente; nada se escribe hasta
  «Aplicar».
- **FR-006**: Al aplicar, se generan dos entradas `kb_entry` de tipo `block`
  (motos; bicicletas y scooters) con el mismo formato que los bloques
  cargados a mano el 15-dic (encabezado con fecha de vigencia y regla de
  precio; secciones por línea; por modelo, los dos precios en US$ con el
  guaraní entre paréntesis, colores y notas de stock). Las entradas
  anteriores generadas por esta función se eliminan en la misma transacción;
  las escritas a mano no se tocan.
- **FR-007**: Las entradas generadas quedan identificables como «de la lista
  de precios» (para reemplazarlas y para que la pantalla de Agente las
  muestre con una marca «generado · no editar a mano»). Se guarda en
  `organization.metadata.listaPrecios`: ids de las entradas, fecha de
  vigencia, cotización, gastos, quién cargó, cuándo, y el resumen por
  modelo de la lista vigente (lo que hace falta para la vista previa
  siguiente y para «Recalcular»).
- **FR-008**: «Recalcular» regenera los bloques con la lista vigente y los
  ajustes actuales, sin volver a subir.
- **FR-009**: Los modelos que estaban en la lista anterior y no en la nueva
  aparecen en el bloque como «no figura esta semana; consultar reposición».
- **FR-010**: Registro en la bitácora de la organización (si existe el
  mecanismo de la 136) o, si no, en el log del servidor: quién cargó qué y
  cuándo. Sin datos del archivo en el log.
- **FR-011**: Cada aplicación y cada recálculo quedan en un **historial**
  propio de la organización: fecha de vigencia, autor, momento, cotización,
  gastos, el **Excel original** (guardado en el volumen `/data` de la
  instancia, dentro de la carpeta de la organización, como los adjuntos) y
  el **texto de los bloques generados**. La pestaña lo lista y permite
  descargar el Excel y ver el texto de cada carga. No hay borrado desde la
  pantalla. Guardarlo en un servicio externo (Drive) queda fuera: sería una
  dependencia de terceros en el núcleo (Principio II); el servidor ya tiene
  el disco y el patrón.
- **FR-012**: Todo input validado con Zod; la ruta responde 403 a quien no
  configure, 404 con la bandera apagada, 413 por tamaño, 422 por formato.

### Key Entities

- **Lista vigente** (en `organization.metadata.listaPrecios`): fecha de
  vigencia, cotización, gastos, autor, momento de carga, lista de modelos
  con sus precios US$ y guaraníes y sus notas de stock, ids de las entradas
  generadas.
- **Entrada generada** (`kb_entry`, `kind = block`): el texto que lee Blu.
- **Carga del historial** (tabla nueva `lista_precios_carga`, con
  `organization_id` NOT NULL): vigente desde, autor, momento, tipo
  (carga/recálculo), cotización, gastos, ruta del Excel en `/data`, nombre
  original, tamaño, texto de los bloques generados, cantidad de modelos.

## Fuera de alcance

- Cualquier cliente que no sea Blulory (la bandera queda apagada en el
  multicliente; si otro cliente lo pide, es otra spec que generalice el
  formato del Excel).
- Editar precios uno por uno desde la pantalla: la fuente es el Excel.
- Guardar el historial en Drive u otro servicio externo.
- Gadgets, electrodomésticos y lo que no es movilidad: siguen en el bloque
  manual «Gadgets y hogar».
- Mostrar stock exacto al cliente: Blu sigue diciendo «pocas unidades» o
  «mucho stock», nunca el número.

## Success Criteria *(mandatory)*

- **SC-001**: Un administrador de Blulory carga la lista del lunes en menos
  de 3 minutos, sin ayuda de la agencia, y Blu da el precio nuevo en la
  primera respuesta siguiente. Se prueba en vivo el primer lunes después del
  despliegue, con el Ensayo del Laboratorio preguntando un precio que cambió.
- **SC-002**: Un Excel equivocado (el de otra sucursal, uno vacío, un PDF
  renombrado) no modifica el conocimiento: la vista previa o la validación
  lo frenan. Se prueba con los tres casos.
- **SC-003**: Un vendedor con rol de atención no ve la pestaña ni puede
  llamar la ruta (403). Se prueba con la cuenta de Florencia.
- **SC-004**: En el multicliente (bandera apagada), ninguna pantalla, ruta ni
  texto del prompt menciona la lista de precios. Se prueba con
  `test:e2e:aislamiento` en verde y un `curl` a la ruta en un subdominio
  cualquiera → 404.
- **SC-005**: Los bloques generados por la pantalla son byte a byte
  equivalentes en contenido a los que produce hoy el script manual con el
  mismo Excel y la misma cotización (misma lista de modelos, mismos
  precios). Se prueba con el Excel del 15-dic.

## Assumptions

- El formato del Excel de Blulory (tres grupos de columnas en posiciones
  0-3, 5-8 y 10-13) se mantiene; si cambia, la validación lo rechaza con
  mensaje y se ajusta el lector.
- La regla de precio (sumar gastos, multiplicar, redondear hacia arriba a
  100.000) es la que dio el dueño el 3-dic y no cambia por producto.
- La cotización la decide la administración de Blulory cada lunes; el
  sistema no la consulta en ningún lado ni la actualiza solo.
- Los textos de sección del Excel («MAS BARATOS», «PROMOCION ULTIMAS
  UNIDADES», «DEPORTIVOS») sirven como pista para las notas («promoción»,
  «últimas unidades») pero no se copian literalmente al bloque.
- Leer `.xlsx` requiere una biblioteca (SheetJS o similar, MIT). Es una
  dependencia de código, no un servicio de terceros: no viola la soberanía
  (Principio II). Se elige en el plan.

## Pendiente de aclaración

Ninguna que bloquee: las tres decisiones abiertas del 5-dic las tomó el
dueño el 15-dic (solo Blulory; solo administradores; cotización y gastos se
indican al subir).
