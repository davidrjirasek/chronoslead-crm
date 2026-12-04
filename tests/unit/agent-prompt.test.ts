import { describe, expect, it } from "vitest";
import { buildAgentSystemPrompt, TURN_FORMAT_REMINDER } from "@/server/ai/prompts";
import { aiMockCompletion } from "@/server/dev/ai-mock";
import { agentActionSchema, resolveStage } from "@/server/ai/actions";
import { esRetroceso } from "@/server/ai/pipeline";

/**
 * 029 — El agente no se queda callado ante un saludo. Lo que el modelo hace
 * con el prompt se mide contra el modelo real en `scripts/eval-silencios.mjs`;
 * aquí se fija que el prompt diga lo que esa medición necesita.
 */

type Profile = Parameters<typeof buildAgentSystemPrompt>[0]["profile"];
const profile = {
  name: "Sofía",
  tone: null,
  instructions: null,
  escalationRules: null,
  greeting: null,
} as unknown as Profile;

const prompt = (agenda: boolean) =>
  buildAgentSystemPrompt({ profile, kb: [], stages: [{ name: "Nuevo" }], agenda });

describe.each([false, true])("prompt del agente (agenda %s)", (agenda) => {
  const p = prompt(agenda);
  const linea = (accion: string) =>
    p.split("\n").find((l) => l.startsWith(`- {"action":"${accion}"`)) ?? "";

  it("callar solo cuando el cliente cierra", () => {
    expect(linea("none")).toMatch(/SOLO cuando el último mensaje del cliente cierra/);
    expect(linea("none")).not.toBe('- {"action":"none"} — no responder nada.');
  });

  it("un saludo, un mensaje raro o una prueba se contestan", () => {
    expect(p).toMatch(/Todo mensaje del cliente que no sea un cierre recibe respuesta/);
    expect(p).toMatch(/Nunca supongas que es una prueba/);
  });

  it("la nota y el cambio de etapa no sustituyen la respuesta", () => {
    expect(linea("update_lead")).toMatch(/si el cliente espera respuesta, incluye reply/);
    expect(linea("move_stage")).toMatch(/si el cliente espera respuesta, incluye reply/);
  });
});

describe("recordatorio de formato al final del turno", () => {
  it("pide el JSON de una acción", () => {
    expect(TURN_FORMAT_REMINDER).toMatch(/UN objeto JSON de acción/);
  });

  it("el ai-mock sigue contestando con él al final", () => {
    const raw = aiMockCompletion([
      { role: "system", content: prompt(false) },
      { role: "user", content: "Hola prueba 1" },
      { role: "system", content: TURN_FORMAT_REMINDER },
    ]);
    expect(agentActionSchema(false).safeParse(JSON.parse(raw)).success).toBe(true);
  });
});

/**
 * 159 — Las reglas de pipeline.
 *
 * Antes había UNA: mover a interesados ante intención de compra. Medido en
 * Colegio Cerritos, casi todos los leads se quedaban en la primera etapa
 * aunque la conversación hubiera avanzado. El agente hacía lo que se le
 * pedía; faltaba pedirle el resto.
 *
 * Lo que se fija acá es que el prompt DIGA lo acordado con el dueño. Que el
 * modelo lo obedezca se mide aparte, en el Laboratorio.
 */
