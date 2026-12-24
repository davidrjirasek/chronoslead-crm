import { describe, expect, it } from "vitest";

/**
 * 174 — Cuándo se puede afirmar un retorno y cuándo no.
 *
 * La regla que el dueño pidió al revés: no es «mostrá el número», es «no
 * muestres un número que no se puede sostener». Con ese dato se decide dónde
 * poner plata, así que media verdad no es media ayuda.
 */

/** La misma decisión que toma `salesBlock`. */
function retorno(d: {
  invertidoCents: number;
  cargas: number;
  enOtraMoneda: number;
  ganadoCents: number;
  ventasSinMonto: number;
}) {
  const falta: string[] = [];
  if (d.cargas === 0) falta.push("inversion");
  if (d.ventasSinMonto > 0) falta.push("montos");
  if (d.enOtraMoneda > 0) falta.push("moneda");
  return {
    falta,
    veces:
      falta.length === 0 && d.invertidoCents > 0
        ? d.ganadoCents / d.invertidoCents
        : null,
  };
}

const completo = {
  invertidoCents: 100_000_000,
  cargas: 1,
  enOtraMoneda: 0,
  ganadoCents: 1_400_000_000,
  ventasSinMonto: 0,
};

describe("el retorno", () => {
  it("se calcula cuando no falta nada", () => {
    const r = retorno(completo);
    expect(r.veces).toBe(14);
    expect(r.falta).toEqual([]);
  });

  it("sin inversión cargada NO se inventa", () => {
    const r = retorno({ ...completo, cargas: 0, invertidoCents: 0 });
    expect(r.veces).toBeNull();
    expect(r.falta).toContain("inversion");
  });

  it("con ventas sin monto tampoco: saldría corto y nadie lo notaría", () => {
    const r = retorno({ ...completo, ventasSinMonto: 3 });
    expect(r.veces).toBeNull();
    expect(r.falta).toContain("montos");
  });

  it("con inversión en otra moneda tampoco: sumarlas sería mentir", () => {
    const r = retorno({ ...completo, enOtraMoneda: 1 });
    expect(r.veces).toBeNull();
    expect(r.falta).toContain("moneda");
  });

  it("acumula TODO lo que falta, no solo lo primero", () => {
    const r = retorno({ ...completo, cargas: 0, ventasSinMonto: 2, enOtraMoneda: 1 });
    expect(r.falta).toEqual(["inversion", "montos", "moneda"]);
  });

  it("inversión cargada en cero no divide por cero", () => {
    const r = retorno({ ...completo, invertidoCents: 0, cargas: 1 });
    expect(r.veces).toBeNull();
  });

  it("ganar menos de lo invertido se muestra igual: es la verdad", () => {
    const r = retorno({ ...completo, ganadoCents: 50_000_000 });
    expect(r.veces).toBe(0.5);
  });
});
