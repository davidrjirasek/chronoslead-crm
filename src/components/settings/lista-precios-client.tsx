"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, FileUp, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

/**
 * 167 — Ajustes → Lista de precios.
 *
 * El recorrido es el de un lunes: elegir el Excel, poner la cotización interna
 * y los gastos, VER qué cambia (altas, bajas, precios que se mueven y el texto
 * completo que va a leer el agente) y recién ahí aplicar. Nada se guarda
 * hasta «Aplicar». Un Excel equivocado se nota en la vista previa, no en la
 * boca del agente.
 *
 * Abajo, el recálculo (cambiar cotización o gastos a mitad de semana, sin
 * Excel) y el historial: cada carga con su Excel descargable y el texto
 * exacto que rigió desde entonces. Nunca se borra nada.
 */

type Cambio = {
  clave: string;
  nombre: string;
  antes: { finalUsd: number | null; mayoristaUsd: number | null };
  ahora: { finalUsd: number | null; mayoristaUsd: number | null };
};
type Resumen = { total: number; altas: string[]; bajas: string[]; cambios: Cambio[] };
type Bloque = { titulo: string; texto: string };
type Carga = {
  id: string;
  tipo: "excel" | "recalculo";
  fileName: string | null;
  fileSize: number | null;
  tieneExcel: boolean;
  vigenteDesde: string;
  cotizacion: number;
  gastosUsd: number;
  modelos: number;
  resumen: Resumen;
  cargadoPor: string;
  createdAt: string;
  bloques?: Bloque[];
};
type Estado = { vigente: Carga | null; gastosSugeridos: number };
type Preview = {
  diferencias: { total: number; altas: { nombre: string }[]; bajas: { nombre: string }[]; cambios: Cambio[]; conVigente: boolean };
  bloques: Bloque[];
  modelos: number;
  etiquetaVigencia: string;
};

const API = "/api/settings/lista-precios";

function hoyIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** El lunes de esta semana (hoy, si es lunes): el día del que es la lista. */
function ultimoLunesIso(): string {
  const d = new Date();
  const dia = d.getDay(); // 0 = domingo
  d.setDate(d.getDate() - ((dia + 6) % 7));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function fechaLarga(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return new Intl.DateTimeFormat("es-PY", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    .format(d)
    .replace(/,/g, "");
}

function fechaHora(iso: string): string {
  return new Intl.DateTimeFormat("es-PY", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(
    new Date(iso)
  );
}

const gs = (n: number) => `Gs ${n.toLocaleString("de-DE")}`;
const usd = (n: number | null) => (n === null ? "—" : `US$ ${n.toLocaleString("de-DE")}`);

async function mensajeDe(res: Response | null, porDefecto: string): Promise<string> {
  const cuerpo = await res?.json().catch(() => null);
  return cuerpo?.error?.message ?? cuerpo?.message ?? porDefecto;
}

export function ListaPreciosClient() {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [historial, setHistorial] = useState<Carga[]>([]);
  const [cargando, setCargando] = useState(true);

  const refetch = useCallback(async () => {
    const [e, h] = await Promise.all([
      fetch(API).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch(`${API}/historial`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    if (e) setEstado(e);
    if (h) setHistorial(h.cargas ?? []);
    setCargando(false);
  }, []);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  if (cargando || !estado) return <p className="text-sm text-text-3">Cargando…</p>;

  return (
    <>
      <Vigente carga={estado.vigente} />
      <CargarExcel estado={estado} onAplicado={refetch} />
      {estado.vigente && <Recalcular vigente={estado.vigente} onAplicado={refetch} />}
      <Historial cargas={historial} />
    </>
  );
}

function Vigente({ carga }: { carga: Carga | null }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Lista de precios vigente</CardTitle>
        <p className="text-sm text-text-3">
          Lo que el agente dice hoy sale de esta lista: precio en dólares de la planilla, más los gastos administrativos,
          por la cotización interna, redondeado hacia arriba a los 100.000 guaraníes.
        </p>
      </CardHeader>
      <CardContent>
        {carga ? (
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
            <Dato k="Rige desde" v={fechaLarga(carga.vigenteDesde)} />
            <Dato k="Cotización" v={`${gs(carga.cotizacion)} por dólar`} />
            <Dato k="Gastos administrativos" v={usd(carga.gastosUsd)} />
            <Dato k="Modelos" v={String(carga.modelos)} />
            <Dato k="Excel" v={carga.fileName ?? "—"} />
            <Dato k="Cargado" v={`${fechaHora(carga.createdAt)} · ${carga.cargadoPor}`} />
          </dl>
        ) : (
          <p className="text-sm text-text-3">
            Todavía no hay ninguna lista cargada desde acá. Subí el Excel de la semana para que el agente empiece a usarla.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function Dato({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-xs text-text-3">{k}</dt>
      <dd className="font-medium">{v}</dd>
    </div>
  );
}

function CargarExcel({ estado, onAplicado }: { estado: Estado; onAplicado: () => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [cotizacion, setCotizacion] = useState(estado.vigente ? String(estado.vigente.cotizacion) : "");
  const [gastos, setGastos] = useState(String(estado.vigente?.gastosUsd ?? estado.gastosSugeridos));
  const [vigenteDesde, setVigenteDesde] = useState(ultimoLunesIso());
  const [preview, setPreview] = useState<Preview | null>(null);
  const [ocupado, setOcupado] = useState<"preview" | "aplicar" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);

  const parametrosOk = /^\d{3,6}$/.test(cotizacion.replace(/\./g, "")) && /^\d{1,5}$/.test(gastos) && !!vigenteDesde;

  function formulario(): FormData {
    const form = new FormData();
    form.append("file", archivo!);
    form.append("cotizacion", cotizacion);
    form.append("gastosUsd", gastos);
    form.append("vigenteDesde", vigenteDesde);
    return form;
  }

  async function verCambios() {
    if (!archivo) return;
    setError(null);
    setListo(null);
    setOcupado("preview");
    const res = await fetch(`${API}/preview`, { method: "POST", body: formulario() }).catch(() => null);
    setOcupado(null);
    if (!res?.ok) {
      setPreview(null);
      setError(await mensajeDe(res, "No se pudo leer el Excel"));
      return;
    }
    setPreview(await res.json());
  }

  async function aplicar() {
    if (!archivo || !preview) return;
    setError(null);
    setOcupado("aplicar");
    const res = await fetch(`${API}/aplicar`, { method: "POST", body: formulario() }).catch(() => null);
    setOcupado(null);
    if (!res?.ok) {
      setError(await mensajeDe(res, "No se pudo aplicar la lista"));
      return;
    }
    setPreview(null);
    setArchivo(null);
    setListo(`Lista aplicada. El agente ya responde con los precios que rigen desde el ${preview.etiquetaVigencia}.`);
    await onAplicado();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Cargar el Excel de la semana</CardTitle>
        <p className="text-sm text-text-3">
          Primero se ve qué cambia; nada se guarda hasta «Aplicar». La cotización es la interna que fija la administración,
          no la del mercado.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo id="lp-cotizacion" label="Cotización (Gs por dólar)">
            <Input id="lp-cotizacion" inputMode="numeric" value={cotizacion} placeholder="6300" onChange={(e) => setCotizacion(e.target.value)} />
          </Campo>
          <Campo id="lp-gastos" label="Gastos administrativos (US$)">
            <Input id="lp-gastos" inputMode="numeric" value={gastos} onChange={(e) => setGastos(e.target.value)} />
          </Campo>
          <Campo id="lp-desde" label="Rige desde">
            <Input id="lp-desde" type="date" value={vigenteDesde} onChange={(e) => setVigenteDesde(e.target.value)} />
          </Campo>
        </div>

        <input
          ref={input}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            e.target.value = "";
            setArchivo(f);
            setPreview(null);
            setListo(null);
            setError(null);
          }}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" disabled={!!ocupado} onClick={() => input.current?.click()}>
            <FileUp className="h-4 w-4" />
            {archivo ? "Cambiar Excel" : "Elegir Excel"}
          </Button>
          {archivo && <span className="text-sm">{archivo.name}</span>}
          <Button disabled={!archivo || !parametrosOk || !!ocupado} onClick={() => void verCambios()}>
            {ocupado === "preview" ? "Leyendo…" : "Ver cambios"}
          </Button>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}
        {listo && <p className="text-sm text-success-text">{listo}</p>}

        {preview && (
          <div className="space-y-3 rounded-lg border p-3">
            <p className="text-sm">
              <strong>{preview.modelos} modelos</strong> en el Excel · rige desde el {preview.etiquetaVigencia} · cotización{" "}
              {gs(Number(cotizacion.replace(/\./g, "")))} · gastos {usd(Number(gastos))}
            </p>
            {preview.diferencias.conVigente ? (
              <ResumenDeCambios
                altas={preview.diferencias.altas.map((m) => m.nombre)}
                bajas={preview.diferencias.bajas.map((m) => m.nombre)}
                cambios={preview.diferencias.cambios}
              />
            ) : (
              <p className="text-sm text-text-3">Es la primera lista: no hay una anterior con la que comparar.</p>
            )}
            <TextoCompleto bloques={preview.bloques} />
            <Button disabled={!!ocupado} onClick={() => void aplicar()}>
              {ocupado === "aplicar" ? "Aplicando…" : "Aplicar: el agente usa esta lista desde ahora"}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Campo({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label className="text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      {children}
    </div>
  );
}

function ResumenDeCambios({ altas, bajas, cambios }: { altas: string[]; bajas: string[]; cambios: Cambio[] }) {
  if (altas.length === 0 && bajas.length === 0 && cambios.length === 0) {
    return <p className="text-sm text-text-3">Mismos modelos y mismos precios en dólares que la lista anterior.</p>;
  }
  return (
    <div className="space-y-2 text-sm">
      {altas.length > 0 && (
        <p>
          <Badge variant="success">Nuevos</Badge> {altas.join(", ")}
        </p>
      )}
      {bajas.length > 0 && (
        <p>
          <Badge variant="warning">Ya no figuran</Badge> {bajas.join(", ")} — el agente los da por agotados.
        </p>
      )}
      {cambios.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-text-3">
              <tr>
                <th className="py-1 pr-3">Modelo</th>
                <th className="py-1 pr-3">Final antes → ahora</th>
                <th className="py-1">Mayorista antes → ahora</th>
              </tr>
            </thead>
            <tbody>
              {cambios.map((c) => (
                <tr key={c.clave} className="border-t">
                  <td className="py-1 pr-3 font-medium">{c.nombre}</td>
                  <td className="py-1 pr-3">
                    {usd(c.antes.finalUsd)} → {usd(c.ahora.finalUsd)}
                  </td>
                  <td className="py-1">
                    {usd(c.antes.mayoristaUsd)} → {usd(c.ahora.mayoristaUsd)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function TextoCompleto({ bloques }: { bloques: Bloque[] }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <div>
      <button type="button" className="text-sm font-medium text-brand-text underline underline-offset-2" onClick={() => setAbierto((v) => !v)}>
        {abierto ? "Ocultar el texto que lee el agente" : "Ver el texto completo que lee el agente"}
      </button>
      {abierto && (
        <div className="mt-2 space-y-3">
          {bloques.map((b) => (
            <div key={b.titulo}>
              <p className="text-xs font-medium text-text-3">{b.titulo}</p>
              <pre className="mt-1 max-h-96 overflow-auto whitespace-pre-wrap rounded-md border bg-secondary p-3 text-xs">{b.texto}</pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Recalcular({ vigente, onAplicado }: { vigente: Carga; onAplicado: () => Promise<void> }) {
  const [cotizacion, setCotizacion] = useState(String(vigente.cotizacion));
  const [gastos, setGastos] = useState(String(vigente.gastosUsd));
  const [vigenteDesde, setVigenteDesde] = useState(hoyIso());
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);

  useEffect(() => {
    setCotizacion(String(vigente.cotizacion));
    setGastos(String(vigente.gastosUsd));
  }, [vigente.cotizacion, vigente.gastosUsd]);

  const c = Number(cotizacion.replace(/\./g, ""));
  const g = Number(gastos);
  const cambia = c !== vigente.cotizacion || g !== vigente.gastosUsd;
  const ok = Number.isInteger(c) && c >= 1000 && Number.isInteger(g) && g >= 0 && !!vigenteDesde;

  async function aplicar() {
    if (
      !confirm(
        `Recalcular todos los precios en guaraníes con cotización ${gs(c)} y gastos ${usd(g)}, rigiendo desde el ${fechaLarga(vigenteDesde)}. Los modelos son los del Excel vigente (${vigente.fileName ?? "sin nombre"}). ¿Seguimos?`
      )
    ) {
      return;
    }
    setError(null);
    setListo(null);
    setOcupado(true);
    const res = await fetch(`${API}/recalcular`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ cotizacion: c, gastosUsd: g, vigenteDesde }),
    }).catch(() => null);
    setOcupado(false);
    if (!res?.ok) {
      setError(await mensajeDe(res, "No se pudo recalcular"));
      return;
    }
    setListo("Precios recalculados. El agente ya usa la nueva cotización.");
    await onAplicado();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Cambiar cotización o gastos sin Excel nuevo</CardTitle>
        <p className="text-sm text-text-3">
          Para cuando el dólar se mueve a mitad de semana. Se recalculan los guaraníes de los mismos modelos; la planilla no
          cambia.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo id="rc-cotizacion" label="Cotización (Gs por dólar)">
            <Input id="rc-cotizacion" inputMode="numeric" value={cotizacion} onChange={(e) => setCotizacion(e.target.value)} />
          </Campo>
          <Campo id="rc-gastos" label="Gastos administrativos (US$)">
            <Input id="rc-gastos" inputMode="numeric" value={gastos} onChange={(e) => setGastos(e.target.value)} />
          </Campo>
          <Campo id="rc-desde" label="Rige desde">
            <Input id="rc-desde" type="date" value={vigenteDesde} onChange={(e) => setVigenteDesde(e.target.value)} />
          </Campo>
        </div>
        <Button variant="secondary" disabled={!ok || !cambia || ocupado} onClick={() => void aplicar()}>
          <RefreshCw className="h-4 w-4" />
          {ocupado ? "Recalculando…" : "Recalcular y aplicar"}
        </Button>
        {!cambia && <p className="text-xs text-text-3">Cambiá la cotización o los gastos para poder recalcular.</p>}
        {error && <p className="text-sm text-destructive">{error}</p>}
        {listo && <p className="text-sm text-success-text">{listo}</p>}
      </CardContent>
    </Card>
  );
}

function Historial({ cargas }: { cargas: Carga[] }) {
  const [abierta, setAbierta] = useState<string | null>(null);
  const [detalles, setDetalles] = useState<Record<string, Bloque[]>>({});

  async function verTexto(id: string) {
    if (abierta === id) {
      setAbierta(null);
      return;
    }
    if (!detalles[id]) {
      const res = await fetch(`${API}/historial/${id}`).catch(() => null);
      if (res?.ok) {
        const { carga } = await res.json();
        setDetalles((d) => ({ ...d, [id]: carga.bloques ?? [] }));
      }
    }
    setAbierta(id);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Historial de cargas</CardTitle>
        <p className="text-sm text-text-3">
          Cada carga guarda el Excel tal como se subió y el texto exacto que leyó el agente desde ese momento. No se borra.
        </p>
      </CardHeader>
      <CardContent>
        {cargas.length === 0 ? (
          <p className="text-sm text-text-3">Todavía no hay cargas.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {cargas.map((c) => (
              <li key={c.id} className="space-y-2 px-3 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{fechaHora(c.createdAt)}</span>
                  <Badge variant={c.tipo === "excel" ? "default" : "secondary"}>{c.tipo === "excel" ? "Excel" : "Recálculo"}</Badge>
                  <span className="text-text-3">
                    rige desde el {fechaLarga(c.vigenteDesde)} · {gs(c.cotizacion)} · gastos {usd(c.gastosUsd)} · {c.modelos} modelos ·{" "}
                    {c.cargadoPor}
                  </span>
                </div>
                {c.tipo === "excel" && (
                  <p className="text-xs text-text-3">
                    {c.fileName ?? "sin nombre"}
                    {c.resumen.altas.length ? ` · nuevos: ${c.resumen.altas.join(", ")}` : ""}
                    {c.resumen.bajas.length ? ` · salieron: ${c.resumen.bajas.join(", ")}` : ""}
                    {c.resumen.cambios.length ? ` · ${c.resumen.cambios.length} precio(s) cambiaron` : ""}
                  </p>
                )}
                <div className="flex flex-wrap gap-3">
                  {c.tieneExcel && (
                    <a className="inline-flex items-center gap-1 text-xs font-medium text-brand-text underline underline-offset-2" href={`${API}/historial/${c.id}/excel`}>
                      <Download className="h-3 w-3" /> Descargar Excel
                    </a>
                  )}
                  <button type="button" className="text-xs font-medium text-brand-text underline underline-offset-2" onClick={() => void verTexto(c.id)}>
                    {abierta === c.id ? "Ocultar texto" : "Ver el texto que leyó el agente"}
                  </button>
                </div>
                {abierta === c.id && (
                  <div className="space-y-2">
                    {(detalles[c.id] ?? []).map((b) => (
                      <pre key={b.titulo} className="max-h-72 overflow-auto whitespace-pre-wrap rounded-md border bg-secondary p-3 text-xs">
                        {b.texto}
                      </pre>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
