import { describe, expect, it } from "vitest";
import { dayLabelOfDateInTz } from "@/lib/time/slots";

/**
 * 172 — El día como sujeto de una frase.
 *
 * En la prueba en vivo del 23-dic salió «El mañana jueves, 24 de diciembre ya
 * está completo»: la plantilla le pegaba «El» a una etiqueta que ya empezaba
 * con «mañana». Lo lee una familia, así que cuenta.
 */

const ASUNCION = "America/Asuncion";
const HOY = new Date("2026-12-23T15:00:00.000Z");

/** La misma regla que aplica `comoSujeto` en el motor. */
const sujeto = (dateIso: string) => {
  const etiqueta = dayLabelOfDateInTz(dateIso, ASUNCION, HOY);
  const propio = /^(hoy|mañana|ayer)\b/i.test(etiqueta);
  const frase = propio ? etiqueta : `el ${etiqueta}`;
  return frase.charAt(0).toUpperCase() + frase.slice(1);
};

describe("el día como sujeto", () => {
  it("«mañana» no lleva artículo", () => {
    expect(sujeto("2026-12-24")).toMatch(/^Mañana jueves/);
    expect(sujeto("2026-12-24")).not.toMatch(/El mañana/);
  });

  it("«hoy» tampoco", () => {
    expect(sujeto("2026-12-23")).toMatch(/^Hoy miércoles/);
  });

  it("un día cualquiera sí lleva artículo", () => {
    expect(sujeto("2026-12-29")).toMatch(/^El martes/);
  });

  it("siempre arranca en mayúscula, porque abre la frase", () => {
    for (const d of ["2026-12-23", "2026-12-24", "2026-12-29", "2027-01-05"]) {
      expect(sujeto(d)[0]).toBe(sujeto(d)[0]!.toUpperCase());
    }
  });
});
