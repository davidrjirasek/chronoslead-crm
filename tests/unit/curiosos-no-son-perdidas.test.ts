import { describe, expect, it } from "vitest";
import { clasificarCierres, motivosDePerdida, type Desenlace } from "@/server/analytics/sales";

/**
 * 175 — Un curioso no es una pérdida.
 *
 * Lo planteó el dueño el 24-dic: «si es porque nunca contestó, en perdido va
 * a inflar el número. No es un perdido porque no le gustó la oferta, sino
 * probablemente un curioso más».
 *
 * Lo que de verdad se protege acá no es el conteo de perdidos: es la TASA DE
 * CIERRE, que es ganados ÷ (ganados + perdidos). En Cerritos hay 635 que
 * escribieron una vez desde un anuncio y nunca volvieron; metidos ahí, la
 * tasa pasa de 100 % a 0,2 % por gente que nunca estuvo en juego.
 */

const MXN = "MXN";
const lead = (
  leadId: string,
  kind: Desenlace["kind"],
  lossReason: Desenlace["lossReason"] = null,
  amountCents: number | null = null
): Desenlace => ({ leadId, kind, lossReason, amountCents, currency: amountCents ? MXN : null });

describe("clasificarCierres", () => {
  it("separa a los «nunca contestó» de las pérdidas reales", () => {
    const r = clasificarCierres(
      [
        lead("a", "won", null, 1_000_00),
        lead("b", "lost", "precio"),
        lead("c", "lost", "nunca_contesto"),
        lead("d", "lost", "nunca_contesto"),
      ],
      MXN
    );
    expect(r.won).toEqual(["a"]);
    expect(r.lost).toEqual(["b"]);
    expect(r.descartados).toEqual(["c", "d"]);
  });

  it("la tasa de cierre no se hunde con los curiosos", () => {
    // El caso real de Cerritos, en chico: 1 ganado, 0 pérdidas reales y
    // muchos que nunca contestaron.
    const curiosos = Array.from({ length: 635 }, (_, i) =>
      lead(`c${i}`, "lost", "nunca_contesto")
    );
    const r = clasificarCierres([lead("a", "won"), ...curiosos], MXN);
    const tasa = r.won.length / (r.won.length + r.lost.length);
    expect(tasa).toBe(1);
    expect(r.descartados).toHaveLength(635);
  });

  it("una pérdida sin motivo registrado SÍ cuenta como pérdida", () => {
    // No se asume que un trato sin motivo sea un curioso: eso escondería
    // pérdidas reales que alguien no se tomó el trabajo de explicar.
    const r = clasificarCierres([lead("x", "lost", null)], MXN);
    expect(r.lost).toEqual(["x"]);
    expect(r.descartados).toEqual([]);
  });

  it("lo ganado no se toca", () => {
    const r = clasificarCierres(
      [lead("a", "won", null, 500_00), lead("b", "lost", "nunca_contesto")],
      MXN
    );
    expect(r.wonCents).toBe(500_00);
    expect(r.wonWithAmount).toBe(1);
  });
});

describe("el informe de motivos", () => {
  it("no lista «nunca contestó»: taparía a los motivos que informan", () => {
    const filas = motivosDePerdida([
      lead("a", "lost", "precio"),
      lead("b", "lost", "eligio_otro"),
      ...Array.from({ length: 100 }, (_, i) => lead(`c${i}`, "lost", "nunca_contesto")),
    ]);
    expect(filas.map((f) => f.reason).sort()).toEqual(["eligio_otro", "precio"]);
  });

  it("sigue mostrando los que no tienen motivo", () => {
    const filas = motivosDePerdida([lead("a", "lost", null)]);
    expect(filas[0]?.reason).toBe("sin_registro");
  });
});