describe("159 — el prompt mueve el pipeline", () => {
  const etapas = [
    { name: "Nuevo", kind: "open" as const },
    { name: "En conversación", kind: "open" as const },
    { name: "Interesado", kind: "open" as const },
    { name: "Matriculado", kind: "won" as const },
    { name: "Perdido o remarketing", kind: "lost" as const },
  ];
  const p = buildAgentSystemPrompt({
    profile,
    kb: [],
    stages: etapas,
    agenda: false,
  });

  it("los nombres van LIMPIOS y el tipo en línea aparte", () => {
    // Medido contra glm-5.3-flash: con «Matriculado (ganado)» pegado, el
    // modelo devolvía esa etiqueta entera como nombre y el movimiento se
    // descartaba — 0 de 6 llegaban a ganado. El nombre tiene que verse tal
    // cual hay que devolverlo.
    expect(p).not.toContain("Matriculado (ganado)");
    expect(p).not.toContain("Perdido o remarketing (perdido)");
    expect(p).toContain("La etapa de GANADO es exactamente: Matriculado");
    expect(p).toContain("La etapa de PERDIDO es exactamente: Perdido o remarketing");
    expect(p).toMatch(/nombre EXACTO de la etapa, sin agregarle nada/);
  });

  it("segundo intercambio → conversación en curso", () => {
    expect(p).toMatch(/Segundo intercambio con sentido/);
  });

  it("precio, requisitos o cómo inscribirse → interés", () => {
    expect(p).toMatch(/Nombra un producto o servicio concreto/);
    expect(p).toMatch(/precio, requisitos o cómo inscribirse/);
  });

  it("a ganado solo con confirmación del cliente", () => {
    // La REGLA, no la línea que dice cuál es la etapa de ganado: desde que
    // el tipo va en su propia línea, «GANADO» aparece en las dos.
    const regla =
      p.split("\n").find((l) => l.startsWith("- A la etapa de GANADO")) ?? "";
    expect(regla).toMatch(/CONFIRMA/);
    expect(regla).toMatch(/preguntale antes/);
  });

  it("a perdido NUNCA por su cuenta", () => {
    expect(p).toMatch(/A la etapa de PERDIDO nunca por tu cuenta/);
  });

  it("solo avanza, nunca retrocede", () => {
    expect(p).toMatch(/solo se AVANZA, nunca se retrocede/);
  });

  it("mover y contestar no son excluyentes", () => {
    // Si tuviera que elegir, elegiría contestar y el lead no se movería: el
    // problema original visto desde otro ángulo.
    expect(p).toMatch(/`move_stage` CON `reply`/);
  });
});

/**
 * 159 — El candado de retroceso, en el código y no solo en el prompt.
 *
 * El prompt pide no retroceder; esto lo garantiza. Un turno raro que mandara
 * a «conversación» a alguien que ya estaba en «interesado» lo escondería del
 * vendedor, y ese daño no se nota hasta que se perdió la venta.
 */
describe("159 — no se retrocede un lead", () => {
  const etapas = [
    { id: "s1" }, // Nuevo
    { id: "s2" }, // En conversación
    { id: "s3" }, // Interesado
    { id: "s4" }, // Ganado
  ];

  it("avanzar se permite", () => {
    expect(esRetroceso("s1", "s2", etapas)).toBe(false);
    expect(esRetroceso("s1", "s4", etapas)).toBe(false);
  });

  it("retroceder se bloquea", () => {
    expect(esRetroceso("s3", "s2", etapas)).toBe(true);
    expect(esRetroceso("s4", "s1", etapas)).toBe(true);
  });

  it("quedarse en la misma no es retroceso", () => {
    expect(esRetroceso("s2", "s2", etapas)).toBe(false);
  });

  it("sin etapa actual se deja pasar", () => {
    // Un lead recién creado: moverlo es exactamente lo que queremos.
    expect(esRetroceso(null, "s2", etapas)).toBe(false);
  });

  it("si una etapa ya no existe, se deja pasar", () => {
    // La borraron mientras tanto. Sin con qué comparar, avanzar es mejor que
    // quedarse quieto.
    expect(esRetroceso("borrada", "s2", etapas)).toBe(false);
    expect(esRetroceso("s3", "borrada", etapas)).toBe(false);
  });
});

/**
 * 159 — La puerta tolera una coletilla. Descartar un cierre por un paréntesis
 * es el peor cambio posible por el detalle más chico.
 */
describe("159 — resolver el nombre de etapa que devuelve el modelo", () => {
  const etapas = [
    { id: "s1", name: "Nuevo" },
    { id: "s4", name: "Matriculado" },
  ];

  it("exacto y en minúsculas, como siempre", () => {
    expect(resolveStage("Matriculado", etapas)?.id).toBe("s4");
    expect(resolveStage("  matriculado ", etapas)?.id).toBe("s4");
  });

  it("con la coletilla del tipo pegada, igual resuelve", () => {
    // Lo que devolvía glm-5.3-flash, 6 de 6.
    expect(resolveStage("Matriculado (ganado)", etapas)?.id).toBe("s4");
  });

  it("una etapa que no existe sigue sin resolver", () => {
    expect(resolveStage("Inventada", etapas)).toBeNull();
    expect(resolveStage("(ganado)", etapas)).toBeNull();
  });

  it("no recorta de más: una etapa con paréntesis propio resuelve primero", () => {
    const conParentesis = [{ id: "s9", name: "Cerrado (final)" }];
    expect(resolveStage("Cerrado (final)", conParentesis)?.id).toBe("s9");
  });
});
