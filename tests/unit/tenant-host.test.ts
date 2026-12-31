import { describe, expect, it } from "vitest";
import {
  normalizarHost,
  resolveTenantFromHost,
  SLUGS_RESERVADOS,
} from "@/lib/tenant/host";

const PROD = "chronoslead.com";
const LOCAL = "lvh.me";

describe("normalizarHost", () => {
  it("baja a minúsculas y quita el punto final del FQDN", () => {
    expect(normalizarHost("DEMO.ChronosLead.com.")).toBe("demo.chronoslead.com");
  });

  it("quita el puerto", () => {
    expect(normalizarHost("demo.lvh.me:3000")).toBe("demo.lvh.me");
  });

  it("conserva el corchete de IPv6 sin confundir sus dos puntos con un puerto", () => {
    expect(normalizarHost("[::1]:3000")).toBe("[::1]");
  });

  it("devuelve cadena vacía para ausente", () => {
    expect(normalizarHost(null)).toBe("");
    expect(normalizarHost(undefined)).toBe("");
    expect(normalizarHost("")).toBe("");
  });
});

describe("resolveTenantFromHost — organizaciones", () => {
  it("resuelve el subdominio como slug de organización", () => {
    expect(resolveTenantFromHost("demo.chronoslead.com", PROD)).toEqual({
      kind: "tenant",
      slug: "demo",
    });
  });

  it("resuelve pese a mayúsculas y punto final", () => {
    expect(resolveTenantFromHost("DEMO.ChronosLead.com.", PROD)).toEqual({
      kind: "tenant",
      slug: "demo",
    });
  });

  it("resuelve en local, con puerto", () => {
    expect(resolveTenantFromHost("demo.lvh.me:3000", LOCAL)).toEqual({
      kind: "tenant",
      slug: "demo",
    });
  });

  it("acepta guiones interiores y dígitos", () => {
    expect(resolveTenantFromHost("castell-muebles2.chronoslead.com", PROD)).toEqual({
      kind: "tenant",
      slug: "castell-muebles2",
    });
  });

  it("no reserva `demo`: es el nombre natural de una organización de prueba", () => {
    expect(SLUGS_RESERVADOS.has("demo")).toBe(false);
  });
});

describe("resolveTenantFromHost — puertas de la plataforma", () => {
  it("el apex es la landing", () => {
    expect(resolveTenantFromHost(PROD, PROD)).toEqual({ kind: "landing" });
  });

  it("www es la landing, no una organización llamada www", () => {
    expect(resolveTenantFromHost("www.chronoslead.com", PROD)).toEqual({
      kind: "landing",
    });
  });

  it("admin y alta son puertas propias", () => {
    expect(resolveTenantFromHost("admin.chronoslead.com", PROD)).toEqual({
      kind: "admin",
    });
    expect(resolveTenantFromHost("alta.chronoslead.com", PROD)).toEqual({
      kind: "alta",
    });
  });
});

describe("resolveTenantFromHost — lo que NO puede caer en un tenant", () => {
  const desconocidos: Array<[string, string]> = [
    ["a.b.chronoslead.com", "más de un nivel"],
    ["api.chronoslead.com", "slug reservado"],
    ["cdn.chronoslead.com", "slug reservado"],
    ["-x.chronoslead.com", "guion al inicio"],
    ["x-.chronoslead.com", "guion al final"],
    ["a.chronoslead.com", "slug de un solo carácter"],
    ["chronoslead.com.evil.com", "dominio ajeno que contiene el base"],
    ["otro.com", "dominio ajeno"],
    ["evilchronoslead.com", "sufijo sin el punto separador"],
  ];

  for (const [host, motivo] of desconocidos) {
    it(`${host} → desconocido (${motivo})`, () => {
      expect(resolveTenantFromHost(host, PROD)).toEqual({ kind: "desconocido" });
    });
  }

  it("host ausente o base ausente → desconocido, nunca un tenant", () => {
    expect(resolveTenantFromHost(null, PROD)).toEqual({ kind: "desconocido" });
    expect(resolveTenantFromHost("demo.chronoslead.com", "")).toEqual({
      kind: "desconocido",
    });
  });
});

