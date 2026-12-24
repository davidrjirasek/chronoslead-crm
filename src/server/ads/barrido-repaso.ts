import { eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getSettings } from "@/server/agenda/settings";
import { avisarRepaso, plantillaDeRepaso } from "@/server/ads/aviso-de-repaso";
import {
  citasSinCerrar,
  inversionSinCargar,
  lineaDeCitas,
  lineaDeInversion,
  liberarRepaso,
  reservarRepaso,
  semanaDe,
} from "@/server/ads/repaso";

/**
 * 174 — El barrido del repaso semanal.
 *
 * Mismo patrón que la 142: dentro del proceso, sin colas externas
 * (constitución II), y lo fiable no es el proceso sino la MARCA en la base.
 *
 * Corre cada hora en vez de cada cinco minutos: un repaso semanal no necesita
 * precisión de minutos, y una vuelta barata que casi siempre no hace nada es
 * mejor que una cara que casi siempre no hace nada.
 */

/** Cada cuánto mira si toca. */
const INTERVALO_MS = 60 * 60 * 1000;

type Estado = { timer: NodeJS.Timeout | null; corriendo: boolean };

const globalForRepaso = globalThis as unknown as { __chronosRepaso?: Estado };

function estado(): Estado {
  if (!globalForRepaso.__chronosRepaso) {
    globalForRepaso.__chronosRepaso = { timer: null, corriendo: false };
  }
  return globalForRepaso.__chronosRepaso;
}

export function iniciarRepasoSemanal(): void {
  const e = estado();
  if (e.timer) return;
  e.timer = setInterval(() => void tandaDeRepaso(), INTERVALO_MS);
  e.timer.unref?.();
  void tandaDeRepaso();
}

export function detenerRepasoSemanal(): void {
  const e = estado();
  if (e.timer) clearInterval(e.timer);
  e.timer = null;
}

/** Las organizaciones vivas. Una suspendida no recibe recordatorios. */
async function organizacionesActivas() {
  return getDb()
    .select({
      id: schema.organization.id,
      alertPhone: schema.organization.alertPhone,
      alertName: schema.organization.alertName,
      ownerPhone: schema.organization.adSpendOwnerPhone,
      ownerId: schema.organization.adSpendOwnerId,
    })
    .from(schema.organization)
    .where(isNull(schema.organization.suspendedAt));
}

async function nombreDe(userId: string | null): Promise<string | null> {
  if (!userId) return null;
  const filas = await getDb()
    .select({ name: schema.user.name })
    .from(schema.user)
    .where(eq(schema.user.id, userId))
    .limit(1);
  return filas[0]?.name ?? null;
}

/**
 * Una vuelta. Nunca lanza: un fallo en una organización no puede dejar sin
 * repaso a las demás ni tumbar el proceso.
 */
export async function tandaDeRepaso(ahora: Date = new Date()): Promise<void> {
  const e = estado();
  if (e.corriendo) return;
  e.corriendo = true;
  try {
    const periodo = semanaDe(ahora);
    for (const org of await organizacionesActivas()) {
      try {
        await repasoDeUna(org, periodo, ahora);
      } catch (err) {
        console.error(`[repaso] ${org.id}: la vuelta falló — ${err}`);
      }
    }
  } finally {
    e.corriendo = false;
  }
}

type Org = Awaited<ReturnType<typeof organizacionesActivas>>[number];

async function repasoDeUna(org: Org, periodo: string, ahora: Date) {
  /**
   * Cada aviso mira SU plantilla. Si una está aprobada y la otra no, la
   * aprobada igual sale: todo o nada castigaría a quien sí puede recibirla.
   *
   * Y sin plantilla no se reserva nada: reservar y fallar dejaría al cliente
   * sin repaso toda la semana por algo que no es un fallo — la aprobación de
   * Meta tarda días, y el día que llegue esto se enciende solo.
   */
  // --- Citas sin cerrar → a quien atiende -----------------------------------
  const plantillaCitas = await plantillaDeRepaso(org.id, "citas");
  if (org.alertPhone && plantillaCitas) {
    const n = await citasSinCerrar(org.id, ahora);
    // Sin citas vencidas no se recuerda nada: avisar de algo que no pasó
    // enseña a ignorar los avisos, y el día que importe tampoco se lee.
    if (n > 0 && (await reservarRepaso(org.id, "citas", periodo))) {
      const salio = await avisarRepaso({
        organizationId: org.id,
        telefono: org.alertPhone,
        nombre: org.alertName,
        linea: lineaDeCitas(n),
        plantillaId: plantillaCitas,
      });
      // Si no salió, se suelta la marca: dentro de una hora se reintenta.
      // Perder el aviso por toda la semana es peor que mandarlo dos veces.
      if (!salio) await liberarRepaso(org.id, "citas", periodo);
    }
  }

  // --- Inversión sin cargar → al responsable designado -----------------------
  // Sin responsable con teléfono no se avisa a nadie. Mandárselo al dueño «por
  // las dudas» es justo lo que convierte un aviso útil en ruido.
  const plantillaInversion = await plantillaDeRepaso(org.id, "inversion");
  if (org.ownerPhone && plantillaInversion) {
    const settings = await getSettings(org.id);
    const { falta, conversaciones } = await inversionSinCargar(
      org.id,
      settings.timezone,
      ahora
    );
    if (falta && (await reservarRepaso(org.id, "inversion", periodo))) {
      const salio = await avisarRepaso({
        organizationId: org.id,
        telefono: org.ownerPhone,
        nombre: await nombreDe(org.ownerId),
        linea: lineaDeInversion(conversaciones),
        plantillaId: plantillaInversion,
      });
      if (!salio) await liberarRepaso(org.id, "inversion", periodo);
    }
  }
}
