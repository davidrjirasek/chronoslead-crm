/**
 * Resolución del tenant a partir del Host (spec 101, paso 1 de la skill
 * `saas-multitenant`).
 *
 * Pura a propósito: sin base de datos, sin sesión y sin `headers()`. Todo el
 * aislamiento cuelga de esta función, así que tiene que poder probarse de
 * forma exhaustiva sin levantar nada.
 */

/**
 * Etiquetas que la plataforma se reserva. Si un cliente registrara `api` o
 * `alta` se quedaría con una puerta de la plataforma, y quitársela después es
 * romperle su CRM.
 *
 * `demo` NO está aquí: es el nombre natural de una organización de prueba.
 */
export const SLUGS_RESERVADOS = new Set([
  "www",
  "admin",
  "alta",
  "api",
  "app",
  "mail",
  "smtp",
  "imap",
  "static",
  "assets",
  "cdn",
  "status",
  "soporte",
  "cuentas",
  "ayuda",
  "blog",
  "docs",
  "panel",
  /**
   * 125 — El panel de despliegue vive en `coolify.chronoslead.com` (HTTPS por
   * Cloudflare, en vez del puerto 8000 expuesto). Sin reservarlo, un cliente
   * podría darse de alta con ese identificador: el proxy le daría prioridad al
   * panel y ese cliente NUNCA podría entrar a su CRM, sin un error que lo
   * explique. Lo detectó una pregunta del dueño sobre por qué va en un
   * subdominio.
   */
  "coolify",
  /**
   * 127 — El formulario de onboarding vive en `onboarding.chronoslead.com`.
   * Mismo riesgo que `coolify`: un cliente con ese identificador quedaría
   * detrás del formulario y nunca podría entrar a su CRM. Lo señaló el dueño
   * al elegir el subdominio, descartando `alta` —que ya es una puerta de la
   * plataforma— justamente por no querer quemar nombres que harán falta.
   */
  "onboarding",
  /**
   * 158 — Blulory NO vive en esta instancia.
   *
   * Es el primer cliente con instancia propia: misma máquina y mismo código,
   * pero otra aplicación, otra base y sin `EDITION=cloud`, o sea el CRM de un
   * solo negocio. Su dirección es `blulory.chronoslead.com` —subdominio de
   * este dominio, aplicación distinta—, y el proxy la enruta allá.
   *
   * Por eso hay que reservarlo acá: si alguien diera de alta un cliente con
   * este identificador, DOS aplicaciones reclamarían la misma dirección y
   * cuál contesta dependería del orden del proxy. Un fallo que no da error,
   * solo atiende mal. Mismo motivo que `coolify` y `onboarding`.
   */
  "blulory",
  /**
   * ZA Group Propiedades tampoco vive acá: es ChronosLead Realty, otro
   * producto (la vertical inmobiliaria de Vocero, CRM 1.5 + agente Nea) en su
   * propio proyecto de Coolify. Son DOS direcciones bajo este dominio: el CRM
   * en `za-propiedades.chronoslead.com` y el agente, que recibe el webhook de
   * Meta, en `agente-za-propiedades.chronoslead.com`. Mismo motivo que
   * «blulory»: si alguien diera de alta un cliente con uno de esos nombres,
   * dos aplicaciones reclamarían la misma dirección.
   */
  "za-propiedades",
  "agente-za-propiedades",
]);

/**
 * 3-30 caracteres, minúsculas, dígitos y guiones; sin guion al inicio ni al final.
 *
 * La skill trae `^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])?$`, que contradice su propio
 * comentario: acepta slugs de UN carácter y rechaza los de dos. Aquí se exige el
 * rango que la skill promete — con 3 mínimo, `a.chronoslead.com` no es de nadie.
 */
const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;

export type TenantHost =
  | { kind: "cuentas" }
  | { kind: "tenant"; slug: string }
  | { kind: "landing" }
  | { kind: "admin" }
  | { kind: "alta" }
  | { kind: "onboarding" }
  | { kind: "desconocido" };

/**
 * Minúsculas, sin puerto y sin el punto final del FQDN.
 *
 * El punto final importa: `demo.chronoslead.com.` es un nombre válido en DNS y
 * sin normalizarlo un cliente real vería «esta instancia no existe».
 */
export function normalizarHost(host?: string | null): string {
  if (!host) return "";
  let h = host.trim().toLowerCase();
  if (h.startsWith("[")) {
    const cierre = h.indexOf("]");
    h = cierre === -1 ? h : h.slice(0, cierre + 1);
  } else {
    const i = h.lastIndexOf(":");
    if (i !== -1) h = h.slice(0, i);
  }
  return h.endsWith(".") ? h.slice(0, -1) : h;
}

/**
 * `baseDomain` entra como parámetro para que las pruebas cubran producción
 * (`chronoslead.com`) y local (`lvh.me`) sin tocar variables de entorno.
 */
export function resolveTenantFromHost(
  host: string | null | undefined,
  baseDomain: string
): TenantHost {
  const h = normalizarHost(host);
  const base = normalizarHost(baseDomain);
  if (!h || !base) return { kind: "desconocido" };
  if (h === base) return { kind: "landing" };
  if (!h.endsWith(`.${base}`)) return { kind: "desconocido" };

  const etiqueta = h.slice(0, h.length - base.length - 1);
  // Aceptar `a.b.dominio` dejaría que un host inventado cayera en un tenant real.
  if (etiqueta.includes(".")) return { kind: "desconocido" };
  if (etiqueta === "www") return { kind: "landing" };
  if (etiqueta === "admin") return { kind: "admin" };
  if (etiqueta === "alta") return { kind: "alta" };
  // 127 — El formulario de puesta en marcha. Va ANTES del filtro de reservados
  // por el mismo motivo que `alta`: está en esa lista como segunda cerradura,
  // y si solo estuviera ahí el host caería en «no existe» en vez de servir el
  // formulario.
  if (etiqueta === "onboarding") return { kind: "onboarding" };
  /**
   * 138 — El lanzador. Va ANTES del filtro de reservados, por el mismo motivo
   * que `alta` y `onboarding`: está en esa lista como segunda cerradura, y si
   * solo estuviera ahí el host caería en «no existe» en vez de servir la
   * página.
   *
   * Existe porque nadie puede recordar la dirección de cada cliente. Con nueve
   * ya molesta; con cincuenta es imposible. Muestra SOLO las organizaciones de
   * quien entró, así que un desconocido no ve la cartera.
   */
  if (etiqueta === "cuentas") return { kind: "cuentas" };
  if (!SLUG_VALIDO.test(etiqueta) || SLUGS_RESERVADOS.has(etiqueta)) {
    return { kind: "desconocido" };
  }
  return { kind: "tenant", slug: etiqueta };
}
