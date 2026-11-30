import { describe, expect, it } from "vitest";
import { whatsappText } from "@/lib/social-text";
import { bloqueDeAnuncio, buildAgentSystemPrompt } from "@/server/ai/prompts";
import { normalizeZernioWhatsappInbound } from "@/server/whatsapp/zernio-ingest";

/**
 * 158 — Tres fallos vistos el mismo día en la bandeja de Colegio Cerritos.
 */

const perfil = {
  name: "Asesor",
  tone: null,
  instructions: null,
  escalationRules: null,
  greeting: null,
} as never;
const base = { profile: perfil, kb: [], stages: [{ name: "Nuevo" }] };

/**
 * A un padre le llegó literalmente `**Colonia General de Verano**`. WhatsApp
 * no dibuja el doble asterisco de Markdown: dibuja el simple. Y el canal no
 * tocaba el texto porque su formato no era `plain`.
 */
describe("el texto de la IA para WhatsApp", () => {
  it("la negrita de Markdown pasa a la de WhatsApp", () => {
    expect(whatsappText("**Colonia de Vacaciones**")).toBe(
      "*Colonia de Vacaciones*"
    );
  });

  it("lo que ya venía en formato de WhatsApp no se toca", () => {
    expect(whatsappText("*negrita* y _cursiva_")).toBe("*negrita* y _cursiva_");
  });

  it("aplicarlo dos veces da lo mismo que una", () => {
    const una = whatsappText("**hola** mundo");
    expect(whatsappText(una)).toBe(una);
  });

  it("el subrayado doble y el tachado también", () => {
    expect(whatsappText("__ojo__")).toBe("_ojo_");
    expect(whatsappText("~~antes~~")).toBe("~antes~");
  });

  it("los encabezados se quedan sin almohadillas", () => {
    expect(whatsappText("## Aranceles 2027")).toBe("Aranceles 2027");
  });

  it("las listas quedan con viñeta", () => {
    expect(whatsappText("- uno\n- dos")).toBe("• uno\n• dos");
  });

  it("un enlace de Markdown se abre: el cliente tiene que poder tocarlo", () => {
    expect(whatsappText("[la web](https://cerritos.edu.py)")).toBe(
      "la web: https://cerritos.edu.py"
    );
  });

  it("los guiones bajos de una dirección NO son cursivas", () => {
    const url = "https://cerritos.edu.py/plan_full_2027";
    expect(whatsappText(url)).toBe(url);
  });

  it("una multiplicación no es formato", () => {
    expect(whatsappText("son 2 * 3 * 4 cuotas")).toBe("son 2 * 3 * 4 cuotas");
  });
});

/**
 * Una clienta llegó por el anuncio de la Escuela de Patinaje y escribió
 * «Costo», a secas. El agente preguntó por nivel inicial, primaria o
 * bachillerato: el anuncio estaba guardado y nunca le llegaba.
 */
describe("el anuncio por el que llegó", () => {
  it("el titular viaja tal cual", () => {
    const b = bloqueDeAnuncio("¡No hace falta ser alumno! Escuela de Patinaje Artístico");
    expect(b).toContain("Escuela de Patinaje Artístico");
  });

  it("y le dice qué hacer con una pregunta suelta, que es el caso real", () => {
    const b = bloqueDeAnuncio("Escuela de Patinaje");
    expect(b).toContain("«costo»");
    expect(b).toContain("sin hacerle elegir");
  });

  /**
   * 159 — La invariante que sostiene la caché. El prompt del sistema se cobra
   * a una décima parte solo si es IDÉNTICO entre conversaciones; el anuncio
   * cambia de persona a persona. Si alguien lo vuelve a meter ahí dentro, la
   * caché deja de acertar y nadie se entera: la cuenta llega a fin de mes.
   */
  it("el anuncio NO está en el prompt del sistema: ahí rompería la caché", () => {
    const p = buildAgentSystemPrompt(base);
    expect(p).not.toContain("LLEGÓ POR UN ANUNCIO");
  });
});

/**
 * Zernio manda `[Unsupported message]` COMO TEXTO para los tipos que no sabe
 * traducir. El agente lo leyó como si lo hubiera escrito la clienta y contestó
 * que no pudo abrir «el archivo». No había ningún archivo.
 */
describe("el marcador de Zernio", () => {
  const evento = (mensaje: Record<string, unknown>) => ({
    event: "message.received",
    account: { id: "665f1c2e8b3a4d0012345678", platform: "whatsapp" },
    message: {
      id: "665f0009",
      conversationId: "664a0009",
      direction: "incoming",
      sender: { id: "595981111111", phoneNumber: "595981111111", name: "Ana" },
      sentAt: "2026-11-28T18:11:00.000Z",
      ...mensaje,
    },
  });

  it("no entra como texto del cliente", () => {
    const [evt] = normalizeZernioWhatsappInbound(
      evento({ text: "[Unsupported message]" })
    );
    expect(evt?.type).toBe("unsupported");
    expect(evt?.text).toBeNull();
  });

  it("sin corchetes y en cualquier caja, igual", () => {
    expect(
      normalizeZernioWhatsappInbound(evento({ text: "Unsupported Message" }))[0]
        ?.type
    ).toBe("unsupported");
  });

  it("un mensaje que HABLA de eso sigue siendo texto del cliente", () => {
    // El cliente puede escribir la frase dentro de una oración. Solo cuenta
    // cuando el mensaje entero es el marcador.
    const [evt] = normalizeZernioWhatsappInbound(
      evento({ text: "me sale unsupported message cuando te escribo" })
    );
    expect(evt?.type).toBe("text");
    expect(evt?.text).toContain("unsupported");
  });

  it("un texto normal no se toca", () => {
    const [evt] = normalizeZernioWhatsappInbound(evento({ text: "Hola" }));
    expect(evt?.type).toBe("text");
    expect(evt?.text).toBe("Hola");
  });
});