describe("125 — el subdominio del panel de despliegue", () => {
  it("«coolify» está reservado: ahí vive el panel, no un cliente", () => {
    // Coolify pasa a `coolify.chronoslead.com` con HTTPS, en vez del puerto
    // 8000 expuesto. Sin reservarlo, ese cliente se crearía bien y NUNCA
    // podría entrar: el proxy le da prioridad al panel y no hay error que lo
    // explique. Lo detectó una pregunta del dueño sobre por qué va ahí.
    expect(
      resolveTenantFromHost("coolify.chronoslead.com", "chronoslead.com").kind
    ).toBe("desconocido");
  });

  it("«onboarding» es su propia puerta, no un cliente", () => {
    // 127 — El formulario de puesta en marcha. Se eligió `onboarding` en vez
    // de `alta` porque `alta` YA es una puerta de la plataforma: el dueño
    // rechazó quemar un nombre que hace falta para otra cosa.
    expect(
      resolveTenantFromHost("onboarding.chronoslead.com", "chronoslead.com").kind
    ).toBe("onboarding");
    // Y que no se confunda con la otra puerta.
    expect(
      resolveTenantFromHost("alta.chronoslead.com", "chronoslead.com").kind
    ).toBe("alta");
    // Está además en la lista de reservados, como segunda cerradura: nadie
    // puede pedir ese identificador como slug.
    expect(SLUGS_RESERVADOS.has("onboarding")).toBe(true);
  });
});

describe("158 — un cliente con instancia propia", () => {
  it("«blulory» no es un cliente de ESTA instancia", () => {
    // Blulory corre en su propia aplicación, con su propia base y sin
    // `EDITION=cloud`: el CRM de un solo negocio. Comparte el dominio
    // —`blulory.chronoslead.com`— pero no la instancia, y el proxy enruta esa
    // dirección a la otra aplicación.
    //
    // Si alguien lo diera de alta acá, DOS aplicaciones reclamarían la misma
    // dirección y cuál contesta dependería del orden del proxy: un fallo que
    // no da error, solo atiende mal. Por eso se resuelve «desconocido».
    expect(
      resolveTenantFromHost("blulory.chronoslead.com", "chronoslead.com").kind
    ).toBe("desconocido");
    expect(SLUGS_RESERVADOS.has("blulory")).toBe(true);
  });

  it("«za-propiedades» y su agente tampoco: son ChronosLead Realty, otra aplicación", () => {
    // ZA Group Propiedades corre en la vertical inmobiliaria de Vocero, en su
    // propio proyecto de Coolify: el CRM en `za-propiedades.` y el agente Nea,
    // que recibe el webhook de Meta, en `agente-za-propiedades.`. Las dos
    // direcciones cuelgan de este dominio y el proxy las enruta allá.
    for (const slug of ["za-propiedades", "agente-za-propiedades"]) {
      expect(SLUGS_RESERVADOS.has(slug)).toBe(true);
      expect(
        resolveTenantFromHost(`${slug}.chronoslead.com`, "chronoslead.com").kind
      ).toBe("desconocido");
    }
    // Y «za-group», que SÍ es un cliente de esta instancia, sigue siendo válido.
    expect(resolveTenantFromHost("za-group.chronoslead.com", "chronoslead.com")).toEqual({
      kind: "tenant",
      slug: "za-group",
    });
  });

  it("reservarlo no se lleva puestos los nombres parecidos", () => {
    // La reserva es por nombre exacto: `blulory-motos` sigue siendo un slug
    // válido si algún día hace falta uno dentro de esta instancia.
    expect(
      resolveTenantFromHost("blulory-motos.chronoslead.com", "chronoslead.com")
    ).toEqual({ kind: "tenant", slug: "blulory-motos" });
  });
});
