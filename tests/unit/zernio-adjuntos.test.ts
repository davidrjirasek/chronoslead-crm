import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * 166 — El puente que permite mandar adjuntos por un número de Zernio.
 *
 * Zernio no acepta bytes en el envío: quiere una URL pública. Son DOS pasos
 * —subir y después mandar la URL— y lo que se prueba acá es justamente que no
 * se saltee ninguno, y que el archivo viaje con nombre: sin él, a quien lo
 * recibe le llega algo que no sabe qué es.
 */

const llamadas: { path: string; body: unknown }[] = [];
let respuestaPresign: unknown = {
  uploadUrl: "https://subida.ejemplo/abc?firma=1",
  publicUrl: "https://media.zernio.com/temp/abc.pdf",
};

vi.mock("@/server/zernio/index", () => ({
  ZERNIO_BASE: "https://zernio.test/api/v1",
  zernioFetch: vi.fn(async (path: string, opts: { body?: unknown }) => {
    llamadas.push({ path, body: opts.body });
    if (path === "/media/presign") return respuestaPresign;
    return { data: { messageId: "wamid.PRUEBA" } };
  }),
  sendZernioMessage: vi.fn(),
}));

const { sendZernioWhatsappMedia } = await import(
  "@/server/whatsapp/zernio-send"
);

const fetchOriginal = globalThis.fetch;
const puts: { url: string; tipo: string | undefined }[] = [];

beforeEach(() => {
  llamadas.length = 0;
  puts.length = 0;
  respuestaPresign = {
    uploadUrl: "https://subida.ejemplo/abc?firma=1",
    publicUrl: "https://media.zernio.com/temp/abc.pdf",
  };
  globalThis.fetch = vi.fn(async (url: unknown, init?: RequestInit) => {
    puts.push({
      url: String(url),
      tipo: (init?.headers as Record<string, string> | undefined)?.[
        "Content-Type"
      ],
    });
    return new Response(null, { status: 200 });
  }) as unknown as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = fetchOriginal;
});

const CREDENCIALES = {
  organizationId: "org_a",
  token: "zer_llave",
  accountRef: "acc_1",
} as never;

const PDF = {
  data: Buffer.from("%PDF-1.4"),
  mimeType: "application/pdf",
  fileName: "Catálogo 2027.pdf",
};

describe("sendZernioWhatsappMedia", () => {
  it("sube el archivo y recién después manda la URL, no los bytes", async () => {
    const res = await sendZernioWhatsappMedia({
      credentials: CREDENCIALES,
      threadRef: "conv_zernio_1",
      file: PDF,
      caption: "Acá va el catálogo",
    });

    expect(res.platformMessageId).toBe("wamid.PRUEBA");

    // 1) Pidió permiso de subida con el nombre y el tipo correctos.
    expect(llamadas[0]?.path).toBe("/media/presign");
    expect(llamadas[0]?.body).toMatchObject({
      filename: "Catálogo 2027.pdf",
      contentType: "application/pdf",
    });

    // 2) Escribió los bytes en la URL firmada.
    expect(puts[0]?.url).toBe("https://subida.ejemplo/abc?firma=1");
    expect(puts[0]?.tipo).toBe("application/pdf");

    // 3) Y el envío lleva la URL pública, con el texto como pie del adjunto.
    expect(llamadas[1]?.path).toBe(
      "/inbox/conversations/conv_zernio_1/messages"
    );
    expect(llamadas[1]?.body).toMatchObject({
      accountId: "acc_1",
      attachmentUrl: "https://media.zernio.com/temp/abc.pdf",
      message: "Acá va el catálogo",
    });
  });

  it("manda el NOMBRE del archivo: sin él WhatsApp muestra «Sin título»", async () => {
    // Pasó en el primer envío real: el PDF llegó como «Sin título», aunque la
    // URL terminaba en el nombre correcto. El nombre viaja en el cuerpo.
    await sendZernioWhatsappMedia({
      credentials: CREDENCIALES,
      threadRef: "conv_zernio_1",
      file: PDF,
    });
    expect(llamadas[1]?.body).toMatchObject({
      attachmentType: "file",
      attachmentName: "Catálogo 2027.pdf",
    });
  });

  it("una imagen va como imagen, no como adjunto genérico", async () => {
    await sendZernioWhatsappMedia({
      credentials: CREDENCIALES,
      threadRef: "conv_zernio_1",
      file: { data: Buffer.from("x"), mimeType: "image/jpeg", fileName: "foto.jpg" },
    });
    expect(llamadas[1]?.body).toMatchObject({ attachmentType: "image" });
  });

  it("le pone un nombre al archivo aunque no venga, para que no llegue anónimo", async () => {
    await sendZernioWhatsappMedia({
      credentials: CREDENCIALES,
      threadRef: "conv_zernio_1",
      file: { data: Buffer.from("x"), mimeType: "application/pdf" },
    });
    expect(llamadas[0]?.body).toMatchObject({ filename: "archivo" });
  });

  it("sin hilo de Zernio no inventa a dónde mandarlo", async () => {
    await expect(
      sendZernioWhatsappMedia({
        credentials: CREDENCIALES,
        threadRef: null,
        file: PDF,
      })
    ).rejects.toThrow(/hilo en Zernio/i);
    expect(llamadas).toHaveLength(0);
  });

  it("si Zernio no devuelve URL de subida, falla ANTES de mandar nada", async () => {
    respuestaPresign = { data: {} };
    await expect(
      sendZernioWhatsappMedia({
        credentials: CREDENCIALES,
        threadRef: "conv_zernio_1",
        file: PDF,
      })
    ).rejects.toThrow(/URL para subir/i);
    // Lo que importa: no quedó un mensaje enviado sin su archivo.
    expect(llamadas.filter((l) => l.path.includes("/messages"))).toHaveLength(0);
  });
});
