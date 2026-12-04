import { describe, expect, it } from "vitest";
import { contenidoDeInstagram } from "@/server/instagram/ingest";
import type { ZernioEvent } from "@/server/zernio";

/**
 * 165 — Por Instagram todo entraba como texto, aunque fuera una foto.
 *
 * El 3-dic-2026, probando Blulory, la bandeja mostraba «text» como vista
 * previa de varios chats de Instagram y una burbuja vacía: eran fotos,
 * stickers o reacciones guardadas con `type: "text"` y sin texto. El agente
 * recibía un mensaje en blanco. Mismo mapeo que Messenger y WhatsApp.
 */
function evento(message: Record<string, unknown>): ZernioEvent {
  return {
    event: "message.received",
    account: { id: "6b117f8649e4def1d6b5eadb", platform: "instagram" },
    message: { id: "m1", direction: "incoming", sender: { id: "ig1" }, ...message },
  } as unknown as ZernioEvent;
}

describe("contenidoDeInstagram", () => {
  it("texto: entra como texto", () => {
    expect(contenidoDeInstagram(evento({ text: "La moto verde" }))).toEqual({
      type: "text",
      text: "La moto verde",
      adjunto: null,
    });
  });

  it("una foto sin texto entra como imagen, con su URL", () => {
    expect(
      contenidoDeInstagram(
        evento({ text: "", attachments: [{ type: "image", url: "https://cdn.zernio/f.jpg" }] })
      )
    ).toEqual({
      type: "image",
      text: null,
      adjunto: { kind: "image", url: "https://cdn.zernio/f.jpg" },
    });
  });

  it("un adjunto que no sabemos mostrar entra como unsupported, no como text", () => {
    const r = contenidoDeInstagram(
      evento({ attachments: [{ type: "story_mention", url: "https://cdn.zernio/s" }] })
    );
    expect(r?.type).toBe("unsupported");
    expect(r?.text).toBeNull();
  });

  it("ni texto ni adjunto: no hay nada que ingerir", () => {
    expect(contenidoDeInstagram(evento({ text: "" }))).toBeNull();
  });
});
