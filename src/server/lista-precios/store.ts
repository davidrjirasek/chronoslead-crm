/**
 * 167 — Lo que la pantalla de Lista de precios guarda y lee.
 *
 * Tres hechos, en una sola transacción cada vez que se aplica algo: la carga
 * queda en el historial (con el Excel en disco y el texto exacto generado),
 * las entradas de conocimiento anteriores se reemplazan por las nuevas, y la
 * organización recuerda cuál es la carga vigente y qué entradas son suyas.
 * Si algo falla a mitad, no queda ni la carga sin texto ni el agente con dos
 * listas a la vez.
 *
 * Todas las consultas pasan por `scoped()`: la lista de una organización no
 * se ve, no se descarga ni se recalcula desde otra.
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { newId } from "@/lib/db/ids";
import { scoped } from "@/lib/db/tenant";
import { deleteMediaFile, readMediaFile, saveMediaFile } from "@/server/whatsapp/media";
import { filasDeBlulory, FormatoError } from "./blulory";
import { generarBloques, type Bloque } from "./bloques";
import { diferencias, type Diferencias } from "./diff";
import { agruparModelos, type Modelo } from "./modelos";
import { leerPrimeraHoja, XlsxError } from "./xlsx";

/** Tamaño máximo del Excel. Las listas reales pesan ~20 KB. */
export const MAX_EXCEL_BYTES = 5 * 1024 * 1024;
/** Lo que el dueño fijó el 3-dic-2026; la pantalla lo trae precargado. */
export const GASTOS_SUGERIDOS_USD = 40;

export type ParametrosDeCarga = {
  cotizacion: number;
  gastosUsd: number;
  /** YYYY-MM-DD, la fecha desde la que rige. */
  vigenteDesde: string;
};

export type Actor = { userId: string | null; etiqueta: string };

export type ResumenDeCambios = {
  total: number;
  altas: string[];
  bajas: string[];
  cambios: Diferencias["cambios"];
};

export type CargaResumen = {
  id: string;
  tipo: "excel" | "recalculo";
  fileName: string | null;
  fileSize: number | null;
  tieneExcel: boolean;
  vigenteDesde: string;
  cotizacion: number;
  gastosUsd: number;
  modelos: number;
  resumen: ResumenDeCambios;
  cargadoPor: string;
  createdAt: Date;
};

export type CargaDetalle = CargaResumen & { bloques: Bloque[] };

export type EstadoListaPrecios = {
  vigente: CargaResumen | null;
  gastosSugeridos: number;
  /** Las entradas de conocimiento que hoy son de la lista. */
  kbEntryIds: string[];
};

export type Previsualizacion = {
  diferencias: Diferencias;
  bloques: Bloque[];
  modelos: number;
  etiquetaVigencia: string;
};

export class ListaPreciosError extends Error {
  constructor(
    public readonly code: "archivo_invalido" | "formato" | "sin_vigente" | "demasiado_grande",
    message: string
  ) {
    super(message);
    this.name = "ListaPreciosError";
  }
}

/** `2026-12-14` → «lunes 14 de diciembre de 2026», como se le dice al agente. */
export function etiquetaDeVigencia(iso: string): string {
  const fecha = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(fecha.getTime())) throw new ListaPreciosError("formato", "La fecha de vigencia no es válida");
  return new Intl.DateTimeFormat("es-PY", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })
    .format(fecha)
    .replace(/,/g, "");
}

type MetaListaPrecios = { cargaId: string; kbEntryIds: string[] };

