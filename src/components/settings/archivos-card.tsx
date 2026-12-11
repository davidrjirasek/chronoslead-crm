"use client";

import { useEffect, useRef, useState } from "react";
import { FileUp, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type Archivo = {
  id: string;
  nombre: string;
  mimeType: string | null;
  fileName: string | null;
  fileSize: number | null;
};

/**
 * 166 — Los archivos que el negocio reparte.
 *
 * El NOMBRE es lo importante de esta pantalla: es con el que el agente lo va a
 * buscar cuando alguien lo pida. Por eso se pide antes de elegir el archivo y
 * no después, y por eso el campo explica para qué sirve.
 */
export function ArchivosCard() {
  const input = useRef<HTMLInputElement>(null);
  const [archivos, setArchivos] = useState<Archivo[]>([]);
  const [nombre, setNombre] = useState("");
  const [cargando, setCargando] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/settings/archivos").catch(() => null);
      if (res?.ok) setArchivos((await res.json()).archivos ?? []);
      setCargando(false);
    })();
  }, []);

  async function subir(file: File) {
    setError(null);
    setOcupado(true);
    const form = new FormData();
    form.append("file", file);
    form.append("nombre", nombre.trim());
    const res = await fetch("/api/settings/archivos", {
      method: "POST",
      body: form,
    }).catch(() => null);
    setOcupado(false);
    if (!res?.ok) {
      const cuerpo = await res?.json().catch(() => null);
      setError(cuerpo?.message ?? "No se pudo subir el archivo");
      return;
    }
    const { archivo } = await res.json();
    setArchivos((prev) => [...prev, archivo]);
    setNombre("");
  }

  async function quitar(a: Archivo) {
    if (
      !confirm(
        `¿Quitar «${a.nombre}»? El agente va a dejar de poder enviarlo, y el archivo se borra del servidor.`
      )
    ) {
      return;
    }
    setError(null);
    setOcupado(true);
    const res = await fetch(`/api/settings/archivos/${a.id}`, {
      method: "DELETE",
    }).catch(() => null);
    setOcupado(false);
    if (!res?.ok) {
      setError("No se pudo quitar el archivo");
      return;
    }
    setArchivos((prev) => prev.filter((x) => x.id !== a.id));
  }

  const puedeSubir = nombre.trim().length > 0 && !ocupado;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Archivos del negocio</CardTitle>
        <p className="text-sm text-text-3">
          Lo que el agente puede compartir cuando se lo piden: tu catálogo, un
          brochure, el menú. Solo envía los que estén en esta lista.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {cargando ? (
          <p className="text-sm text-text-3">Cargando…</p>
        ) : archivos.length === 0 ? (
          <p className="text-sm text-text-3">
            Todavía no hay archivos cargados. Mientras la lista esté vacía, el
            agente no ofrece enviar ninguno.
          </p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {archivos.map((a) => (
              <li
                key={a.id}
                className="flex items-center gap-3 px-3 py-2 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{a.nombre}</p>
                  <p className="truncate text-xs text-text-3">
                    {a.fileName ?? "archivo"}
                    {a.fileSize ? ` · ${pesoLegible(a.fileSize)}` : ""}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={ocupado}
                  onClick={() => void quitar(a)}
                  aria-label={`Quitar ${a.nombre}`}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}

        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor="archivo-nombre">
            Nombre del archivo
          </label>
          <Input
            id="archivo-nombre"
            value={nombre}
            maxLength={120}
            placeholder="Catálogo 2027"
            onChange={(e) => setNombre(e.target.value)}
          />
          <p className="text-xs text-text-3">
            Es el nombre con el que el agente lo busca. Poné el que usaría un
            cliente al pedirlo, no el del archivo en tu computadora.
          </p>
        </div>

        <input
          ref={input}
          type="file"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void subir(f);
          }}
        />

        <Button
          variant="secondary"
          disabled={!puedeSubir}
          onClick={() => input.current?.click()}
        >
          <FileUp className="h-4 w-4" />
          {ocupado ? "Subiendo…" : "Elegir archivo y subir"}
        </Button>

        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}

function pesoLegible(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
