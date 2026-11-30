# 161 · Lo que cuesta cada mensaje

**Carril: completo** — cambia el corazón del prompt, agrega columnas, pantalla
nueva y una decisión por cliente.

## El problema

El 30-nov-2026 el agente de Colegio Cerritos se paró con cincuenta dólares en
la cuenta. Tirando de ese hilo apareció el número que lo explica todo:

| | |
|---|---|
| Gastado en el mes | **$56,29** |
| Llamadas al modelo | **1.570** |
| Tokens | **19 millones** |
| **Tokens por llamada** | **≈ 12.100** |

Doce mil tokens **por mensaje**. No por conversación: por cada «hola», por
cada «gracias». De esos 12.100, la enorme mayoría son **las 36 entradas de
conocimiento completas** de Cerritos —todos los aranceles, los planes, las
colonias, patinaje, robótica— mandadas otra vez para contestar a qué hora
abren.

A ese ritmo, **un solo cliente cuesta ~$350 al mes**.

## Por qué llegamos acá, que importa para no repetirlo

`renderKb()` viene de Vocero, que está hecho para **una instalación = un
negocio** con un puñado de entradas. Ahí mandar todo en cada turno es
razonable y no se nota. El fork lo heredó funcionando y **nunca pasó por una
decisión**: lo heredado no se decide, se omite.

Estaba anotado en la bitácora semanas antes —*«es un límite que va a
aparecer»*— y apareció exactamente como estaba previsto. Pero una nota técnica
no es una advertencia: el dueño no puede evaluar «el conocimiento va entero en
cada turno». Sí puede evaluar «$0,25 por conversación y $350 al mes».

**Traducir lo primero en lo segundo es trabajo del técnico.** Esta spec existe
tanto para bajar el gasto como para que el producto lo diga solo la próxima
vez.

## Lo que NO es el problema

- **No es el modelo.** Cambiar a uno más barato divide por 3 o por 7, y es una
  palanca real — pero seguiríamos mandando 12.100 tokens por mensaje. Se
  evalúa después, con el Laboratorio, y es otra spec.
- **No es el volumen.** 192 conversaciones en cuatro días es el éxito de la
  campaña de Cerritos. Que cueste atenderlas está bien; que cada mensaje
  arrastre el catálogo entero, no.

## Lo que se construye

### 1 · Que viaje solo el conocimiento que hace falta

Hoy `renderKb()` serializa TODAS las entradas. Pasa a buscar las que se
parecen a lo que el cliente preguntó y mandar solo esas, con un piso de
seguridad.

**Forma robusta** (decidida por el dueño): búsqueda automática por parecido,
no «que el agente pida la entrada». El agente no sabe qué no sabe.

**La regla que no se negocia:** ante la duda, se manda de más. Una entrada que
sobra cuesta tokens; una que falta hace que el agente diga «no tengo ese dato»
teniéndolo, y eso es un cliente perdido. El ahorro se busca en el caso típico,
nunca apretando el caso dudoso.

Una organización con pocas entradas las sigue mandando todas: por debajo del
umbral no hay nada que elegir y elegir solo agrega riesgo.

### 2 · Que el panel muestre plata, no tokens

Hoy el padrón dice «13.747.063 tokens · 1.936.058 perdidos». Eso no le dice
nada a nadie. Pasa a decir **cuánto costó**, por cliente y por conversación.

Los precios por modelo cambian seguido. Una tabla de precios desactualizada
miente con dos decimales —la bitácora ya lo dice sobre `ai_usage`, y por eso
hoy se guardan tokens y no plata—. Así que el precio **se configura**, no se
hornea en el código, y la pantalla dice con qué precio está calculando.

### 3 · Presupuesto por cliente, que avisa antes de cortar

Un campo por organización. **Sin presupuesto cargado no avisa nada**: no se
inventa un número por nadie.

Al cruzarlo, avisa por donde ya avisamos las cosas —el mismo camino que el
aviso de atención humana— y lo marca en el padrón. **No corta el servicio.**
Cortarle el agente a un cliente que está vendiendo es peor que la factura.

### 4 · Modelo por cliente

Ya existe el campo en Ajustes → IA. Lo que falta es que el panel del operador
lo muestre junto al gasto, para poder decidir con las dos cosas a la vista:
Cerritos cotiza aranceles y no puede equivocarse; Store Fit contesta qué hay
de almuerzo.

## Requisitos

- **FR-01** · El prompt lleva solo las entradas relevantes a la consulta, con
  un piso mínimo y un tope por tokens.
- **FR-02** · Por debajo de N entradas, se mandan todas. Sin cambio de
  comportamiento para los clientes chicos.
- **FR-03** · Ante empate o duda, se incluye. El sesgo es a mandar de más.
- **FR-04** · `ai_usage` permite calcular costo con una tabla de precios
  configurable; la pantalla dice qué precios usó.
- **FR-05** · El padrón muestra costo del mes por cliente y costo medio por
  conversación.
- **FR-06** · Presupuesto mensual opcional por organización. Vacío = sin aviso.
- **FR-07** · Al cruzar el presupuesto se avisa al destinatario de la
  organización y se marca en el padrón. **Nunca se pausa el agente.**
- **FR-08** · Una organización sin conocimiento, sin presupuesto y sin precios
  cargados funciona exactamente igual que hoy.

## Criterios de aceptación

| # | Se verifica | Cómo |
|---|---|---|
| **AC-1** | El agente responde igual de bien con el conocimiento recortado | **Laboratorio: mismas conversaciones antes y después, veredictos comparados** |
| **AC-2** | Una pregunta sobre aranceles trae la entrada de aranceles | unitario |
| **AC-3** | Una pregunta ambigua trae de más, no de menos | unitario |
| **AC-4** | Un cliente con pocas entradas las recibe todas | unitario |
| **AC-5** | Los tokens por mensaje bajan de forma medible en Cerritos | en vivo, panel de OpenRouter |
| **AC-6** | Sin presupuesto no se avisa nada | unitario |
| **AC-7** | Cruzar el presupuesto avisa y NO pausa | E2E |
| **AC-8** | Una organización sin nada de esto funciona igual | aislamiento |

## La condición que manda

**AC-1 es la que decide si esto se sube.** No el ahorro: la calidad. Si el
Laboratorio dice que el agente empeoró, la spec no está hecha por mucho que
baje el gasto. Un agente barato que contesta mal no es un ahorro, es un
cliente perdido con descuento.

## Fuera de alcance

- **Cambiar de modelo.** Se mide después, con el Laboratorio, y es otra spec.
- **Cobrar el consumo al cliente.** Esto mide y avisa; facturar es otra cosa.
- **La caché de prompt** (159) y **el techo de respuesta** (160), ya hechas.