function parseMetadata(metadata: string | null): Record<string, unknown> {
  if (!metadata) return {};
  try {
    const parsed = JSON.parse(metadata) as unknown;
    return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function metaDe(meta: Record<string, unknown>): MetaListaPrecios | null {
  const lp = meta.listaPrecios as Partial<MetaListaPrecios> | undefined;
  if (!lp || typeof lp.cargaId !== "string") return null;
  return { cargaId: lp.cargaId, kbEntryIds: Array.isArray(lp.kbEntryIds) ? lp.kbEntryIds.filter((x): x is string => typeof x === "string") : [] };
}

async function metaDeOrganizacion(organizationId: string) {
  const rows = await getDb()
    .select({ metadata: schema.organization.metadata })
    .from(schema.organization)
    .where(eq(schema.organization.id, organizationId))
    .limit(1);
  const meta = parseMetadata(rows[0]?.metadata ?? null);
  return { meta, listaPrecios: metaDe(meta) };
}

type Fila = typeof schema.listaPreciosCarga.$inferSelect;

function resumenDe(f: Fila): CargaResumen {
  return {
    id: f.id,
    tipo: f.tipo,
    fileName: f.fileName,
    fileSize: f.fileSize,
    tieneExcel: f.storagePath !== null,
    vigenteDesde: f.vigenteDesde,
    cotizacion: f.cotizacion,
    gastosUsd: f.gastosUsd,
    modelos: (f.modelos as Modelo[]).length,
    resumen: f.resumen as ResumenDeCambios,
    cargadoPor: f.cargadoPorEtiqueta,
    createdAt: f.createdAt,
  };
}

async function cargaPorId(organizationId: string, id: string): Promise<Fila | null> {
  const rows = await getDb()
    .select()
    .from(schema.listaPreciosCarga)
    .where(scoped(schema.listaPreciosCarga.organizationId, organizationId, eq(schema.listaPreciosCarga.id, id)))
    .limit(1);
  return rows[0] ?? null;
}

export async function estadoListaPrecios(organizationId: string): Promise<EstadoListaPrecios> {
  const { listaPrecios } = await metaDeOrganizacion(organizationId);
  const vigente = listaPrecios ? await cargaPorId(organizationId, listaPrecios.cargaId) : null;
  return {
    vigente: vigente ? resumenDe(vigente) : null,
    gastosSugeridos: GASTOS_SUGERIDOS_USD,
    kbEntryIds: listaPrecios?.kbEntryIds ?? [],
  };
}

/** Quién es, para el historial: nombre o correo al momento de la carga. */
export async function etiquetaDeUsuario(userId: string): Promise<string> {
  const rows = await getDb()
    .select({ name: schema.user.name, email: schema.user.email })
    .from(schema.user)
    .where(eq(schema.user.id, userId))
    .limit(1);
  const u = rows[0];
  return u?.name?.trim() || u?.email || userId;
}

function modelosDeExcel(data: Buffer): Modelo[] {
  try {
    return agruparModelos(filasDeBlulory(leerPrimeraHoja(data)));
  } catch (e) {
    if (e instanceof XlsxError) {
      throw new ListaPreciosError("archivo_invalido", `No se pudo leer el archivo como Excel (.xlsx): ${e.message}`);
    }
    if (e instanceof FormatoError) {
      throw new ListaPreciosError("formato", `El Excel no tiene el formato de la lista de precios: ${e.message}`);
    }
    throw e;
  }
}

function validarParametros(p: ParametrosDeCarga): void {
  if (!Number.isInteger(p.cotizacion) || p.cotizacion < 1000 || p.cotizacion > 100000) {
    throw new ListaPreciosError("formato", "La cotización tiene que ser un entero entre 1.000 y 100.000 guaraníes por dólar");
  }
  if (!Number.isInteger(p.gastosUsd) || p.gastosUsd < 0 || p.gastosUsd > 10000) {
    throw new ListaPreciosError("formato", "Los gastos administrativos tienen que ser un entero entre 0 y 10.000 dólares");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.vigenteDesde)) {
    throw new ListaPreciosError("formato", "La fecha de vigencia tiene que ser AAAA-MM-DD");
  }
  etiquetaDeVigencia(p.vigenteDesde);
}

function preparar(vigentes: Modelo[] | null, nuevos: Modelo[], p: ParametrosDeCarga): Previsualizacion & { agotados: Modelo[] } {
  const d = diferencias(vigentes, nuevos);
  const etiquetaVigencia = etiquetaDeVigencia(p.vigenteDesde);
  const bloques = generarBloques(nuevos, d.bajas, { vigenteDesde: etiquetaVigencia, cotizacion: p.cotizacion, gastosUsd: p.gastosUsd });
  return { diferencias: d, bloques, modelos: nuevos.length, etiquetaVigencia, agotados: d.bajas };
}

function resumenDeDiferencias(d: Diferencias): ResumenDeCambios {
  return { total: d.total, altas: d.altas.map((m) => m.nombre), bajas: d.bajas.map((m) => m.nombre), cambios: d.cambios };
}

async function modelosVigentes(organizationId: string): Promise<{ carga: Fila | null; modelos: Modelo[] | null }> {
  const { listaPrecios } = await metaDeOrganizacion(organizationId);
  const carga = listaPrecios ? await cargaPorId(organizationId, listaPrecios.cargaId) : null;
  return { carga, modelos: carga ? (carga.modelos as Modelo[]) : null };
}

function comprobarTamano(data: Buffer): void {
  if (data.byteLength > MAX_EXCEL_BYTES) {
    throw new ListaPreciosError("demasiado_grande", "El Excel supera los 5 MB; la lista de precios pesa unos pocos KB");
  }
  if (data.byteLength === 0) throw new ListaPreciosError("archivo_invalido", "El archivo está vacío");
}

/** Qué pasaría si se aplicara este Excel. No guarda nada. */
export async function previsualizarExcel(
  organizationId: string,
  data: Buffer,
  p: ParametrosDeCarga
): Promise<Previsualizacion> {
  comprobarTamano(data);
  validarParametros(p);
  const nuevos = modelosDeExcel(data);
  const { modelos } = await modelosVigentes(organizationId);
  const { agotados: _a, ...resto } = preparar(modelos, nuevos, p);
  return resto;
}

/**
 * Guarda la carga, reemplaza el conocimiento y deja la nueva como vigente.
 * Los bytes del Excel se escriben antes de la transacción y se borran si
 * ella falla: un archivo sin fila es basura, pero una fila sin archivo es un
 * historial que miente.
 */
export async function aplicarExcel(
  organizationId: string,
  actor: Actor,
  archivo: { data: Buffer; fileName: string },
  p: ParametrosDeCarga
): Promise<CargaDetalle> {
  comprobarTamano(archivo.data);
  validarParametros(p);
  const nuevos = modelosDeExcel(archivo.data);
  const { meta, listaPrecios } = await metaDeOrganizacion(organizationId);
  const vigente = listaPrecios ? await cargaPorId(organizationId, listaPrecios.cargaId) : null;
  const prep = preparar(vigente ? (vigente.modelos as Modelo[]) : null, nuevos, p);

  const id = newId("listaPreciosCarga");
  const storagePath = await saveMediaFile(organizationId, id, archivo.data);
  try {
    return await persistir(organizationId, actor, meta, listaPrecios, {
      id,
      tipo: "excel",
      origenId: id,
      fileName: archivo.fileName.slice(0, 200),
      fileSize: archivo.data.byteLength,
      storagePath,
      p,
      modelos: nuevos,
      agotados: prep.agotados,
      resumen: resumenDeDiferencias(prep.diferencias),
      bloques: prep.bloques,
    });
  } catch (e) {
    await deleteMediaFile(organizationId, id).catch(() => {});
    throw e;
  }
}

/**
 * Cambia la cotización o los gastos sin Excel nuevo: mismos modelos, mismos
 * agotados, texto regenerado. Es lo que pasa cuando el dólar se mueve a
 * mitad de semana.
 */
export async function recalcular(organizationId: string, actor: Actor, p: ParametrosDeCarga): Promise<CargaDetalle> {
  validarParametros(p);
  const { meta, listaPrecios } = await metaDeOrganizacion(organizationId);
  const vigente = listaPrecios ? await cargaPorId(organizationId, listaPrecios.cargaId) : null;
  if (!vigente) {
    throw new ListaPreciosError("sin_vigente", "Todavía no hay una lista cargada: primero subí el Excel de la semana");
  }
  const modelos = vigente.modelos as Modelo[];
  const agotados = vigente.agotados as Modelo[];
  const bloques = generarBloques(modelos, agotados, {
    vigenteDesde: etiquetaDeVigencia(p.vigenteDesde),
    cotizacion: p.cotizacion,
    gastosUsd: p.gastosUsd,
  });
  return persistir(organizationId, actor, meta, listaPrecios, {
    id: newId("listaPreciosCarga"),
    tipo: "recalculo",
    origenId: vigente.origenId ?? vigente.id,
    fileName: vigente.fileName,
    fileSize: null,
    storagePath: null,
    p,
    modelos,
    agotados,
    resumen: { total: modelos.length, altas: [], bajas: [], cambios: [] },
    bloques,
  });
}

async function persistir(
  organizationId: string,
  actor: Actor,
  meta: Record<string, unknown>,
  anterior: MetaListaPrecios | null,
  c: {
    id: string;
    tipo: "excel" | "recalculo";
    origenId: string;
    fileName: string | null;
    fileSize: number | null;
    storagePath: string | null;
    p: ParametrosDeCarga;
    modelos: Modelo[];
    agotados: Modelo[];
    resumen: ResumenDeCambios;
    bloques: Bloque[];
  }
): Promise<CargaDetalle> {
  const db = getDb();
  const nuevosIds = c.bloques.map(() => newId("kbEntry"));
  const fila = await db.transaction(async (tx) => {
    if (anterior && anterior.kbEntryIds.length) {
      await tx
        .delete(schema.kbEntry)
        .where(and(eq(schema.kbEntry.organizationId, organizationId), inArray(schema.kbEntry.id, anterior.kbEntryIds)));
    }
    await tx.insert(schema.kbEntry).values(
      c.bloques.map((b, i) => ({
        id: nuevosIds[i]!,
        organizationId,
        kind: "block" as const,
        content: b.texto,
      }))
    );
    const inserted = await tx
      .insert(schema.listaPreciosCarga)
      .values({
        id: c.id,
        organizationId,
        tipo: c.tipo,
        origenId: c.origenId,
        fileName: c.fileName,
        fileSize: c.fileSize,
        storagePath: c.storagePath,
        vigenteDesde: c.p.vigenteDesde,
        cotizacion: c.p.cotizacion,
        gastosUsd: c.p.gastosUsd,
        modelos: c.modelos,
        agotados: c.agotados,
        resumen: c.resumen,
        bloques: c.bloques,
        cargadoPorId: actor.userId,
        cargadoPorEtiqueta: actor.etiqueta,
      })
      .returning();
    const nuevaMeta: MetaListaPrecios = { cargaId: c.id, kbEntryIds: nuevosIds };
    await tx
      .update(schema.organization)
      .set({ metadata: JSON.stringify({ ...meta, listaPrecios: nuevaMeta }) })
      .where(eq(schema.organization.id, organizationId));
    return inserted[0]!;
  });
  return { ...resumenDe(fila), bloques: fila.bloques as Bloque[] };
}

/** Todas las cargas de la organización, la más nueva primero. Nunca se borran. */
export async function historialDeCargas(organizationId: string): Promise<CargaResumen[]> {
  const rows = await getDb()
    .select()
    .from(schema.listaPreciosCarga)
    .where(scoped(schema.listaPreciosCarga.organizationId, organizationId))
    .orderBy(desc(schema.listaPreciosCarga.createdAt));
  return rows.map(resumenDe);
}

export async function detalleDeCarga(organizationId: string, id: string): Promise<CargaDetalle | null> {
  const f = await cargaPorId(organizationId, id);
  return f ? { ...resumenDe(f), bloques: f.bloques as Bloque[] } : null;
}

/** El Excel original de una carga; null si la carga es un recálculo o no existe. */
export async function excelDeCarga(
  organizationId: string,
  id: string
): Promise<{ data: Buffer; fileName: string } | null> {
  const f = await cargaPorId(organizationId, id);
  if (!f || !f.storagePath) return null;
  const data = await readMediaFile(organizationId, f.id);
  return { data, fileName: f.fileName ?? `lista-${f.vigenteDesde}.xlsx` };
}
