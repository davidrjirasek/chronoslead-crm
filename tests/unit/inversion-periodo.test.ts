import { describe, expect, it } from "vitest";

/**
 * 174 — Qué inversión cuenta para un periodo.
 *
 * La regla es el cruce de periodos, no la pertenencia: una pauta del 1 al 31
 * cuenta cuando se mira «los últimos 7 días» aunque no empiece ahí. Y una
 * pauta sin fecha de fin sigue corriendo, así que cruza con todo lo que venga
 * después de su comienzo.
 *
 * Importa porque de esto sale el número que el dueño va a mirar para decidir
 * dónde poner plata.
 */

/** La misma condición que aplica `invertidoEnPeriodo` en SQL. */
function cruza(
  fila: { startDay: string; endDay: string | null },
  desde: string,
  hasta: string
): boolean {
  return fila.startDay <= hasta && (fila.endDay === null || fila.endDay >= desde);
}

const diciembre = { startDay: "2026-12-01", endDay: "2026-12-31" };
const abierta = { startDay: "2026-12-01", endDay: null };

describe("qué inversión cuenta en un periodo", () => {
  it("la que lo contiene entero", () => {
    expect(cruza(diciembre, "2026-12-10", "2026-12-17")).toBe(true);
  });

  it("la que lo toca apenas, por cualquiera de las dos puntas", () => {
    expect(cruza(diciembre, "2026-12-31", "2027-01-15")).toBe(true);
    expect(cruza(diciembre, "2026-11-01", "2026-12-01")).toBe(true);
  });

  it("la anterior que ya terminó NO cuenta", () => {
    expect(cruza(diciembre, "2027-01-01", "2027-01-31")).toBe(false);
  });

  it("la posterior que todavía no empezó tampoco", () => {
    expect(cruza(diciembre, "2026-10-01", "2026-11-30")).toBe(false);
  });

  it("una pauta sin fin corre hacia adelante para siempre", () => {
    expect(cruza(abierta, "2027-06-01", "2027-06-30")).toBe(true);
  });

  it("pero una pauta sin fin tampoco cuenta ANTES de empezar", () => {
    expect(cruza(abierta, "2026-01-01", "2026-11-30")).toBe(false);
  });

  it("un periodo de un solo día funciona igual", () => {
    expect(cruza(diciembre, "2026-12-15", "2026-12-15")).toBe(true);
    expect(cruza(diciembre, "2027-02-15", "2027-02-15")).toBe(false);
  });
});
