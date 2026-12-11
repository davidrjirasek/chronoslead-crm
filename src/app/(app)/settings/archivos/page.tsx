import { ArchivosCard } from "@/components/settings/archivos-card";

export const dynamic = "force-dynamic";

/**
 * 166 — Los archivos que el negocio reparte.
 *
 * La lista la trae el cliente: cambia cada vez que se sube o se quita algo, y
 * pintarla en el servidor obligaría a refrescar la página entera en cada
 * gesto.
 */
export default function ArchivosSettingsPage() {
  return (
    <div className="max-w-2xl space-y-6">
      <ArchivosCard />
    </div>
  );
}
