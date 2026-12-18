"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { DiaConHorarios } from "@/lib/bookings/agendar-publico";
import { agendarAction, type EstadoDeAgenda } from "./actions";

/**
 * 170 — Los tres pasos que tenía el pop-up anterior, en el mismo orden:
 * advertencia, calendario, datos. Y la confirmación al final.
 *
 * **Por qué la advertencia va primero y no al lado del botón de enviar.** El
 * colegio no puede hacer la entrevista si el alumno postulante no vino, y para
 * entonces ya hay dos personas esperando y un turno quemado. Que sea lo
 * primero que se lee, y que no se pueda avanzar sin marcarla, es el punto de
 * toda la pantalla.
 *
 * La casilla se vuelve a comprobar en el servidor: lo que decide el navegador
 * no decide nada.
 */

const GRADOS = [
  "Maternal",
  "Pre Jardín",
  "Jardín",
  "Preescolar",
  "1.º Grado",
  "2.º Grado",
  "3.º Grado",
  "4.º Grado",
  "5.º Grado",
  "6.º Grado",
  "7.º Grado",
  "8.º Grado",
  "9.º Grado",
];

const PLANES = ["Plan Standard", "Plan Full", "Todavía no sé"];

const inicial: EstadoDeAgenda = { paso: "formulario", error: null };

export function AgendarForm({ dias }: { dias: DiaConHorarios[] }) {
  const [estado, action, pending] = useActionState(agendarAction, inicial);
  const [acepto, setAcepto] = useState(false);
  const [elegido, setElegido] = useState<string | null>(null);
  const [diaAbierto, setDiaAbierto] = useState<string | null>(dias[0]?.dia ?? null);

  // Si el hueco se ocupó mientras completaba, el servidor devuelve la lista
  // nueva: se usa esa, no la que se pintó al cargar la página.
  const disponibles = estado.paso === "formulario" && estado.dias ? estado.dias : dias;

  if (estado.paso === "listo") {
    return (
      <div
        data-testid="agendar-ok"
        className="rounded-lg border bg-popover p-6 text-center"
      >
        <h2 className="text-lg font-bold">Tu entrevista quedó agendada</h2>
        <p className="mt-2 text-[15px]">{estado.cuando}</p>
        <p className="mt-4 text-sm text-text-3">
          Te esperamos junto con el alumno postulante. Vas a recibir un
          recordatorio una hora antes.
        </p>
      </div>
    );
  }

  if (disponibles.length === 0) {
    return (
      <div className="rounded-lg border bg-popover p-6 text-center">
        <h2 className="text-lg font-bold">No hay horarios disponibles</h2>
        <p className="mt-2 text-sm text-text-3">
          Por ahora no quedan turnos para entrevistas. Escribinos por WhatsApp y
          te avisamos apenas se abran nuevos.
        </p>
      </div>
    );
  }

  const dia = disponibles.find((d) => d.dia === diaAbierto) ?? disponibles[0]!;

  return (
    <form action={action} className="space-y-6">
      {/* Paso 1 — la advertencia */}
      <section className="rounded-lg border-l-4 border-l-warning bg-warning-soft p-4">
        <h2 className="text-[15px] font-bold">
          Es obligatoria la presencia del alumno postulante
        </h2>
        <p className="mt-1 text-sm">
          No podemos realizar la entrevista si el alumno no se encuentra
          presente. Asisten el padre, la madre o el encargado junto con él.
        </p>
        <label className="mt-3 flex cursor-pointer items-start gap-2 text-sm">
          <input
            type="checkbox"
            name="confirmaPresencia"
            checked={acepto}
            onChange={(e) => setAcepto(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0"
          />
          <span>
            He leído y confirmo que asistiré a la entrevista acompañado/a del
            alumno postulante.
          </span>
        </label>
      </section>

      {/* Paso 2 — el calendario. Deshabilitado hasta aceptar. */}
      {/* Apagado hasta aceptar. `inert` y no `aria-disabled`: una sección no
          admite ese atributo, y además `inert` lo saca también del teclado y
          del lector de pantalla, que es lo que de verdad se quiere. */}
      <section inert={!acepto} className={acepto ? "" : "opacity-40"}>
        <h2 className="mb-2 text-[15px] font-bold">Elegí el día y la hora</h2>

        <div className="flex gap-2 overflow-x-auto pb-2">
          {disponibles.map((d) => (
            <button
              key={d.dia}
              type="button"
              onClick={() => {
                setDiaAbierto(d.dia);
                setElegido(null);
              }}
              className={`shrink-0 rounded-md border px-3 py-2 text-sm ${
                d.dia === dia.dia ? "border-brand bg-brand-soft font-medium" : ""
              }`}
            >
              {d.etiqueta}
            </button>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {dia.horarios.map((h) => (
            <button
              key={h.startUtc}
              type="button"
              onClick={() => setElegido(h.startUtc)}
              className={`rounded-md border px-2 py-2 text-sm tabular-nums ${
                elegido === h.startUtc
                  ? "border-brand bg-brand-soft font-medium"
                  : ""
              }`}
            >
              {h.hora}
            </button>
          ))}
        </div>
        <input type="hidden" name="startUtc" value={elegido ?? ""} />
      </section>

      {/* Paso 3 — los datos */}
      <section inert={!elegido} className={elegido ? "space-y-3" : "space-y-3 opacity-40"}>
        <h2 className="text-[15px] font-bold">Tus datos</h2>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="nombre">Nombre</Label>
            <Input id="nombre" name="nombre" maxLength={120} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="apellido">Apellido</Label>
            <Input id="apellido" name="apellido" maxLength={120} required />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="telefono">Teléfono</Label>
          <Input id="telefono" name="telefono" placeholder="595 981 123456" required />
          <p className="text-xs text-text-3">
            Con el código del país (595 en Paraguay).
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="alumno">Nombre del alumno postulante</Label>
          <Input id="alumno" name="alumno" maxLength={120} required />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="grado">Grado o curso al que ingresaría</Label>
            <select
              id="grado"
              name="grado"
              required
              defaultValue=""
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:border-brand focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-soft"
            >
              <option value="" disabled>
                Elegí uno
              </option>
              {GRADOS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="plan">Plan de interés</Label>
            <select
              id="plan"
              name="plan"
              required
              defaultValue=""
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:border-brand focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-soft"
            >
              <option value="" disabled>
                Elegí uno
              </option>
              {PLANES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {estado.paso === "formulario" && estado.error && (
        <p role="alert" className="text-sm text-danger-text">
          {estado.error}
        </p>
      )}

      <Button type="submit" className="w-full" disabled={pending || !acepto || !elegido}>
        {pending ? "Agendando…" : "Agendar mi entrevista"}
      </Button>
    </form>
  );
}
