# 162 · La marca del cliente y la del producto

**Carril: completo** — jerarquía visual, la textura deja de depender del
nombre, y dos errores que hacen un callejón sin salida.

## El problema

Hoy la marca es todo o nada. Si el cliente pone su nombre, **ChronosLead
desaparece**: se va el logotipo, se va la textura geométrica, y la cuenta cae
al aspecto sobrio heredado de Vocero. Si no lo pone, las nueve cuentas se ven
idénticas y no se sabe en cuál estás — que es justo lo que el dueño reportó el
30-nov desde el teléfono: *«solo la dirección web indica eso»*.

Las dos opciones son malas. Y encima, el camino de ida no tiene vuelta.

## Lo que pasó en vivo (30-nov-2026)

El dueño le puso «Castell Muebles» a Castell y un azul de marca. Después quiso
volver atrás:

1. Eligió de nuevo el naranja de ChronosLead → **el color volvió, el fondo
   no**. La textura sigue sin aparecer.
2. Borró el nombre y guardó → **siguió diciendo «Castell Muebles»**.
3. Y el campo vacío sugiere **«Vocero»**, que es el nombre de otro producto.

Ninguna de las tres es un capricho visual:

- **(1)** La textura se enciende con UNA condición
  (`app-shell.tsx`): `isChronosLeadName(branding.name)`. Lo que la apaga es
  el NOMBRE, no el color. Volver al naranja no podía traerla nunca.
- **(2)** `name: z.string().trim().min(1)` rechaza el vacío. **Una vez puesto
  un nombre, no hay forma de sacarlo.** El error que devuelve es de Zod, en
  inglés, y no explica nada.
- **(3)** Un `placeholder="Vocero"` heredado del upstream, a la vista de los
  clientes.

## La decisión de producto

**La marca del PRODUCTO y la identidad de la CUENTA son dos cosas, y hoy están
pegadas.** Se separan:

| Dónde | Qué va | ¿Cambia por cliente? |
|---|---|---|
| Arriba, grande | **ChronosLead** | **Nunca** |
| Debajo (hoy «CRM · MULTICANAL») | logo chico del cliente + su nombre | Sí |
| El color | el acento del cliente: tiñe textura, botones y lo activo | Sí |
| La pestaña del navegador | el logo del cliente | Sí |

Por qué así:

- **ChronosLead siempre arriba.** Con marca blanca, el producto desaparece de
  la pantalla de nueve clientes todos los días. Es la marca del dueño.
- **El cliente abajo, con su logo.** Ve lo suyo cada vez que entra, sin tapar
  el producto. Y ese renglón hoy dice «CRM · MULTICANAL», que no le sirve a
  nadie: es el mejor lugar desocupado de la interfaz.
- **La identidad vive en el COLOR**, no en el logotipo. Es lo que hace que
  Castell se sienta Castell.
- **La pestaña resuelve el problema original** —saber en qué cuenta estás—
  mejor que cualquier texto: el dueño trabaja con veinte pestañas abiertas.

## La textura, teñida

`bg-light.jpg` es una foto **naranja**. Teñirla de azul por encima la ensucia:
lo naranja sigue debajo. Hace falta una versión **en gris** del mismo patrón,
y encima una capa del acento al 10-15%.

Así cualquier acento funciona —el azul de Castell, el naranja de ChronosLead,
el que venga— y la textura **deja de depender del nombre**. Es lo que pidió el
dueño con sus palabras: *«la misma imagen de fondo pero con un filtro clarito,
no un azul así pleno, muy cargado»*.

## Requisitos

- **FR-01** · El logotipo de ChronosLead se dibuja siempre, en toda cuenta.
- **FR-02** · El renglón de abajo muestra el logo y el nombre de la cuenta.
  Sin nombre cargado, el de la organización. **Nunca queda vacío.**
- **FR-03** · La textura se aplica en TODA cuenta, teñida con el acento. Ya no
  depende del nombre.
- **FR-04** · La textura se genera de una versión en gris + capa de acento.
- **FR-05** · **Nombre vacío = volver al valor por defecto**, no un error.
- **FR-06** · El texto sugerido del campo dice ChronosLead, no Vocero.
- **FR-07** · Los mensajes de error de esta pantalla se leen en español.
- **FR-08** · El logo subido se sigue usando de icono de pestaña.
- **FR-09** · Legible con cualquier acento, en tema claro y oscuro, incluidos
  los extremos: un acento casi negro y uno casi blanco.

## Criterios de aceptación

| # | Se verifica | Cómo |
|---|---|---|
| **AC-1** | Con un acento azul, la textura se ve teñida y legible | en vivo |
| **AC-2** | Cambiar de color y volver deja la pantalla como estaba | en vivo |
| **AC-3** | Vaciar el nombre vuelve al de la organización | E2E |
| **AC-4** | El renglón de la cuenta nunca queda vacío | unitario |
| **AC-5** | Un acento extremo no deja texto ilegible | en vivo, claro y oscuro |
| **AC-6** | El logotipo de ChronosLead está en toda cuenta | unitario |

## Fuera de alcance

- **La marca blanca completa** —que ChronosLead no aparezca— no se construye.
  Si algún cliente la pide, se decide ahí; hoy nadie la pidió y el dueño
  prefiere que su marca se vea.
- **Cargar los logos de los nueve clientes**: es trabajo de datos, no de
  código, y los pide el dueño.
