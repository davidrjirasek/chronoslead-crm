import { describe, expect, it } from "vitest";
import { agentActionSchema, degradeAction } from "@/server/ai/actions";
import { buildAgentSystemPrompt } from "@/server/ai/prompts";

/**
 * 166 — La acción de enviar archivos: cuándo EXISTE y cuándo no.
 *
 * Lo que se protege acá es que una organización sin archivos cargados no
 * pueda prometer un envío. Si el modelo no sabe que la acción existe, no la
 * puede ofrecer — y eso vale más que cualquier instrucción pidiéndole que no
 * prometa.
 */

const PERFIL = {
  id: "agp_1",
  organizationId: "org_1",
  enabled: true,
  name: "Asistente",
  tone: null,
  instructions: null,
  escalationRules: null,
  greeting: null,
  createdAt: new Date(),
  updatedAt: new Date(),
} as never;

const ETAPAS = [
  { name: "Nuevo", kind: "open" as const },
  { name: "Interesado", kind: "open" as const },
  { name: "Cliente", kind: "won" as const },
  { name: "Perdido", kind: "lost" as const },
];

function prompt(archivos?: string[]): string {
  return buildAgentSystemPrompt({
    profile: PERFIL,
    kb: [],
    stages: ETAPAS,
    ...(archivos ? { archivos } : {}),
  });
}

describe("el prompt solo habla de archivos cuando los hay", () => {
  it("sin archivos cargados no menciona la acción ni una vez", () => {
    const p = prompt();
    expect(p).not.toContain("enviar_archivo");
    expect(p).not.toContain("Archivos que podés enviar");
  });

  it("con archivos, lista los nombres y pide el nombre EXACTO", () => {
    const p = prompt(["Catálogo 2027", "Brochure de admisiones"]);
    expect(p).toContain("enviar_archivo");
    expect(p).toContain("· Catálogo 2027");
    expect(p).toContain("· Brochure de admisiones");
    expect(p).toMatch(/nombre EXACTO/);
  });

  it("los nombres van LIMPIOS: nada pegado que el modelo pueda copiar", () => {
    // La lección de «Matriculado (ganado)»: lo que se le muestra es lo que
    // devuelve. Ni peso, ni tipo, ni aclaraciones entre paréntesis.
    const p = prompt(["Catálogo 2027"]);
    const linea = p.split("\n").find((l) => l.includes("· Catálogo 2027"));
    expect(linea).toBe("· Catálogo 2027");
  });

  it("le enseña a preguntar ante dos archivos parecidos, no a elegir", () => {
    const p = prompt(["Catálogo 2027", "Catálogo 2027 mayorista"]);
    expect(p).toMatch(/MÁS DE UNO[\s\S]*NO elijas[\s\S]*preguntá/i);
  });

  it("le prohíbe inventar nombres o mandar uno parecido", () => {
    const p = prompt(["Catálogo 2027"]);
    expect(p).toMatch(/NO inventes nombres ni mandes uno parecido/i);
  });
});

describe("el esquema del turno", () => {
  const accion = {
    action: "enviar_archivo",
    nombre: "Catálogo 2027",
    reply: "Acá va",
  };

  it("acepta la acción cuando la organización tiene archivos", () => {
    const r = agentActionSchema(false, false, true).safeParse(accion);
    expect(r.success).toBe(true);
  });

  it("la RECHAZA cuando no hay archivos cargados", () => {
    const r = agentActionSchema(false, false, false).safeParse(accion);
    expect(r.success).toBe(false);
  });

  it("convive con agenda y consulta sin perder las otras acciones", () => {
    const esquema = agentActionSchema(true, true, true);
    expect(esquema.safeParse(accion).success).toBe(true);
    expect(
      esquema.safeParse({ action: "reply", text: "hola" }).success
    ).toBe(true);
    expect(
      esquema.safeParse({ action: "offer_slots", reply: "te paso horarios" })
        .success
    ).toBe(true);
  });
});

describe("degradar cuando no se puede enviar", () => {
  it("con reply, el cliente recibe ese texto igual", () => {
    const d = degradeAction({
      action: "enviar_archivo",
      nombre: "Lista interna",
      reply: "Te paso lo que tengo",
    });
    expect(d).toEqual({ action: "reply", text: "Te paso lo que tengo" });
  });

  it("sin reply, no se manda nada — nunca un archivo cualquiera", () => {
    const d = degradeAction({
      action: "enviar_archivo",
      nombre: "Lista interna",
    });
    expect(d).toEqual({ action: "none" });
  });
});
