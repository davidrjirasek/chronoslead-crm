/**
 * 166 — El catálogo de archivos que el negocio reparte.
 *
 * Alta, baja y listado de los archivos que una organización ofrece: su
 * catálogo, su brochure, su menú. Los bytes se guardan con el mismo mecanismo
 * que los adjuntos de conversación (`MEDIA_DIR` por organización); lo que esta
 * tabla agrega es el NOMBRE con el que la gente los pide.
 *
 * Todas las consultas pasan por `scoped()`: un archivo de otra organización no
 * se encuentra ni nombrándolo exacto. Esto no es una comodidad, es el
 * requisito central — esta superficie PUBLICA archivos.
 */
import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { newId } from "@/lib/db/ids";
import { scoped } from "@/lib/db/tenant";
import {
  deleteMediaFile,
  saveMediaFile,
  validateOutgoing,
} from "@/server/whatsapp/media";

export type ArchivoDelNegocio = {
  id: string;
  nombre: string;
  mimeType: string | null;
  fileName: string | null;
  fileSize: number | null;
  createdAt: Date;
};

/** Error de negocio con un mensaje que se le puede mostrar a quien sube. */
export class ArchivoError extends Error {
  code: "nombre_repetido" | "nombre_vacio" | "archivo_invalido";
  constructor(code: ArchivoError["code"], message: string) {
    super(message);
    this.name = "ArchivoError";
    this.code = code;
  }
}

/** Los archivos de ESTA organización, el más nuevo al final. */
export async function listarArchivos(
  organizationId: string
): Promise<ArchivoDelNegocio[]> {
  const filas = await getDb()
    .select({
      id: schema.archivoDelNegocio.id,
      nombre: schema.archivoDelNegocio.nombre,
      mimeType: schema.mediaAsset.mimeType,
      fileName: schema.mediaAsset.fileName,
      fileSize: schema.mediaAsset.fileSize,
      createdAt: schema.archivoDelNegocio.createdAt,
    })
    .from(schema.archivoDelNegocio)
    .innerJoin(
      schema.mediaAsset,
      eq(schema.mediaAsset.id, schema.archivoDelNegocio.mediaAssetId)
    )
    .where(
      scoped(schema.archivoDelNegocio.organizationId, organizationId)
    )
    .orderBy(asc(schema.archivoDelNegocio.createdAt));
  return filas;
}

/**
 * Guarda un archivo nuevo y lo deja disponible para el agente.
 *
 * El orden importa: primero se valida, después se escriben los bytes, y la
 * fila del catálogo va al final. Si el nombre está repetido, el índice único
 * lo rechaza y los bytes quedan huérfanos — por eso se limpian antes de
 * propagar el error.
 */
export async function crearArchivo(input: {
  organizationId: string;
  nombre: string;
  data: Buffer;
  mimeType: string;
  fileName?: string;
}): Promise<ArchivoDelNegocio> {
  const nombre = input.nombre.trim();
  if (!nombre) {
    throw new ArchivoError(
      "nombre_vacio",
      "Poné un nombre para el archivo: es el que va a usar el agente cuando alguien lo pida"
    );
  }

  // Mismo juez que el envío: si no se puede mandar, no tiene sentido guardarlo.
  validateOutgoing(input.mimeType, input.data.byteLength);

  const db = getDb();
  const assetId = newId("mediaAsset");
  const storagePath = await saveMediaFile(
    input.organizationId,
    assetId,
    input.data
  );

  try {
    await db.insert(schema.mediaAsset).values({
      id: assetId,
      organizationId: input.organizationId,
      kind: "document",
      mimeType: input.mimeType,
      fileName: input.fileName ?? nombre,
      fileSize: input.data.byteLength,
      storagePath,
      fetchStatus: "available",
    });

    const id = newId("archivoDelNegocio");
    await db.insert(schema.archivoDelNegocio).values({
      id,
      organizationId: input.organizationId,
      nombre,
      mediaAssetId: assetId,
    });

    return {
      id,
      nombre,
      mimeType: input.mimeType,
      fileName: input.fileName ?? nombre,
      fileSize: input.data.byteLength,
      createdAt: new Date(),
    };
  } catch (e) {
    // Los bytes ya están en disco: sin esto quedarían ocupando lugar sin que
    // nada los referencie, y nadie los volvería a encontrar para borrarlos.
    await deleteMediaFile(input.organizationId, assetId).catch(() => {});
    await db
      .delete(schema.mediaAsset)
      .where(
        scoped(
          schema.mediaAsset.organizationId,
          input.organizationId,
          eq(schema.mediaAsset.id, assetId)
        )
      )
      .catch(() => {});
    if (esNombreRepetido(e)) {
      throw new ArchivoError(
        "nombre_repetido",
        `Ya hay un archivo llamado «${nombre}». Dos archivos con el mismo nombre harían ambiguo el pedido: usá uno distinto`
      );
    }
    throw e;
  }
}

/**
 * Quita el archivo del catálogo Y borra sus bytes del disco.
 *
 * Las dos cosas, siempre: un archivo que desaparece del catálogo pero sigue
 * en el volumen es una fuga silenciosa — nadie lo ve, nadie lo busca, y ahí
 * queda.
 */
export async function borrarArchivo(
  organizationId: string,
  id: string
): Promise<boolean> {
  const db = getDb();
  const filas = await db
    .select({ assetId: schema.archivoDelNegocio.mediaAssetId })
    .from(schema.archivoDelNegocio)
    .where(
      scoped(
        schema.archivoDelNegocio.organizationId,
        organizationId,
        eq(schema.archivoDelNegocio.id, id)
      )
    )
    .limit(1);
  const fila = filas[0];
  if (!fila) return false;

  await db
    .delete(schema.archivoDelNegocio)
    .where(
      scoped(
        schema.archivoDelNegocio.organizationId,
        organizationId,
        eq(schema.archivoDelNegocio.id, id)
      )
    );
  await db
    .delete(schema.mediaAsset)
    .where(
      scoped(
        schema.mediaAsset.organizationId,
        organizationId,
        eq(schema.mediaAsset.id, fila.assetId)
      )
    );
  await deleteMediaFile(organizationId, fila.assetId).catch(() => {});
  return true;
}

/** Devuelve el asset de un archivo del catálogo, para poder enviarlo. */
export async function assetDeArchivo(
  organizationId: string,
  id: string
): Promise<{ assetId: string; mimeType: string | null; fileName: string | null } | null> {
  const filas = await getDb()
    .select({
      assetId: schema.mediaAsset.id,
      mimeType: schema.mediaAsset.mimeType,
      fileName: schema.mediaAsset.fileName,
    })
    .from(schema.archivoDelNegocio)
    .innerJoin(
      schema.mediaAsset,
      eq(schema.mediaAsset.id, schema.archivoDelNegocio.mediaAssetId)
    )
    .where(
      and(
        scoped(schema.archivoDelNegocio.organizationId, organizationId),
        eq(schema.archivoDelNegocio.id, id)
      )
    )
    .limit(1);
  return filas[0] ?? null;
}

/** El error que levanta Postgres cuando choca el índice único del nombre. */
function esNombreRepetido(e: unknown): boolean {
  const code = (e as { code?: string } | null)?.code;
  const msg = e instanceof Error ? e.message : "";
  return code === "23505" || /archivo_negocio_org_nombre_uq/.test(msg);
}
