/**
 * 167 — Si esta instancia tiene la lista de precios semanal.
 *
 * Misma decisión que la agenda (015) y los canales (ADR-001): el código viaja
 * siempre en `main` y lo que decide si EXISTE para el usuario es una variable
 * de despliegue. Hoy la enciende una sola instancia, Blulory, que recibe cada
 * lunes un Excel con su inventario. El multicliente no la tiene: ni pestaña,
 * ni rutas (404), ni mención en el prompt.
 *
 * Se lee de `process.env` directo, no por `getEnv()`, por la misma razón que
 * `agendaEnabled()`: preguntar si una feature existe no puede depender de que
 * TODO el entorno valide.
 */

const ON_VALUES = new Set(["on", "1", "true", "si", "sí", "yes"]);

export function parseListaPreciosFlag(raw: string | undefined): boolean {
  return ON_VALUES.has((raw ?? "").trim().toLowerCase());
}

export function listaPreciosEnabled(): boolean {
  return parseListaPreciosFlag(process.env.LISTA_PRECIOS);
}

/** 404 y no 403: con la bandera apagada la superficie no existe, no está prohibida. */
export function listaPreciosDisabledResponse(): Response {
  return new Response(null, { status: 404 });
}
