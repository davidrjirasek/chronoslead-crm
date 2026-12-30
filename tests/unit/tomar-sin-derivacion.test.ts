import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 180 — Tomar una conversación sin que nadie la haya derivado.
 *
 * Blulory, 30-dic-2026: los vendedores vigilan la bandeja e intervienen
 * aunque Blu no escale. Sin derivación no había botón «La tomo yo», y una
 * respuesta escrita desde el CRM no firmaba la conversación: no aparecía en
 * «Mías» ni en «Tomadas por» (178).
 */
const RAIZ = path.resolve(__dirname, "..", "..");
const leer = (p: string) => readFileSync(path.join(RAIZ, p), "utf8");

describe("180 · «La tomo yo» sin derivación", () => {
  const panel = leer("src/components/inbox/contact-panel.tsx");

  it("el bloque de quién se hizo cargo ya no depende de handoffAt", () => {
    expect(panel).not.toMatch(/\{\(conversation\.handoffAt \|\| conversation\.tomadaPor\) && \(/);
    expect(panel).toMatch(/Nadie la tomó todavía/);
  });

  it("con derivación sigue en rojo; sin ella, neutro", () => {
    expect(panel).toMatch(/conversation\.handoffAt\s*\?\s*"mt-3 rounded-md border border-danger-soft/);
    expect(panel).toMatch(/:\s*"mt-3 rounded-md border bg-subtle/);
  });
});

describe("180 · escribir desde el CRM la toma", () => {
  const ruta = leer("src/app/api/conversations/[id]/messages/route.ts");
  const tomar = leer("src/server/inbox/tomar.ts");

  it("la ruta de envío llama a tomarSiNadieLaTiene DESPUÉS de enviar", () => {
    const envio = ruta.indexOf("await sendText(");
    const toma = ruta.indexOf("await tomarSiNadieLaTiene(session.organizationId, id, session.userId)");
    expect(envio).toBeGreaterThan(-1);
    expect(toma).toBeGreaterThan(envio);
    expect(ruta.indexOf("return Response.json({ messageId")).toBeGreaterThan(toma);
  });

  it("no le quita la conversación a quien ya la tiene, y no puede hacer fallar el envío", () => {
    expect(tomar).toMatch(/if \(!actual \|\| actual\.conversation\.takenBy\) return false;/);
    expect(tomar).toMatch(/try \{[\s\S]*\} catch \(err\) \{[\s\S]*return false;/);
  });

  it("el nombre sale de la sesión, nunca del cliente: un solo helper compartido", () => {
    const conv = leer("src/app/api/conversations/[id]/route.ts");
    expect(conv).toMatch(/import \{ nombreDeUsuario \} from "@\/server\/inbox\/tomar"/);
    expect(conv).not.toMatch(/async function nombreDeUsuario/);
  });
});
