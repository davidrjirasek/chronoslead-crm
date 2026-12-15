/**
 * 167 — La regla de precio de Blulory, en un solo lugar.
 *
 * El Excel trae el precio base en dólares. Lo que se le dice al cliente sale
 * de: sumar los gastos administrativos (hoy 40 US$), multiplicar por la
 * cotización que fija la administración cada lunes, y redondear HACIA ARRIBA
 * a los 100.000 guaraníes. Ejemplo del dueño (3-dic-2026): 4.865.000 →
 * 4.900.000. Es la misma regla para todos los productos.
 */

export const REDONDEO_GS = 100_000;

export function precioEnGuaranies(usd: number, cotizacion: number, gastosUsd: number): number {
  const bruto = (usd + gastosUsd) * cotizacion;
  return Math.ceil(bruto / REDONDEO_GS) * REDONDEO_GS;
}

/** `4900000` → `Gs 4.900.000`. */
export function formatoGs(n: number): string {
  return `Gs ${n.toLocaleString("de-DE")}`;
}

/** `1350` → `US$ 1.350`. */
export function formatoUsd(n: number): string {
  return `US$ ${n.toLocaleString("de-DE")}`;
}
