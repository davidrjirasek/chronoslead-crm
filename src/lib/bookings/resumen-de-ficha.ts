/**
 * 171 — El resumen de una línea que viaja en el aviso de cita.
 *
 * El caso que lo pidió, en palabras de quien atiende: «te viene para la
 * entrevista y vos no sabés todavía ni qué grado es, ni su nombre completo, ni
 * el nombre del niño, porque te pone *Yoli*. Y tenés que entrar a la
 * plataforma, ir a leer todo el chat».
 *
 * **Por qué una línea y no un listado bonito.** El aviso es una plantilla de
 * WhatsApp, y Meta **rechaza** un valor de variable que traiga saltos de
 * línea, tabulaciones o varios espacios seguidos. Un resumen con viñetas no
 * llega: se cae el envío entero y el equipo se queda sin aviso. Por eso va en
 * una línea, con « · » entre campos.
 */

/** Lo que Meta no acepta dentro del valor de una variable. */
const PROHIBIDO = /[\n\r\t]+| {3,}/g;

/** Tope por campo: alguien pega un párrafo en «plan» y el aviso se vuelve ilegible. */
const MAX_VALOR = 60;

/** Tope del resumen entero, para no pasarnos del largo de la plantilla. */
const MAX_RESUMEN = 450;

export type CampoEsperado = {
  /** La clave en la ficha del contacto. */
  clave: string;
  /** Cómo se lee en el aviso: «Alumno», «Grado». */
  etiqueta: string;
};

export function limpiarValor(bruto: unknown): string {
  if (typeof bruto === "number" || typeof bruto === "boolean") return String(bruto);
  if (typeof bruto !== "string") return "";
  const plano = bruto.replace(PROHIBIDO, " ").trim();
  if (plano.length <= MAX_VALOR) return plano;
  return plano.slice(0, MAX_VALOR - 1).trimEnd() + "…";
}

/**
 * Arma el resumen con los campos que ESE negocio espera.
 *
 * Lo que falta se nombra —«Grado: no lo indicó»— en vez de desaparecer. Quien
 * lee el aviso tiene que poder distinguir «no lo preguntamos» de «no lo
 * sabemos»: si el dato falta, puede pedirlo antes de que la familia llegue.
 * Ese es el pedido textual del cliente, no una floritura.
 *
 * Sin campos esperados no hay resumen: un negocio que no configuró nada
 * recibe el aviso de siempre, sin un hueco raro al final.
 */
export function resumenDeFicha(
  ficha: Record<string, unknown> | null | undefined,
  esperados: readonly CampoEsperado[]
): string {
  if (esperados.length === 0) return "";
  const partes: string[] = [];
  for (const campo of esperados) {
    const valor = limpiarValor(ficha?.[campo.clave]);
    partes.push(`${campo.etiqueta}: ${valor || "no lo indicó"}`);
  }
  const linea = partes.join(" · ");
  return linea.length <= MAX_RESUMEN ? linea : linea.slice(0, MAX_RESUMEN - 1).trimEnd() + "…";
}

/**
 * ¿Sirve para mandarse en una plantilla de Meta?
 *
 * Se comprueba antes de enviar, no después: un valor con un salto de línea no
 * produce un aviso feo, produce **ningún aviso**.
 */
export function esValorDePlantilla(valor: string): boolean {
  return valor.length > 0 && !/[\n\r\t]/.test(valor) && !/ {4,}/.test(valor);
}

/**
 * Lee los campos esperados de la columna `jsonb`, que es `unknown` de verdad:
 * lo escribió una versión anterior o una mano. Lo que no sirve se descarta en
 * silencio, igual que los avisos de un recurso.
 */
export function camposEsperados(bruto: unknown): CampoEsperado[] {
  if (!Array.isArray(bruto)) return [];
  const out: CampoEsperado[] = [];
  for (const raw of bruto) {
    if (!raw || typeof raw !== "object") continue;
    const o = raw as Record<string, unknown>;
    const clave = typeof o.clave === "string" ? o.clave.trim() : "";
    if (!clave) continue;
    const etiqueta = typeof o.etiqueta === "string" ? o.etiqueta.trim() : "";
    out.push({ clave, etiqueta: etiqueta || clave });
  }
  return out;
}
