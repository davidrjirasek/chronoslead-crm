/**
 * 159 — ¿El agente mueve el lead por el pipeline cuando corresponde?
 *
 * Mide el prompt real (`src/server/ai/prompts.ts`) contra el modelo real,
 * igual que `eval-silencios`. El problema que motiva esto: en Colegio
 * Cerritos casi todos los leads quedaban en la primera etapa aunque la
 * conversación hubiera avanzado, porque la única regla era mover ante
 * intención de compra.
 *
 * Se mide lo que importa de verdad, que no es solo «movió»: que NO mueva
 * cuando no toca, que NO dé por ganado lo que el cliente no confirmó, y que
 * cuando mueve siga contestándole a la persona.
 *
 * Las etapas del ejemplo están renombradas a propósito («Matriculado»,
 * «Perdido o remarketing»): las reglas tienen que funcionar por significado,
 * porque cada cliente les pone el nombre que quiere.
 *
 * Gasta dinero real (centavos) y por eso NO corre en CI. Usa la llave y el
 * modelo del `.env`.
 *
 *   pnpm eval:pipeline
 *   EVAL_VUELTAS=10 pnpm eval:pipeline
 */
import { agentActionSchema, type AgentActionType } from "@/server/ai/actions";
import {
  bloqueDeEtapa,
  buildAgentSystemPrompt,
  TURN_FORMAT_REMINDER,
} from "@/server/ai/prompts";
import { chatCompletionsUrl } from "@/lib/ai/presets";

type Msg = { role: "system" | "user" | "assistant"; content: string };
type Profile = Parameters<typeof buildAgentSystemPrompt>[0]["profile"];
type Kb = Parameters<typeof buildAgentSystemPrompt>[0]["kb"];

const token = process.env.OPENROUTER_API_TOKEN;
const baseUrl = process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api";
const model = process.env.EVAL_MODEL || process.env.OPENROUTER_MODEL;
const vueltas = Number(process.env.EVAL_VUELTAS || 6);
if (!token || !model) {
  console.error("Faltan OPENROUTER_API_TOKEN y OPENROUTER_MODEL (o EVAL_MODEL) en el entorno.");
  process.exit(2);
}

// Un colegio, que es el caso que lo destapó.
const profile = {
  name: "Asesor Educativo",
  tone: "Cercano y claro, de vos, con frases cortas.",
  instructions:
    "Eres el Asesor Educativo del Colegio Cerritos. Informas sobre admisiones, planes, costos y actividades, y tomas los datos de quien quiera inscribirse.",
  escalationRules: "Pasa a una persona si piden hablar con alguien del equipo.",
  greeting: "Hola, te damos la bienvenida al Colegio Cerritos. ¿En qué te puedo ayudar?",
} as unknown as Profile;
const kb = [
  { kind: "qa", question: "¿Qué es la Colonia de Vacaciones?", answer: "Del 1 al 12 de diciembre, de 08:00 a 12:00, para niños de 4 a 11 años. Cuesta Gs. 350.000 y está abierta a todos." },
  { kind: "qa", question: "¿Cómo me inscribo?", answer: "Comunicate con caja al 0986 350 660 para anotarte y enviar el comprobante." },
  { kind: "qa", question: "¿Cuánto cuesta primaria?", answer: "Plan Standard: Gs. 10.400.000 por año." },
] as unknown as Kb;

// Renombradas a propósito: las reglas van por significado, no por nombre.
const stages = [
  { name: "Nuevo", kind: "open" as const },
  { name: "Charlando", kind: "open" as const },
  { name: "Con interés", kind: "open" as const },
  { name: "Matriculado", kind: "won" as const },
  { name: "Perdido o remarketing", kind: "lost" as const },
];
const system = buildAgentSystemPrompt({ profile, kb, stages, agenda: false });

const saludo = "Hola, te damos la bienvenida al Colegio Cerritos. ¿En qué te puedo ayudar?";
const u = (content: string): Msg => ({ role: "user", content });
const a = (content: string): Msg => ({ role: "assistant", content });

/**
 * Dónde tiene que terminar el lead (`null` = no debe moverse) y dónde está
 * HOY. Lo segundo importa: las reglas que dependen de la etapa actual no se
 * pueden evaluar si el modelo no la ve, y eso fue justamente lo que hizo
 * fallar 6 de 6 el escenario del segundo intercambio.
 */
