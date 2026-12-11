import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * 166 — El catálogo de archivos del negocio.
 *
 * Lo que se prueba acá es lo que el código decide, no lo que decide Postgres:
 * el índice único se verificó contra la base real al aplicar la migración.
 * Acá importa que un choque de nombre se traduzca a un mensaje que explique
 * el problema, y sobre todo QUE NO QUEDEN BYTES HUÉRFANOS cuando algo falla.
 */

const guardados: string[] = [];
const borrados: string[] = [];
let fallaElInsertDelCatalogo: { code?: string } | null = null;
let filaExistente: { assetId: string }[] = [];
const borradosEnBase: string[] = [];

vi.mock("@/server/whatsapp/media", async (original) => {
  const real = await original<typeof import("@/server/whatsapp/media")>();
  return {
    ...real,
    saveMediaFile: vi.fn(async (org: string, asset: string) => {
      guardados.push(asset);
      return `${org}/${asset}`;
    }),
    deleteMediaFile: vi.fn(async (_org: string, asset: string) => {
      borrados.push(asset);
    }),
  };
});

vi.mock("@/lib/db", () => {
  const tabla = (nombre: string) => ({ __tabla: nombre });
  return {
    schema: {
      archivoDelNegocio: {
        ...tabla("archivo_del_negocio"),
        organizationId: { __col: "organization_id" },
        id: { __col: "id" },
        nombre: { __col: "nombre" },
        mediaAssetId: { __col: "media_asset_id" },
        createdAt: { __col: "created_at" },
      },
      mediaAsset: {
        ...tabla("media_asset"),
        organizationId: { __col: "organization_id" },
        id: { __col: "id" },
        mimeType: { __col: "mime_type" },
        fileName: { __col: "file_name" },
        fileSize: { __col: "file_size" },
      },
    },
    getDb: () => ({
      insert: (t: { __tabla: string }) => ({
        values: async () => {
          if (t.__tabla === "archivo_del_negocio" && fallaElInsertDelCatalogo) {
            throw Object.assign(
              new Error("duplicate key value violates unique constraint"),
              fallaElInsertDelCatalogo
            );
          }
        },
      }),
      select: () => ({
        from: () => ({
          innerJoin: () => ({
            where: () => ({
              orderBy: async () => [],
              limit: async () => filaExistente,
            }),
          }),
          where: () => ({
            limit: async () => filaExistente,
          }),
        }),
      }),
      delete: (t: { __tabla: string }) => ({
        where: Object.assign(
          async () => {
            borradosEnBase.push(t.__tabla);
          },
          { catch: async () => undefined }
        ),
      }),
    }),
  };
});

const { borrarArchivo, crearArchivo, ArchivoError } = await import(
  "@/server/archivos/catalogo"
);

beforeEach(() => {
  guardados.length = 0;
  borrados.length = 0;
  borradosEnBase.length = 0;
  fallaElInsertDelCatalogo = null;
  filaExistente = [];
});

const PDF = {
  organizationId: "org_a",
  nombre: "Catálogo 2027",
  data: Buffer.from("%PDF-1.4 contenido"),
  mimeType: "application/pdf",
};

describe("crearArchivo", () => {
  it("rechaza un nombre vacío, porque es con el que el agente lo busca", async () => {
    await expect(crearArchivo({ ...PDF, nombre: "   " })).rejects.toThrow(
      ArchivoError
    );
    expect(guardados).toHaveLength(0);
  });

  it("rechaza un tipo que WhatsApp no enviaría, antes de escribir nada", async () => {
    await expect(
      crearArchivo({ ...PDF, mimeType: "text/html" })
    ).rejects.toThrow(/HTML/i);
    expect(guardados).toHaveLength(0);
  });

  it("guarda los bytes y la fila cuando todo va bien", async () => {
    const archivo = await crearArchivo(PDF);
    expect(archivo.nombre).toBe("Catálogo 2027");
    expect(guardados).toHaveLength(1);
    expect(borrados).toHaveLength(0);
  });

  it("ante un nombre repetido avisa qué pasó y NO deja bytes huérfanos", async () => {
    fallaElInsertDelCatalogo = { code: "23505" };
    const error = await crearArchivo(PDF).catch((e) => e);
    expect(error).toBeInstanceOf(ArchivoError);
    expect((error as InstanceType<typeof ArchivoError>).code).toBe(
      "nombre_repetido"
    );
    expect((error as Error).message).toMatch(/Catálogo 2027/);
    // Lo que importa: los bytes que ya se habían escrito se limpiaron.
    expect(borrados).toEqual(guardados);
  });
});

describe("borrarArchivo", () => {
  it("borra la fila Y los bytes: dejarlos en el volumen es una fuga silenciosa", async () => {
    filaExistente = [{ assetId: "ma_uno" }];
    const ok = await borrarArchivo("org_a", "arc_uno");
    expect(ok).toBe(true);
    expect(borrados).toEqual(["ma_uno"]);
    expect(borradosEnBase).toEqual(["archivo_del_negocio", "media_asset"]);
  });

  it("devuelve false si el archivo no es de esta organización, sin borrar nada", async () => {
    filaExistente = [];
    const ok = await borrarArchivo("org_b", "arc_de_otro");
    expect(ok).toBe(false);
    expect(borrados).toHaveLength(0);
    expect(borradosEnBase).toHaveLength(0);
  });
});
