import { asc, desc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { costoDeIntento, preciosDelProveedor } from "@/server/ai/precios";
import { newId } from "@/lib/db/ids";
import {
  estadoDeOrganizacion,
  type EstadoOrganizacion,
} from "@/lib/tenant/estado";

/**
 * 108 — La cartera de clientes.
 *
 * Lo que muestra sale de columnas que ya existen desde la 104; el panel es una
 * cara para eso, no una vía nueva de leer ni de escribir.
 *
 * NO devuelve contactos, mensajes ni citas: el superadmin administra la
 * cartera, no lee las conversaciones de los clientes de nadie.
 */
export type FilaDelPadron = {
  id: string;
  nombre: string;
  slug: string | null;
  altaEn: Date;
  usuarios: number;
  pagadoHasta: Date | null;
  estado: EstadoOrganizacion;
  /** 109 — Los últimos cobros, para verlos sin salir del panel. */
  pagos: PagoDelHistorico[];
  /**
   * 123 — Supervisión. Números agregados, nunca contenido: el superadmin
   * administra la cartera y no lee las conversaciones de nadie. «Cuántas
   * esperan» es una cuenta; qué dicen, no se muestra ni se consulta.
   */
  supervision: Supervision;
  /** 146 — Si este cliente usa agenda por recurso. Lo prende el superadmin. */
  agendaResources: boolean;
};

export type Supervision = {
  /** Cuándo escribió por última vez un cliente suyo. `null` = nunca. */
  ultimaEntrante: Date | null;
  /** Conversaciones marcadas para atención humana, sin resolver. */
  esperandoPersona: number;
  /** Cómo está su llave de IA. `null` = no configuró ninguna. */
  estadoIa: "active" | "paused_invalid_token" | "paused_no_credit" | null;
  /** Tokens consumidos en el mes corriente (122). */
  tokensDelMes: number;
  /** Tokens del mes que se fueron en intentos que no sirvieron. */
  tokensDesperdiciados: number;
  /**
   * 161 — POR QUÉ se tiraron, que es lo que decide el arreglo.
   *
   * `formato`: el modelo contestó en prosa y no había JSON que sacar. Eso se
   * arregla en el prompt.
   * `esquema`: contestó JSON, pero con una forma que no encaja — una acción
   * que no existe, un campo que falta. Eso se arregla en el esquema o en
   * cómo se le explican las acciones.
   *
   * Sin esta distinción, «40% tirado» no dice dónde mirar.
   */
  tiradoPorFormato: number;
  tiradoPorEsquema: number;
  /**
   * 161 — Lo mismo, en plata. `null` = no se pudo poner precio.
   *
   * El dueño preguntó el 30-nov-2026 por qué su panel decía «13.747.063
   * tokens» cuando lo que necesitaba saber era que ese cliente le costaba
   * $350 al mes. Los tokens no son una unidad en la que nadie pueda decidir.
   *
   * Es un TECHO: `ai_usage` no distingue los tokens leídos de la caché del
   * proveedor, que valen una décima parte. Sirve para decidir, no para
   * facturar.
   */
  costoDelMesUsd: number | null;
  /** Costo medio por conversación del mes. `null` = sin precio o sin conversaciones. */
  costoPorConversacionUsd: number | null;
  /** Con qué modelo piensa. `null` = no configuró ninguno. */
  modelo: string | null;
  /** 161 — Presupuesto mensual en dólares. `null` = sin presupuesto, no avisa. */
  presupuestoUsd: number | null;
};

/** PURA — el costo medio por conversación. Sin conversaciones no hay media. */
export function costoMedio(
  costo: number | null,
  conversaciones: number
): number | null {
  if (costo === null || conversaciones <= 0) return null;
  return costo / conversaciones;
}

export async function listarPadron(): Promise<FilaDelPadron[]> {
  const db = getDb();
  const filas = await db
    .select({
      id: schema.organization.id,
      nombre: schema.organization.name,
      slug: schema.organization.slug,
      altaEn: schema.organization.createdAt,
      paidThrough: schema.organization.paidThrough,
      suspendedAt: schema.organization.suspendedAt,
      suspendedReason: schema.organization.suspendedReason,
      agendaResources: schema.organization.agendaResources,
      /*
       * Con los identificadores de Drizzle interpolados aquí dentro, la
       * subconsulta se generaba mal y devolvía 0 para TODOS los clientes —un
       * cero plausible, que es la peor clase de dato equivocado—. Con los
       * nombres literales de las columnas se genera el SQL que se pretendía.
       */
      usuarios: sql<number>`(
        select count(*) from "member" m
        where m."organization_id" = "organization"."id"
      )`.mapWith(Number),
      /*
       * 123 — Las mismas subconsultas literales que `usuarios`, y por el mismo
       * motivo: con identificadores de Drizzle interpolados el SQL sale mal y
       * devuelve ceros plausibles para todos.
       */
      ultimaEntrante: sql<Date | null>`(
        select max(m."created_at") from "message" m
        where m."organization_id" = "organization"."id" and m."direction" = 'in'
      )`,
      /*
       * 124 — Escaladas y que NADIE tomó todavía.
       *
       * La primera versión contaba toda conversación escalada, así que el
       * número no bajaba nunca: leerla en la bandeja no la cambia, y eso es
       * deliberado — si leer alcanzara, dos personas podrían leer la misma y
       * cada una suponer que la atendió la otra (119).
       *
       * Lo que la saca de esta cuenta es que alguien apriete «la tomé yo», o
       * que se reactive la IA. Las dos son decisiones explícitas; leer no lo
       * es.
       */
      esperandoPersona: sql<number>`(
        select count(*) from "conversation" c
        where c."organization_id" = "organization"."id"
          and c."handoff_at" is not null
          and c."taken_at" is null
      )`.mapWith(Number),
      estadoIa: sql<string | null>`(
        select a."status" from "ai_credentials" a
        where a."organization_id" = "organization"."id" limit 1
      )`,
      tokensDelMes: sql<number>`(
        select coalesce(sum(u."total_tokens"), 0) from "ai_usage" u
        where u."organization_id" = "organization"."id"
          and u."created_at" >= date_trunc('month', now())
      )`.mapWith(Number),
      tokensDesperdiciados: sql<number>`(
        select coalesce(sum(u."total_tokens"), 0) from "ai_usage" u
        where u."organization_id" = "organization"."id"
          and u."created_at" >= date_trunc('month', now())
          and u."resultado" <> 'ok'
      )`.mapWith(Number),
      tiradoPorFormato: sql<number>`(
        select coalesce(sum(u."total_tokens"), 0) from "ai_usage" u
        where u."organization_id" = "organization"."id"
          and u."created_at" >= date_trunc('month', now())
          and u."resultado" = 'sin_json'
      )`.mapWith(Number),
      tiradoPorEsquema: sql<number>`(
        select coalesce(sum(u."total_tokens"), 0) from "ai_usage" u
        where u."organization_id" = "organization"."id"
          and u."created_at" >= date_trunc('month', now())
          and u."resultado" = 'no_cumple_esquema'
      )`.mapWith(Number),
      // 161 — Conversaciones del mes, para el costo medio por conversación.
      conversacionesDelMes: sql<number>`(
        select count(*) from "conversation" c
        where c."organization_id" = "organization"."id"
          and c."created_at" >= date_trunc('month', now())
          and c."is_test" = false
      )`.mapWith(Number),
      presupuestoCentavos: schema.organization.aiBudgetCents,
      modelo: sql<string | null>`(
        select a."model" from "ai_credentials" a
        where a."organization_id" = "organization"."id" limit 1
      )`,
    })
    .from(schema.organization)
    .orderBy(asc(schema.organization.createdAt));

  /**
   * 161 — El gasto del mes, agrupado por modelo, en UNA consulta.
   *
   * Por modelo porque el precio es del modelo, y dos clientes pueden usar
   * uno distinto. Por entrada y salida por separado porque la salida cuesta
   * cinco veces más.
   */
  const usoPorModelo = await db
    .select({
      organizationId: schema.aiUsage.organizationId,
      model: schema.aiUsage.model,
      entrada: sql<number>`coalesce(sum(${schema.aiUsage.promptTokens}), 0)`.mapWith(Number),
      salida: sql<number>`coalesce(sum(${schema.aiUsage.completionTokens}), 0)`.mapWith(Number),
    })
    .from(schema.aiUsage)
    .where(sql`${schema.aiUsage.createdAt} >= date_trunc('month', now())`)
    .groupBy(schema.aiUsage.organizationId, schema.aiUsage.model);

  /**
   * Los precios los fija el proveedor, no nosotros. Si no contesta, esto
   * queda en `null` y el panel vuelve a mostrar tokens: un número inventado
   * sería una mentira con dos decimales.
   */
  const precios = await preciosDelProveedor();
  const costoPorOrg = new Map<string, number | null>();
  for (const u of usoPorModelo) {
    const actual = costoPorOrg.get(u.organizationId);
    if (actual === null) continue; // ya quedó sin precio por otro modelo
    const costo = costoDeIntento(precios?.get(u.model), {
      promptTokens: u.entrada,
      completionTokens: u.salida,
    });
    // Un solo modelo sin precio deja la fila entera sin precio. Sumar lo que
    // sí se pudo tasar daría un número más bajo que el real, y alguien lo
    // leería como si fuera el total.
    costoPorOrg.set(u.organizationId, costo === null ? null : (actual ?? 0) + costo);
  }

  // Todos los pagos de una vez: una consulta por cliente dentro de un bucle es
  // el camino más corto a un panel que tarda con veinte clientes.
  const pagos = await db
    .select({
      id: schema.payment.id,
      organizationId: schema.payment.organizationId,
      cobradoEn: schema.payment.cobradoEn,
      cubreDesde: schema.payment.cubreDesde,
      cubreHasta: schema.payment.cubreHasta,
      importeCentavos: schema.payment.importeCentavos,
      moneda: schema.payment.moneda,
      nota: schema.payment.nota,
      registradoPor: schema.payment.registradoPor,
    })
    .from(schema.payment)
    .orderBy(desc(schema.payment.cobradoEn));

  const porOrganizacion = new Map<string, PagoDelHistorico[]>();
  for (const p of pagos) {
    const { organizationId, ...resto } = p;
    const lista = porOrganizacion.get(organizationId) ?? [];
    lista.push(resto);
    porOrganizacion.set(organizationId, lista);
  }

  const ahora = new Date();
  return filas.map((f) => ({
    id: f.id,
    nombre: f.nombre,
    slug: f.slug,
    altaEn: f.altaEn,
    usuarios: f.usuarios,
    agendaResources: f.agendaResources,
    pagadoHasta: f.paidThrough,
    pagos: porOrganizacion.get(f.id) ?? [],
    supervision: {
      ultimaEntrante: f.ultimaEntrante ? new Date(f.ultimaEntrante) : null,
      esperandoPersona: f.esperandoPersona,
      estadoIa: (f.estadoIa as Supervision["estadoIa"]) ?? null,
      tokensDelMes: f.tokensDelMes,
      tokensDesperdiciados: f.tokensDesperdiciados,
      tiradoPorFormato: f.tiradoPorFormato,
      tiradoPorEsquema: f.tiradoPorEsquema,
      costoDelMesUsd: costoPorOrg.get(f.id) ?? (precios ? 0 : null),
      costoPorConversacionUsd: costoMedio(
        costoPorOrg.get(f.id) ?? (precios ? 0 : null),
        f.conversacionesDelMes
      ),
      modelo: f.modelo ?? null,
      presupuestoUsd:
        f.presupuestoCentavos === null ? null : f.presupuestoCentavos / 100,
    },
    estado: estadoDeOrganizacion(
      {
        paidThrough: f.paidThrough,
        suspendedAt: f.suspendedAt,
        suspendedReason: f.suspendedReason,
      },
      ahora
    ),
  }));
}

export type DatosDelPago = {
  /** Hasta cuándo cubre. Sin fecha, un mes desde donde terminaba el anterior. */
  hasta?: Date;
  importeCentavos: number;
  moneda: string;
  nota?: string;
  registradoPor: string;
};

/**
 * 109 — Registra un pago: guarda el HECHO y mueve el ESTADO, en una
 * transacción.
 *
 * Las dos cosas juntas o ninguna. Si se guardara el pago sin mover la fecha, el
 * cliente seguiría suspendido con el dinero cobrado; si se moviera la fecha sin
 * guardar el pago, el extracto mentiría.
 *
 * El periodo arranca donde terminaba el anterior, no hoy: un cliente que paga
 * con tres días de retraso no pierde esos tres días. Si venía sin fecha o ya
 * vencida hace mucho, arranca hoy.
 */
export async function registrarPago(
  organizationId: string,
  datos: DatosDelPago
): Promise<{ desde: Date; hasta: Date }> {
  const db = getDb();

  return await db.transaction(async (tx) => {
    const filas = await tx
      .select({ paidThrough: schema.organization.paidThrough })
      .from(schema.organization)
      .where(eq(schema.organization.id, organizationId))
      .limit(1);

    const hoy = new Date();
    const anterior = filas[0]?.paidThrough ?? null;
    const desde = anterior && anterior.getTime() > hoy.getTime() ? anterior : hoy;
    const hasta = datos.hasta ?? unMesDespuesDe(desde);

    await tx.insert(schema.payment).values({
      id: newId("payment"),
      organizationId,
      cobradoEn: hoy,
      cubreDesde: desde,
      cubreHasta: hasta,
      importeCentavos: datos.importeCentavos,
      moneda: datos.moneda,
      nota: datos.nota?.trim() || null,
      registradoPor: datos.registradoPor,
    });

    await tx
      .update(schema.organization)
      .set({ paidThrough: hasta })
      .where(eq(schema.organization.id, organizationId));

    return { desde, hasta };
  });
}

function unMesDespuesDe(d: Date): Date {
  const r = new Date(d);
  r.setMonth(r.getMonth() + 1);
  return r;
}

export type PagoDelHistorico = {
  id: string;
  cobradoEn: Date;
  cubreDesde: Date;
  cubreHasta: Date;
  importeCentavos: number;
  moneda: string;
  nota: string | null;
  registradoPor: string;
};

/** El histórico de un cliente, del más reciente al más viejo. */
export async function historicoDePagos(
  organizationId: string
): Promise<PagoDelHistorico[]> {
  return await getDb()
    .select({
      id: schema.payment.id,
      cobradoEn: schema.payment.cobradoEn,
      cubreDesde: schema.payment.cubreDesde,
      cubreHasta: schema.payment.cubreHasta,
      importeCentavos: schema.payment.importeCentavos,
      moneda: schema.payment.moneda,
      nota: schema.payment.nota,
      registradoPor: schema.payment.registradoPor,
    })
    .from(schema.payment)
    .where(eq(schema.payment.organizationId, organizationId))
    .orderBy(desc(schema.payment.cobradoEn));
}

/**
 * Suspensión MANUAL. Pagar no la levanta: la quita quien la puso. Es una causa
 * distinta del impago y se resuelve por separado (104).
 */
export async function suspender(
  organizationId: string,
  motivo: string
): Promise<void> {
  await getDb()
    .update(schema.organization)
    .set({ suspendedAt: new Date(), suspendedReason: motivo.trim() || null })
    .where(eq(schema.organization.id, organizationId));
}

export async function levantarSuspension(organizationId: string): Promise<void> {
  await getDb()
    .update(schema.organization)
    .set({ suspendedAt: null, suspendedReason: null })
    .where(eq(schema.organization.id, organizationId));
}

/**
 * El registro de lo que hace el superadmin.
 *
 * Al log del servidor y no a una tabla: es lo que Coolify ya recoge y conserva,
 * y una tabla de auditoría que nadie consulta es trabajo sin lector. Si algún
 * día hace falta consultarla desde el panel, entonces sí merece su tabla.
 *
 * Sin datos de clientes: quién, qué, sobre qué organización y cuándo.
 */
export function registrar(
  autor: string,
  accion: string,
  organizationId: string,
  detalle?: string
): void {
  console.info(
    `[plataforma] ${new Date().toISOString()} · ${autor} · ${accion} · ${organizationId}` +
      (detalle ? ` · ${detalle}` : "")
  );
}

/**
 * 136 — Los miembros de cada organización, para que el superadmin elija A QUIÉN
 * le genera el enlace de acceso.
 *
 * Antes `enlaceDeAcceso` filtraba por rol y hacía `.limit(1)` SIN `ORDER BY`:
 * con dos administradores devolvía uno indeterminado. Y como generar un enlace
 * invalida el anterior de esa persona, se le podía romper el acceso a un
 * compañero creyendo que uno se lo generaba a sí mismo.
 *
 * Va aparte de `listarPadron()` a propósito: aquella consulta ya carga cinco
 * subconsultas literales y sumarle un join de miembros la volvería frágil por
 * una lista que se lee de a una organización por vez.
 */
export type MiembroDelPadron = {
  memberId: string;
  nombre: string;
  correo: string;
  rol: string;
};

export async function miembrosDeCartera(): Promise<
  Record<string, MiembroDelPadron[]>
> {
  const db = getDb();
  const filas = await db
    .select({
      organizationId: schema.member.organizationId,
      memberId: schema.member.id,
      rol: schema.member.role,
      nombre: schema.user.name,
      correo: schema.user.email,
    })
    .from(schema.member)
    .innerJoin(schema.user, eq(schema.member.userId, schema.user.id))
    .orderBy(schema.member.organizationId, schema.user.email);

  const porOrg: Record<string, MiembroDelPadron[]> = {};
  for (const f of filas) {
    (porOrg[f.organizationId] ??= []).push({
      memberId: f.memberId,
      nombre: f.nombre,
      correo: f.correo,
      rol: f.rol,
    });
  }
  return porOrg;
}
