"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoneyCents, parseMoneyToCents } from "@/lib/money";
import type { FilaDeInversion } from "@/server/ads/inversion";

/**
 * 174 — Cuánto se invirtió en pauta, cargado a mano.
 *
 * La spec 019 dejó el gasto fuera de Resultados a propósito: pedía la API de
 * Marketing de Meta. Esto lo trae sin terceros, que es lo que responde HOY la
 * pregunta del dueño —«cuánto invertí, cuánto gané»— y lo que el conector
 * automático reemplazará mañana sin cambiar el tablero.
 *
 * Dos cosas que parecen la misma y no lo son:
 *  - **Quién cargó cada fila**: sale de la sesión, nadie lo elige.
 *  - **Quién es el responsable**: se elige una vez, y es lo único que permite
 *    recordarle a alguien que NO cargó. Sin fila no hay nombre que deducir.
 */

type Miembro = { id: string; name: string; email: string };
type Responsable = Miembro & { phone: string | null };

export function InversionSection() {
  const [filas, setFilas] = useState<FilaDeInversion[]>([]);
  const [miembros, setMiembros] = useState<Miembro[]>([]);
  const [responsable, setResponsable] = useState<string>("");
  const [telefono, setTelefono] = useState("");
  const [moneda, setMoneda] = useState("USD");
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [monto, setMonto] = useState("");
  const [nota, setNota] = useState("");

  const cargar = useCallback(async () => {
    const res = await fetch("/api/settings/inversion").catch(() => null);
    if (!res?.ok) {
      setCargando(false);
      return;
    }
    const d = (await res.json()) as {
      filas: FilaDeInversion[];
      responsable: Responsable | null;
      miembros: Miembro[];
      moneda: string;
    };
    setFilas(d.filas);
    setMiembros(d.miembros);
    setResponsable(d.responsable?.id ?? "");
    setTelefono(d.responsable?.phone ?? "");
    setMoneda(d.moneda);
    setCargando(false);
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const cents = monto.trim() ? parseMoneyToCents(monto) : null;
  const montoInvalido = monto.trim().length > 0 && cents === null;
  const puedeGuardar = Boolean(desde) && cents !== null && cents > 0 && !guardando;

  async function agregar() {
    setGuardando(true);
    setError(null);
    const res = await fetch("/api/settings/inversion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        startDay: desde,
        endDay: hasta || null,
        amountCents: cents,
        note: nota.trim() || null,
      }),
    }).catch(() => null);
    setGuardando(false);
    if (!res?.ok) {
      const d = (await res?.json().catch(() => null)) as
        | { error?: { message?: string } }
        | null;
      setError(d?.error?.message ?? "No se pudo guardar");
      return;
    }
    setDesde("");
    setHasta("");
    setMonto("");
    setNota("");
    await cargar();
  }

  async function quitar(id: string) {
    await fetch("/api/settings/inversion", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
    }).catch(() => null);
    await cargar();
  }

  async function guardarResponsable(userId: string, phone: string) {
    await fetch("/api/settings/inversion", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ userId: userId || null, phone: phone || null }),
    }).catch(() => null);
  }

  if (cargando) return null;

  return (
    <section className="space-y-4 rounded-lg border bg-popover p-5">
      <div>
        <h3 className="text-[15px] font-bold">Inversión en pauta</h3>
        <p className="mt-1 text-sm text-text-3">
          Cuánto se puso en Meta y desde cuándo. Resultados lo muestra al lado de
          lo ganado. Si no hay nada cargado, el retorno no se calcula: un número
          sobre datos incompletos es peor que ninguno.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="inv-desde">Desde</Label>
          <Input
            id="inv-desde"
            type="date"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="inv-hasta">Hasta</Label>
          <Input
            id="inv-hasta"
            type="date"
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
          />
          <p className="text-xs text-text-3">Vacío = sigue corriendo</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="inv-monto">Monto</Label>
          <Input
            id="inv-monto"
            inputMode="decimal"
            placeholder="0"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
          />
          <p className="text-xs text-text-3">
            {montoInvalido
              ? "No se entiende"
              : cents === null
                ? moneda
                : formatMoneyCents(cents, moneda)}
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="inv-nota">Qué campaña (opcional)</Label>
          <Input
            id="inv-nota"
            maxLength={120}
            placeholder="Admisiones 2027"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
          />
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Button type="button" disabled={!puedeGuardar} onClick={() => void agregar()}>
          {guardando ? "Guardando…" : "Agregar"}
        </Button>
        {error && (
          <p role="alert" className="text-sm text-danger-text">
            {error}
          </p>
        )}
      </div>

      {filas.length > 0 && (
        <ul className="divide-y rounded-md border">
          {filas.map((f) => (
            <li
              key={f.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
            >
              <span className="min-w-0">
                <span className="font-medium">
                  {formatMoneyCents(f.amountCents, f.currency)}
                </span>
                <span className="text-text-3">
                  {" · "}
                  {f.startDay} a {f.endDay ?? "hoy"}
                  {f.note ? ` · ${f.note}` : ""}
                  {f.loadedByName ? ` · cargó ${f.loadedByName}` : ""}
                </span>
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => void quitar(f.id)}
              >
                Quitar
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className="space-y-1.5 border-t pt-4">
        <Label htmlFor="inv-responsable">Quién tiene que cargarla</Label>
        <select
          id="inv-responsable"
          value={responsable}
          onChange={(e) => {
            setResponsable(e.target.value);
            void guardarResponsable(e.target.value, telefono);
          }}
          className="flex h-9 w-full max-w-sm rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:border-brand focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-soft"
        >
          <option value="">Nadie: no recordar</option>
          {miembros.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name && m.name !== m.email ? `${m.name} · ${m.email}` : m.email}
            </option>
          ))}
        </select>
        {responsable && (
          <div className="space-y-1.5 pt-2">
            <Label htmlFor="inv-tel">Su WhatsApp</Label>
            <Input
              id="inv-tel"
              className="max-w-sm"
              placeholder="+595 981 123456"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              onBlur={() => void guardarResponsable(responsable, telefono)}
            />
          </div>
        )}
        <p className="text-xs text-text-3">
          Una vez por semana se le avisa si entraron conversaciones por anuncio
          y el mes no tiene inversión cargada. Solo si de verdad pasó: avisar de
          algo que no ocurrió enseña a ignorar los avisos. Sin alguien elegido
          —o sin su número— no se avisa a nadie.
        </p>
      </div>
    </section>
  );
}
