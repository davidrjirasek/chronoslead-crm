import { describe, expect, it } from "vitest";

/**
 * 174 — Qué cuenta como «cita sin desenlace».
 *
 * El 23-dic-2026 Cerritos tenía 34 citas en 30 días y 24 sin cerrar. La regla
 * de corte importa: una entrevista de 11:20 a 11:50 NO está pendiente a las
 * 11:30 —está ocurriendo— y marcarla como ausencia a esa hora sería mentir.
 * Por eso se mira el final, no el comienzo.
 */

/** La misma condición que aplica `listPendingOutcome` en SQL. */
function estaPendiente(
  cita: { scheduledAt: string; durationMinutes: number; status: string; kind: string; isTest: boolean },
  ahora: Date
): boolean {
  if (cita.kind !== "session") return false;
  if (cita.status !== "agendada") return false;
  if (cita.isTest) return false;
  const fin = Date.parse(cita.scheduledAt) + cita.durationMinutes * 60_000;
  return fin < ahora.getTime();
}

const base = {
  scheduledAt: "2026-12-23T14:20:00.000Z",
  durationMinutes: 30,
  status: "agendada",
  kind: "session",
  isTest: false,
};

describe("citas sin desenlace", () => {
  it("una entrevista que ya terminó y sigue en «agendada» está pendiente", () => {
    expect(estaPendiente(base, new Date("2026-12-23T15:00:00.000Z"))).toBe(true);
  });

  it("mientras está ocurriendo NO está pendiente", () => {
    // 14:30 cae dentro de la cita de 14:20 a 14:50.
    expect(estaPendiente(base, new Date("2026-12-23T14:30:00.000Z"))).toBe(false);
  });

  it("justo al terminar todavía no, un segundo después sí", () => {
    expect(estaPendiente(base, new Date("2026-12-23T14:50:00.000Z"))).toBe(false);
    expect(estaPendiente(base, new Date("2026-12-23T14:50:01.000Z"))).toBe(true);
  });

  it("una cita futura no está pendiente", () => {
    expect(estaPendiente(base, new Date("2026-12-23T10:00:00.000Z"))).toBe(false);
  });

  it("lo que ya tiene desenlace sale de la lista", () => {
    const ahora = new Date("2026-12-24T00:00:00.000Z");
    for (const status of ["realizada", "no_show", "cancelada"]) {
      expect(estaPendiente({ ...base, status }, ahora)).toBe(false);
    }
  });

  it("los bloqueos no son citas y las de prueba tampoco", () => {
    const ahora = new Date("2026-12-24T00:00:00.000Z");
    expect(estaPendiente({ ...base, kind: "block" }, ahora)).toBe(false);
    expect(estaPendiente({ ...base, isTest: true }, ahora)).toBe(false);
  });
});
