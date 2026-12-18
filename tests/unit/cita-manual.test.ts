import { describe, expect, it } from "vitest";
import {
  agendaPorDefecto,
  cuerpoDeCita,
  hayQueElegirAgenda,
  telefonoEnDigitos,
} from "@/lib/bookings/cita-manual";

/**
 * 169 — Agendar una cita a mano.
 *
 * El caso que lo pidió: Samantha, de Colegio Cerritos, preguntó cómo carga una
 * cita que llegó por teléfono. No se podía — la pantalla solo dejaba bloquear
 * horarios.
 *
 * Lo que se prueba acá es la traducción de lo que escribe una persona al
 * cuerpo que entiende la API. El diálogo en sí se mira en vivo; esto cuida lo
 * que no se ve: que la hora sea la del negocio y no la del navegador de quien
 * carga, y que una cita sin contacto no llegue nunca al servidor.
 */

const ASUNCION = "America/Asuncion";

describe("cuerpoDeCita", () => {
  it("convierte día y hora del negocio a un instante UTC", () => {
    const r = cuerpoDeCita({
      contactId: "ct_1",
      day: "2026-12-22",
      time: "09:20",
      timezone: ASUNCION,
    });
    expect(r.ok).toBe(true);
    // Paraguay en diciembre está en UTC-3: 09:20 locales son 12:20 UTC.
    if (r.ok) expect(r.cuerpo.startUtc).toBe("2026-12-22T12:20:00.000Z");
  });

  it("la hora es la del NEGOCIO, no la de quien carga la cita", () => {
    // La misma pared, dos zonas: el instante tiene que cambiar con la zona del
    // negocio. Si esto se rompiera, una cita cargada desde otro país caería a
    // una hora en la que el colegio no atiende.
    const enAsuncion = cuerpoDeCita({
      contactId: "ct_1",
      day: "2026-12-22",
      time: "09:20",
      timezone: ASUNCION,
    });
    const enMexico = cuerpoDeCita({
      contactId: "ct_1",
      day: "2026-12-22",
      time: "09:20",
      timezone: "America/Mexico_City",
    });
    expect(enAsuncion.ok && enMexico.ok).toBe(true);
    if (enAsuncion.ok && enMexico.ok) {
      expect(enAsuncion.cuerpo.startUtc).not.toBe(enMexico.cuerpo.startUtc);
    }
  });

  it("sin contacto no arma nada", () => {
    const r = cuerpoDeCita({
      contactId: "   ",
      day: "2026-12-22",
      time: "09:20",
      timezone: ASUNCION,
    });
    expect(r).toEqual({ ok: false, motivo: "Elegí a quién le agendás la cita" });
  });

  it("una fecha imposible se rechaza con el motivo a la vista", () => {
    const r = cuerpoDeCita({
      contactId: "ct_1",
      day: "22/12/2026",
      time: "09:20",
      timezone: ASUNCION,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivo).toMatch(/no existen/i);
  });

  it("el recurso y las notas vacías viajan como null, no como cadena vacía", () => {
    const r = cuerpoDeCita({
      contactId: "ct_1",
      day: "2026-12-22",
      time: "09:20",
      timezone: ASUNCION,
      resourceId: "",
      notes: "   ",
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.cuerpo.resourceId).toBeNull();
      expect(r.cuerpo.notes).toBeNull();
    }
  });

  it("conserva el recurso y las notas cuando los hay", () => {
    const r = cuerpoDeCita({
      contactId: "ct_1",
      day: "2026-12-22",
      time: "09:20",
      timezone: ASUNCION,
      resourceId: "res_9",
      notes: "  Llamó por teléfono  ",
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.cuerpo.resourceId).toBe("res_9");
      expect(r.cuerpo.notes).toBe("Llamó por teléfono");
    }
  });
});

describe("en qué agenda va", () => {
  it("con una sola agenda no se pregunta", () => {
    expect(hayQueElegirAgenda([{ id: "res_1" }])).toBe(false);
    expect(hayQueElegirAgenda([])).toBe(false);
  });

  it("con dos o más, sí", () => {
    expect(hayQueElegirAgenda([{ id: "res_1" }, { id: "res_2" }])).toBe(true);
  });

  it("con un solo recurso la cita va ahí, no a la agenda única", () => {
    // Dejarla sin recurso la volvería «de todos» y el aviso no llegaría a
    // quien atiende: los destinatarios cuelgan del recurso.
    expect(agendaPorDefecto([{ id: "res_1" }], null)).toBe("res_1");
  });

  it("respeta el filtro que ya está mirando el operador", () => {
    expect(agendaPorDefecto([{ id: "res_1" }, { id: "res_2" }], "res_2")).toBe("res_2");
  });

  it("sin recursos no propone ninguno", () => {
    expect(agendaPorDefecto([], null)).toBeNull();
  });
});

describe("telefonoEnDigitos", () => {
  it("limpia el + y los espacios con los que la gente escribe un número", () => {
    // Pasó al probarlo en vivo: con «+595 981 777666» el alta de contactos
    // respondía «Teléfono en dígitos, con código de país», que es un mensaje
    // del validador y no algo que quien carga una cita tenga que descifrar.
    expect(telefonoEnDigitos("+595 981 777666")).toBe("595981777666");
    expect(telefonoEnDigitos("(0981) 777-666")).toBe("0981777666");
  });

  it("deja vacío lo que no tiene ningún dígito, para que el alta lo rechace", () => {
    expect(telefonoEnDigitos("  no sé  ")).toBe("");
  });
});
