"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  agendaPorDefecto,
  cuerpoDeCita,
  hayQueElegirAgenda,
  telefonoEnDigitos,
} from "@/lib/bookings/cita-manual";
import type { CampoEsperado } from "@/lib/bookings/resumen-de-ficha";

/**
 * 169 — Cargar a mano una cita que llegó por fuera: una llamada, alguien que
 * se presentó en la puerta, un mensaje a otro número.
 *
 * Hasta acá las citas nacían de una sola forma —la familia elegía un horario
 * en la conversación y el agente agendaba— y tocar un hueco vacío solo ofrecía
 * bloquearlo. Quien buscaba agendar encontraba un bloqueo, que tapa el horario
 * pero no tiene contacto, no avisa a nadie y no cuenta en Resultados.
 *
 * **La duración no se pregunta**: sale de la configuración de la agenda, igual
 * que en una cita agendada por el agente. Dos citas de la misma casa con
 * duraciones distintas según quién las cargó es ruido, no flexibilidad.
 */

type Contacto = { id: string; name: string | null; phone: string | null };
type RecursoDeCalendario = { id: string; name: string; color: string | null };

const MIN_BUSQUEDA = 2;
const ESPERA_MS = 250;

export function CitaDialog({
  initialDay,
  initialTime,
  timezone,
  recursos,
  recursoFiltro,
  camposEsperados,
  onCancel,
  onCreated,
}: {
  initialDay: string;
  initialTime: string;
  timezone: string;
  recursos: RecursoDeCalendario[];
  /** El recurso que el operador ya está mirando en el calendario. */
  recursoFiltro: string | null;
  /**
   * 171 — Los MISMOS campos que pide el formulario público. Si acá se pidiera
   * menos, media agenda tendría los datos y la otra media no, y el aviso al
   * equipo saldría a medias según quién la cargó.
   */
  camposEsperados: CampoEsperado[];
  onCancel: () => void;
  onCreated: (day: string) => void;
}) {
  const [day, setDay] = useState(initialDay);
  const [time, setTime] = useState(initialTime);
  const [resourceId, setResourceId] = useState<string>(
    agendaPorDefecto(recursos, recursoFiltro) ?? ""
  );
  const [notes, setNotes] = useState("");
  const [datos, setDatos] = useState<Record<string, string>>({});

  const [busqueda, setBusqueda] = useState("");
  const [resultados, setResultados] = useState<Contacto[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [elegido, setElegido] = useState<Contacto | null>(null);

  /** Alta en el mismo diálogo: quien llama por teléfono rara vez ya existe. */
  const [creando, setCreando] = useState(false);
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [nuevoTelefono, setNuevoTelefono] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  // Se busca mientras escribe, pero sin castigar cada tecla: solo la última
  // respuesta manda (`seq`), para que una consulta lenta no pise a una nueva.
  useEffect(() => {
    if (elegido) return;
    const q = busqueda.trim();
    if (q.length < MIN_BUSQUEDA) {
      setResultados([]);
      return;
    }
    const mio = ++seq.current;
    setBuscando(true);
    const t = window.setTimeout(async () => {
      const res = await fetch(`/api/contacts?q=${encodeURIComponent(q)}`).catch(() => null);
      const data = (await res?.json().catch(() => null)) as { contacts?: Contacto[] } | null;
      if (mio !== seq.current) return;
      setBuscando(false);
      setResultados((data?.contacts ?? []).slice(0, 6));
    }, ESPERA_MS);
    return () => window.clearTimeout(t);
  }, [busqueda, elegido]);

  async function crearContacto() {
    const name = nuevoNombre.trim();
    const phone = telefonoEnDigitos(nuevoTelefono);
    if (!name || !phone) {
      setError("Para crear un contacto hacen falta el nombre y el teléfono");
      return;
    }
    setBusy(true);
    setError(null);
    const res = await fetch("/api/contacts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, phone }),
    }).catch(() => null);
    setBusy(false);
    const data = (await res?.json().catch(() => null)) as
      | { contact?: Contacto; error?: { message?: string } }
      | null;
    if (!res?.ok || !data?.contact) {
      setError(data?.error?.message ?? "No se pudo crear el contacto");
      return;
    }
    setElegido(data.contact);
    setCreando(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const armado = cuerpoDeCita({
      contactId: elegido?.id ?? "",
      day,
      time,
      timezone,
      resourceId: resourceId || null,
      notes,
    });
    if (!armado.ok) {
      setError(armado.motivo);
      return;
    }
    setBusy(true);
    setError(null);
    const res = await fetch("/api/bookings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      // Los datos viajan con la cita: son de ESTA entrevista, no del contacto.
      body: JSON.stringify({ ...armado.cuerpo, datos }),
    }).catch(() => null);
    setBusy(false);
    if (res?.status !== 201) {
      const data = (await res?.json().catch(() => null)) as
        | { error?: { message?: string } }
        | null;
      // El servidor ya sabe si el hueco está tomado o fuera de horario: se
      // muestra su motivo, no uno inventado acá.
      setError(data?.error?.message ?? "No se pudo agendar esa cita");
      return;
    }
    onCreated(day);
  }

  const etiqueta = (c: Contacto) => c.name?.trim() || c.phone || "Sin nombre";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="agendar-titulo"
      onClick={onCancel}
    >
      {/* Tres filas: cabecera, cuerpo y pie. El cuerpo es lo ÚNICO que
          scrollea, así que el título y el botón «Agendar» nunca se van de la
          pantalla. Antes era una sola caja centrada sin alto máximo: en una
          ventana baja sobresalía por arriba y por abajo, y como la capa de
          fondo es «fixed» no había dónde scrollear — el botón quedaba
          inalcanzable y la cita no se podía cargar desde esa pantalla. */}
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-full w-full max-w-sm flex-col overflow-hidden rounded-lg border bg-popover shadow-pop"
      >
        <div className="shrink-0 px-5 pb-4 pt-5">
          <h3 id="agendar-titulo" className="text-[16px] font-bold">
            Agendar cita
          </h3>
          <p className="mt-1 text-sm text-text-3">
            Para las que llegan por fuera: una llamada, una visita, otro número.
          </p>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pb-1">
          <div className="space-y-1.5">
            <Label htmlFor="cita-contacto">¿A quién?</Label>
            {elegido ? (
              <div className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
                <span className="truncate">
                  {etiqueta(elegido)}
                  {elegido.phone && elegido.name ? (
                    <span className="text-text-3"> · {elegido.phone}</span>
                  ) : null}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setElegido(null);
                    setBusqueda("");
                  }}
                >
                  Cambiar
                </Button>
              </div>
            ) : creando ? (
              <div className="space-y-2">
                <Input
                  aria-label="Nombre del contacto"
                  placeholder="Nombre y apellido"
                  maxLength={120}
                  value={nuevoNombre}
                  onChange={(e) => setNuevoNombre(e.target.value)}
                />
                <Input
                  aria-label="Teléfono del contacto"
                  placeholder="595 981 123456"
                  value={nuevoTelefono}
                  onChange={(e) => setNuevoTelefono(e.target.value)}
                />
                <p className="text-xs text-text-3">
                  Con código de país (595 en Paraguay). Escribilo como quieras:
                  los espacios y el + se limpian solos.
                </p>
                <div className="flex gap-2">
                  <Button type="button" size="sm" disabled={busy} onClick={crearContacto}>
                    Crear y elegir
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setCreando(false)}
                  >
                    Volver a buscar
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <Input
                  id="cita-contacto"
                  placeholder="Buscar por nombre o teléfono"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                />
                {busqueda.trim().length >= MIN_BUSQUEDA && (
                  <div className="max-h-44 overflow-y-auto rounded-md border">
                    {buscando && resultados.length === 0 ? (
                      <p className="px-3 py-2 text-sm text-text-3">Buscando…</p>
                    ) : resultados.length === 0 ? (
                      <p className="px-3 py-2 text-sm text-text-3">Nadie con ese nombre.</p>
                    ) : (
                      resultados.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setElegido(c)}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
                        >
                          <span className="truncate">{etiqueta(c)}</span>
                          {c.phone && c.name ? (
                            <span className="shrink-0 text-xs text-text-3">{c.phone}</span>
                          ) : null}
                        </button>
                      ))
                    )}
                  </div>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setCreando(true);
                    setNuevoNombre(busqueda.trim());
                    setError(null);
                  }}
                >
                  No está: crearlo
                </Button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="cita-dia">Día</Label>
              <Input
                id="cita-dia"
                type="date"
                required
                value={day}
                onChange={(e) => setDay(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cita-hora">Hora</Label>
              <Input
                id="cita-hora"
                type="time"
                required
                step={300}
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </div>
          </div>

          {hayQueElegirAgenda(recursos) && (
            <div className="space-y-1.5">
              <Label htmlFor="cita-recurso">¿Con quién?</Label>
              <select
                id="cita-recurso"
                value={resourceId}
                onChange={(e) => setResourceId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:border-brand focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-soft"
              >
                <option value="">Sin asignar</option>
                {recursos.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {camposEsperados.map((campo) => (
            <div key={campo.clave} className="space-y-1.5">
              <Label htmlFor={`cita-${campo.clave}`}>{campo.etiqueta}</Label>
              <Input
                id={`cita-${campo.clave}`}
                maxLength={120}
                value={datos[campo.clave] ?? ""}
                onChange={(e) =>
                  setDatos((d) => ({ ...d, [campo.clave]: e.target.value }))
                }
              />
            </div>
          ))}

          <div className="space-y-1.5">
            <Label htmlFor="cita-nota">Nota (opcional)</Label>
            <Input
              id="cita-nota"
              value={notes}
              maxLength={200}
              placeholder="Llamó por teléfono; viene con el alumno"
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <p className="text-xs text-text-3">
            Hora de la zona del negocio ({timezone}). La duración es la de la
            agenda.
          </p>
        </div>

        {/* El error vive en el pie, no en el cuerpo: aparece al apretar
            «Agendar», y si scrolleara con el formulario podría quedar fuera de
            la vista justo cuando hay que leerlo. */}
        <div className="shrink-0 space-y-3 border-t px-5 pb-5 pt-4">
          {error && (
            <p role="alert" className="text-sm text-danger-text">
              {error}
            </p>
          )}

          {/* Un solo camino. Hubo una versión con «bloquear en vez de agendar»
              acá mismo y se quitó: un botón que lleva a OTRA acción, al lado
              del que confirma, es donde la gente se equivoca de clic — y
              equivocarse acá significa bloquear un horario creyendo que
              agendó. Bloquear está a un clic en la barra. */}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onCancel}>
              Cancelar
            </Button>
            <Button type="submit" disabled={busy || !elegido || !day || !time}>
              {busy ? "Agendando…" : "Agendar"}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