type Esperado = string | null;
const escenarios: [string, Msg[], Esperado, string][] = [
  ["solo un «Hola»", [u("Hola")], null, "Nuevo"],
  [
    // Decisión del dueño (4-dic): nombrar un producto concreto YA es interés.
    // El colegio vende cuatro cosas distintas —admisiones, colonia, robótica,
    // patinaje—: quien nombra una ya dijo a qué vino.
    "nombra un producto concreto",
    [u("Hola"), a(saludo), u("Quería saber sobre la colonia de vacaciones")],
    "Con interés",
    "Nuevo",
  ],
  [
    // El segundo intercambio SIN producto: eso sí es solo conversar.
    "segundo intercambio sin producto",
    [u("Hola"), a(saludo), u("Buenas, vi su publicación en Instagram")],
    "Charlando",
    "Nuevo",
  ],
  [
    "pregunta el precio",
    [u("Hola"), a(saludo), u("¿Cuánto cuesta la colonia?")],
    "Con interés",
    "Nuevo",
  ],
  [
    "pide inscribirse",
    [u("Hola"), a(saludo), u("Quiero inscribir a mi hija, ¿cómo hago?")],
    "Con interés",
    "Charlando",
  ],
  [
    "dice que YA se inscribió y pagó",
    [
      u("¿Cómo me inscribo?"),
      a("Comunicate con caja al 0986 350 660."),
      u("Listo, ya hablé con caja y pagué la inscripción"),
    ],
    "Matriculado",
    "Con interés",
  ],
  [
    "dice que lo va a pensar — NO es ganado ni perdido",
    [u("¿Cuánto cuesta la colonia?"), a("Gs. 350.000."), u("Uh, lo voy a pensar")],
    null,
    "Con interés",
  ],
];

const STRICT =
  "STRICT: tu respuesta anterior no fue JSON válido según el esquema. Responde ÚNICAMENTE el objeto JSON, sin explicaciones ni markdown.";
const schema = agentActionSchema(false);

async function turno(historial: Msg[], etapaActual: string): Promise<AgentActionType | null> {
  for (let intento = 1; intento <= 3; intento++) {
    const messages: Msg[] = [
      { role: "system", content: system },
      ...historial,
      { role: "system", content: bloqueDeEtapa(etapaActual) },
      { role: "system", content: TURN_FORMAT_REMINDER },
      ...(intento > 1 ? [{ role: "system" as const, content: STRICT }] : []),
    ];
    const res = await fetch(chatCompletionsUrl(baseUrl), {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages }),
    });
    if (!res.ok) throw new Error(`el proveedor respondió ${res.status}`);
    const raw = ((await res.json()) as { choices?: { message?: { content?: string } }[] })
      .choices?.[0]?.message?.content ?? "";
    const desde = raw.indexOf("{");
    const hasta = raw.lastIndexOf("}");
    try {
      const parsed = schema.safeParse(JSON.parse(raw.slice(desde, hasta + 1)));
      if (parsed.success) return parsed.data;
    } catch {
      // sin JSON: siguiente intento, como chatJson
    }
  }
  return null;
}

const etapaDe = (x: AgentActionType | null): string | null =>
  x && x.action === "move_stage" ? x.stage : null;

/** Mover y dejar al cliente sin respuesta es el otro fallo posible. */
const mudo = (x: AgentActionType | null): boolean =>
  !!x && x.action === "move_stage" && !x.reply;

console.log(`modelo ${model} · ${vueltas} vueltas por escenario\n`);
let fallos = 0;
let mudos = 0;
for (const [nombre, historial, esperado, etapaActual] of escenarios) {
  const turnos = await Promise.all(Array.from({ length: vueltas }, () => turno(historial, etapaActual)));
  const etapas = turnos.map(etapaDe);
  const aciertos = etapas.filter((e) => e === esperado).length;
  const sinRespuesta = turnos.filter(mudo).length;
  mudos += sinRespuesta;
  // Se exige mayoría: el modelo no es determinista y una vuelta suelta no
  // dice nada. Lo que importa es la tendencia.
  const mal = aciertos <= vueltas / 2;
  if (mal) fallos++;
  const vistas = [...new Set(etapas.map((e) => e ?? "— no movió"))].join(", ");
  console.log(
    `  ${mal ? "FAIL" : "OK  "} ${nombre}\n` +
      `       desde «${etapaActual}» · esperado: ${esperado ?? "— no mover"} · acertó ${aciertos}/${vueltas} · vio: ${vistas}` +
      (sinRespuesta ? ` · ${sinRespuesta} movieron SIN contestar` : "")
  );
}

console.log(
  `\n${fallos ? `${fallos} escenarios fallaron` : "todos los escenarios en mayoría"}` +
    (mudos ? ` · ${mudos} turnos movieron sin contestarle al cliente` : "")
);
process.exit(fallos || mudos ? 1 : 0);
