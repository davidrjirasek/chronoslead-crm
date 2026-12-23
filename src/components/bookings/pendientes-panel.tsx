"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoneyCents, parseMoneyToCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { CitaPendiente } from "@/server/agenda/queries";

/**
 * 174 — Las entrevistas que ya pasaron y nadie cerró.
 *
 * El 23-dic-2026 Cerritos tenía 34 citas en 30 días y 24 sin desenlace: cero
 * realizadas, cero ausencias, asistencia incalculable. Marcarlas se podía
 * desde la 015 —el cajón de la cita tiene los dos botones— pero había que
 * cazarlas una por una en el calendario, y nadie lo hace 24 veces.
 *
 * Y una entrevista no termina en «asistió»: termina en venta o no. Por eso la
 * fila hace las DOS preguntas, una después de la otra, sin salir de acá. Ese
 * es el puente entre la agenda y la plata: sin él, Resultados nunca sabe qué
 * dejó la pauta.
 *
 * El botón de la venta lleva el NOMBRE que cada negocio le puso a su etapa
 * ganada —«Cliente», «Matriculado»—, así la pregunta tiene sentido en cada
 * casa sin configurar nada aparte.
 */

type Paso = "asistencia" | "resultado" | "monto";

export function PendientesPanel({
  pendientes,
  etapaGanada,
  moneda,
  onMarcar,
  onGanado,
}: {
  pendientes: CitaPendiente[];
  /** null si el negocio no tiene etapa ganada: no se ofrece marcar la venta. */
  etapaGanada: { id: string; name: string } | null;
  moneda: string;
  onMarcar: (id: string, status: "realizada" | "no_show") => Promise<boolean>;
  onGanado: (leadId: string, amountCents: number | null) => Promise<boolean>;
}) {
  const [abierto, setAbierto] = useState(false);
  const [trabajando, setTrabajando] = useState<string | null>(null);
  /** Filas ya resueltas en esta tanda: salen de la lista sin recargar. */
  const [listas, setListas] = useState<Set<string>>(new Set());
  const [paso, setPaso] = useState<Record<string, Paso>>({});
  const [texto, setTexto] = useState<Record<string, string>>({});

  const visibles = pendientes.filter((b) => !listas.has(b.id));
  if (visibles.length === 0) return null;

  const cerrarFila = (id: string) =>
    setListas((xs) => new Set(xs).add(id));

  async function asistencia(b: CitaPendiente, status: "realizada" | "no_show") {
    setTrabajando(b.id);
    const ok = await onMarcar(b.id, status);
    setTrabajando(null);
    if (!ok) return;
    // Solo tiene sentido preguntar por la venta si asistió y hay a quién
    // moverle la etapa. Si no, la fila ya cumplió.
    if (status === "realizada" && b.leadId && etapaGanada) {
      setPaso((p) => ({ ...p, [b.id]: "resultado" }));
    } else {
      cerrarFila(b.id);
    }
  }

  async function ganado(b: CitaPendiente, cents: number | null) {
    if (!b.leadId) return;
    setTrabajando(b.id);
    const ok = await onGanado(b.leadId, cents);
    setTrabajando(null);
    if (ok) cerrarFila(b.id);
  }

  const n = visibles.length;

  return (
    <section
      aria-label="Citas sin desenlace"
      className="border-b border-warning-soft bg-warning-tint px-4 py-3 sm:px-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">
            {n === 1
              ? "1 cita ya pasó y no sabemos qué pasó"
              : `${n} citas ya pasaron y no sabemos qué pasó`}
          </p>
          <p className="text-xs text-warning-text">
            Marcá si asistieron y si terminó en venta. Sin eso no hay asistencia
            ni se puede saber qué dejó la pauta.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant={abierto ? "ghost" : "outline"}
          onClick={() => setAbierto(!abierto)}
        >
          {abierto ? "Ocultar" : "Revisarlas"}
        </Button>
      </div>

      {abierto && (
        <ul className="mt-3 max-h-80 space-y-1.5 overflow-y-auto pr-1">
          {visibles.map((b) => {
            const estado = paso[b.id] ?? "asistencia";
            const ocupado = trabajando === b.id;
            const escrito = texto[b.id] ?? "";
            const cents = escrito.trim() ? parseMoneyToCents(escrito) : null;
            const invalido = escrito.trim().length > 0 && cents === null;
            return (
              <li
                key={b.id}
                className={cn(
                  "flex flex-wrap items-center justify-between gap-2 rounded-md border bg-popover px-3 py-2",
                  ocupado && "opacity-50"
                )}
              >
                <span className="min-w-0 text-sm">
                  <span className="font-medium">
                    {b.contact?.name?.trim() || "Sin nombre"}
                  </span>
                  <span className="text-text-3">
                    {" · "}
                    {b.weekday} {b.date} a las {b.time}
                  </span>
                </span>

                {estado === "asistencia" && (
                  <span className="flex shrink-0 gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={trabajando !== null}
                      onClick={() => void asistencia(b, "realizada")}
                    >
                      Asistió
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={trabajando !== null}
                      onClick={() => void asistencia(b, "no_show")}
                    >
                      No asistió
                    </Button>
                  </span>
                )}

                {estado === "resultado" && etapaGanada && (
                  <span className="flex shrink-0 flex-wrap items-center gap-2">
                    <span className="text-xs text-text-3">¿Cómo terminó?</span>
                    <Button
                      type="button"
                      size="sm"
                      disabled={trabajando !== null}
                      onClick={() => setPaso((p) => ({ ...p, [b.id]: "monto" }))}
                    >
                      {etapaGanada.name}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={trabajando !== null}
                      onClick={() => cerrarFila(b.id)}
                    >
                      Todavía no
                    </Button>
                  </span>
                )}

                {estado === "monto" && (
                  <span className="flex shrink-0 flex-wrap items-center gap-2">
                    <Input
                      aria-label={`Monto de ${b.contact?.name?.trim() || "la venta"}`}
                      inputMode="decimal"
                      placeholder="Monto"
                      className="h-8 w-32"
                      value={escrito}
                      onChange={(e) =>
                        setTexto((t) => ({ ...t, [b.id]: e.target.value }))
                      }
                    />
                    <span className="text-xs text-text-3">
                      {invalido
                        ? "No se entiende"
                        : cents === null
                          ? "Podés dejarlo vacío"
                          : formatMoneyCents(cents, moneda)}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      disabled={trabajando !== null || invalido}
                      onClick={() => void ganado(b, cents)}
                    >
                      Guardar
                    </Button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
