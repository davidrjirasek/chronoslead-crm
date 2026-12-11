/**
 * 166 — El candado: qué archivo se manda, y cuándo NO se manda ninguno.
 *
 * Esta función es el motivo de la spec. Un cliente puede tener un catálogo
 * SIN precios —el que se comparte— y otro CON precios y margen mayorista —el
 * que no debe salir nunca—. Mandar el equivocado una sola vez no se recupera:
 * el archivo ya está en el teléfono de otra persona.
 *
 * Por eso resuelve por coincidencia y NUNCA por parecido. Sin coincidencia
 * devuelve `null` y quien llama degrada a texto. «El más parecido» es
 * exactamente el error que no se puede permitir.
 */

export type ArchivoResoluble = { id: string; nombre: string };

/**
 * Resuelve el nombre que devolvió el modelo contra los archivos de SU
 * organización: exacto → minúsculas → sin un paréntesis final.
 *
 * Los tres intentos son los mismos que `resolveStage`, y por el mismo motivo
 * medido: un modelo chico copia las aclaraciones que ve junto al nombre. Lo
 * que NO hay —y es deliberado— es ningún paso de similitud.
 */
export function resolverArchivo(
  pedido: string,
  archivos: ArchivoResoluble[]
): ArchivoResoluble | null {
  const limpio = pedido.trim();
  if (!limpio) return null;

  const exacto = archivos.find((a) => a.nombre === limpio);
  if (exacto) return exacto;

  const enMinusculas = limpio.toLowerCase();
  const porMinusculas = archivos.find(
    (a) => a.nombre.toLowerCase() === enMinusculas
  );
  if (porMinusculas) return porMinusculas;

  /**
   * Un paréntesis de más no puede costar el envío, igual que en las etapas.
   * Se recorta SOLO uno final: un archivo que de verdad se llame «Catálogo
   * 2027 (sin precios)» ya resolvió en los dos intentos anteriores.
   */
  const sinParentesis = enMinusculas.replace(/\s*\([^()]*\)\s*$/, "").trim();
  if (!sinParentesis || sinParentesis === enMinusculas) return null;
  return (
    archivos.find((a) => a.nombre.toLowerCase() === sinParentesis) ?? null
  );
}

/**
 * ¿El pedido es ambiguo entre varios archivos?
 *
 * El caso real: «Catálogo 2027» y «Catálogo 2027 mayorista». Si el modelo
 * devuelve «catálogo» a secas, hay dos candidatos y elegir uno es apostar
 * con el archivo que no debe salir. Preguntar cuesta un mensaje; acertar por
 * casualidad cuesta el margen de un cliente.
 *
 * Solo se consulta cuando `resolverArchivo` ya devolvió `null`: una
 * coincidencia exacta no es ambigua aunque otros nombres la contengan.
 */
export function candidatosAmbiguos(
  pedido: string,
  archivos: ArchivoResoluble[]
): ArchivoResoluble[] {
  const limpio = pedido.trim().toLowerCase();
  if (limpio.length < 3) return [];
  const contienen = archivos.filter((a) =>
    a.nombre.toLowerCase().includes(limpio)
  );
  return contienen.length > 1 ? contienen : [];
}
