import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 179 — Marcar un trato como perdido DESDE LA BANDEJA pide el motivo.
 *
 * Lo detectaron los vendedores de Blulory el 28-dic-2026: en el panel de la
 * conversación tocaban «Perdido», el punto se marcaba y al segundo volvía
 * atrás, sin pregunta ni explicación. El servidor exige el motivo
 * (`loss_reason_required`) y el panel nunca lo pedía: solo el tablero lo
 * hacía. Había que ir al pipeline y buscar la tarjeta entre cientos.
 *
 * Se prueba sobre el fuente, como los tests vecinos de componentes: lo que
 * importa es que el panel pase por la MISMA puerta que el tablero.
 */
const RAIZ = path.resolve(__dirname, "..", "..");
const panel = readFileSync(
  path.join(RAIZ, "src", "components", "inbox", "contact-panel.tsx"),
  "utf8"
);

describe("179 · perdido desde la bandeja", () => {
  it("usa el mismo diálogo de motivo que el tablero", () => {
    expect(panel).toMatch(/import \{ LossReasonDialog \} from "@\/components\/pipeline\/loss-reason-dialog"/);
    expect(panel).toMatch(/<LossReasonDialog[\s\S]{0,400}onConfirm=\{\(reason, note\)/);
  });

  it("pregunta ANTES de mover: una etapa perdida sin motivo no llega al servidor", () => {
    const fn = panel.slice(panel.indexOf("async function moveToStage"), panel.indexOf("async function saveFicha"));
    const chequeo = fn.indexOf('destino?.kind === "lost" && !loss');
    const envio = fn.indexOf("fetch(`/api/pipeline/leads/");
    expect(chequeo).toBeGreaterThan(-1);
    expect(envio).toBeGreaterThan(chequeo);
    expect(fn).toMatch(/setPendingLoss\(\{ stageId \}\);\s*return;/);
  });

  it("y con motivo, lo manda con los nombres que espera la API", () => {
    expect(panel).toMatch(/lossReason: loss\.reason, lossNote: loss\.note/);
  });
});
