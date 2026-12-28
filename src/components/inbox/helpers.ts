/** Utilidades de presentación de la bandeja. */

export function formatTime(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) {
    return d.toLocaleTimeString("es-MX", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  return d.toLocaleDateString("es-MX", { day: "numeric", month: "short" });
}

/** 024 — Lo mismo, para plazos de días: «5 días», «1 día 3h», «7h 20m». */
export function formatRemainingLong(ms: number): string {
  const totalH = Math.floor(ms / 3_600_000);
  const d = Math.floor(totalH / 24);
  if (d >= 2) return `${d} días`;
  if (d === 1) return `1 día ${totalH - 24}h`;
  return formatRemaining(ms);
}

export function formatRemaining(ms: number): string {
  const totalMin = Math.floor(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

const MEDIA_LABELS: Record<string, string> = {
  image: "Imagen",
  audio: "Audio",
  video: "Video",
  document: "Documento",
  sticker: "Sticker",
  location: "Ubicación",
  contacts: "Contacto compartido",
  template: "Plantilla",
};

export function mediaLabel(type: string): string {
  return MEDIA_LABELS[type] ?? "Contenido";
}

/** 008 — Tamaño humano de un adjunto. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * 028 — Los canales en una frase: «WhatsApp», «WhatsApp o Instagram»,
 * «WhatsApp, Instagram o Messenger».
 */
export function channelList(labels: readonly string[]): string {
  if (labels.length <= 1) return labels[0] ?? "";
  return `${labels.slice(0, -1).join(", ")} o ${labels[labels.length - 1]}`;
}

/** 028 — El texto de la bandeja vacía, con los canales encendidos. */
export function emptyInboxDescription(labels: readonly string[]): string {
  if (labels.length <= 1) {
    return "Cuando alguien escriba a tu número de WhatsApp, su conversación aparecerá aquí en tiempo real.";
  }
  return `Cuando alguien te escriba por ${channelList(labels)}, su conversación aparecerá aquí en tiempo real.`;
}

export function previewText(preview: string | null): string {
  if (!preview) return "";
  return MEDIA_LABELS[preview] ? `📎 ${MEDIA_LABELS[preview]}` : preview;
}

/**
 * 178 — «Mías»: las conversaciones que tomó el usuario actual («La tomo yo»,
 * 119). Se compara por id, no por nombre: dos vendedores pueden llamarse
 * igual, y el nombre guardado es el de aquel momento. Sin usuario (o sin id
 * guardado) nada es de nadie.
 */
export function esMia(
  c: { tomadaPor: { id: string | null } | null },
  currentUserId: string | null | undefined
): boolean {
  if (!currentUserId) return false;
  return c.tomadaPor?.id === currentUserId;
}

/** 178 — Una persona que tomó conversaciones, con cuántas lleva. */
export type Asesor = { id: string; nombre: string; count: number };

/**
 * 178 — «Tomadas por»: quiénes tomaron conversaciones en la bandeja cargada,
 * únicos por id, ordenados por nombre y con su contador. Lo pidió el gerente
 * comercial de Blulory: «Mías» le sirve al vendedor; él necesita ver las de
 * CADA vendedor para saber cuántas tomó cada uno. Se ignoran las que nadie
 * tomó y las que no guardaron id (con el nombre solo no se puede filtrar).
 * Si la misma persona aparece con dos nombres (se renombró), gana el de la
 * toma más reciente.
 */
export function asesoresDe(
  conversaciones: readonly {
    tomadaPor: { id: string | null; nombre: string; cuando: string } | null;
  }[]
): Asesor[] {
  const porId = new Map<string, Asesor & { cuando: string }>();
  for (const c of conversaciones) {
    const t = c.tomadaPor;
    if (!t || !t.id) continue;
    const visto = porId.get(t.id);
    if (!visto) {
      porId.set(t.id, { id: t.id, nombre: t.nombre, count: 1, cuando: t.cuando });
    } else {
      visto.count += 1;
      if (t.cuando > visto.cuando) {
        visto.nombre = t.nombre;
        visto.cuando = t.cuando;
      }
    }
  }
  return [...porId.values()]
    .map(({ id, nombre, count }) => ({ id, nombre, count }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es") || a.id.localeCompare(b.id));
}

/** 178 — Si la conversación la tomó la persona con ese id. Por id, nunca por nombre. */
export function tomadaPorAsesor(
  c: { tomadaPor: { id: string | null } | null },
  asesorId: string | null | undefined
): boolean {
  if (!asesorId) return false;
  return c.tomadaPor?.id === asesorId;
}
