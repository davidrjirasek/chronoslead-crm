/**
 * 167 — Lo que comparten las rutas de la lista de precios: la puerta
 * (bandera + rol), la lectura del formulario y la traducción de errores.
 */
import { apiError } from "@/lib/api";
import { canConfigure } from "@/lib/auth/roles";
import type { SessionContext } from "@/lib/auth/session";
import { listaPreciosDisabledResponse, listaPreciosEnabled } from "./flag";
import { ListaPreciosError, MAX_EXCEL_BYTES, type ParametrosDeCarga } from "./store";

/** 404 sin bandera (la ruta no existe), 403 si no es propietario o administrador. */
export function puerta(session: SessionContext): Response | null {
  if (!listaPreciosEnabled()) return listaPreciosDisabledResponse();
  if (!canConfigure(session.role)) {
    return apiError(403, "forbidden", "Solo el propietario o un administrador puede tocar la lista de precios");
  }
  return null;
}

export function parametrosDe(src: { get(k: string): unknown }): ParametrosDeCarga | Response {
  const num = (k: string) => {
    const v = src.get(k);
    const s = typeof v === "string" ? v.trim().replace(/\./g, "").replace(",", ".") : typeof v === "number" ? String(v) : "";
    return s === "" ? NaN : Number(s);
  };
  const cotizacion = num("cotizacion");
  const gastosUsd = num("gastosUsd");
  const vd = src.get("vigenteDesde");
  if (!Number.isFinite(cotizacion)) return apiError(422, "invalid_body", "Falta la cotización (guaraníes por dólar)");
  if (!Number.isFinite(gastosUsd)) return apiError(422, "invalid_body", "Faltan los gastos administrativos (US$)");
  if (typeof vd !== "string" || !vd) return apiError(422, "invalid_body", "Falta la fecha desde la que rige");
  return { cotizacion: Math.round(cotizacion), gastosUsd: Math.round(gastosUsd), vigenteDesde: vd };
}

/** Multipart: `file` + cotizacion + gastosUsd + vigenteDesde. */
export async function leerFormulario(
  req: Request
): Promise<{ data: Buffer; fileName: string; p: ParametrosDeCarga } | Response> {
  const largo = Number(req.headers.get("content-length") ?? "0");
  if (largo > MAX_EXCEL_BYTES + 64 * 1024) {
    return apiError(413, "demasiado_grande", "El Excel supera los 5 MB");
  }
  const form = await req.formData().catch(() => null);
  if (!form) return apiError(400, "invalid", "Se esperaba multipart/form-data");
  const file = form.get("file");
  if (!(file instanceof File)) return apiError(422, "invalid", "Falta el Excel (campo `file`)");
  const p = parametrosDe(form);
  if (p instanceof Response) return p;
  const data = Buffer.from(await file.arrayBuffer());
  if (data.byteLength > MAX_EXCEL_BYTES) return apiError(413, "demasiado_grande", "El Excel supera los 5 MB");
  return { data, fileName: file.name || "lista.xlsx", p };
}

export function respuestaDeError(e: unknown): Response {
  if (e instanceof ListaPreciosError) {
    const status = e.code === "demasiado_grande" ? 413 : e.code === "sin_vigente" ? 409 : 422;
    return apiError(status, e.code, e.message);
  }
  throw e;
}
