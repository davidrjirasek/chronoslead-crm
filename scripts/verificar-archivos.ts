/**
 * 166 — Verificación del catálogo de archivos contra la base real.
 *
 * Prueba el recorrido completo del lado servidor: crear, listar, resolver el
 * asset, impedir el nombre repetido, y borrar llevándose los bytes. Las
 * pruebas unitarias simulan la base; esto la usa de verdad.
 *
 *   corepack pnpm exec tsx scripts/verificar-archivos.ts
 */
import { existsSync } from "node:fs";
import { getDb, schema } from "@/lib/db";
import {
  ArchivoError,
  assetDeArchivo,
  borrarArchivo,
  crearArchivo,
  listarArchivos,
} from "@/server/archivos/catalogo";
import { mediaFilePath } from "@/server/whatsapp/media";

let fallos = 0;
function comprobar(ok: boolean, descripcion: string): void {
  console.log(`  ${ok ? "✓" : "✗"} ${descripcion}`);
  if (!ok) fallos++;
}

async function main(): Promise<void> {
  const db = getDb();
  const orgs = await db
    .select({ id: schema.organization.id, slug: schema.organization.slug })
    .from(schema.organization)
    .limit(2);
  const a = orgs[0];
  const b = orgs[1];
  if (!a || !b) {
    console.error("Hacen falta DOS organizaciones sembradas para probar el aislamiento.");
    process.exit(1);
  }
  console.log(`\nOrganizaciones: «${a.slug}» y «${b.slug}»\n`);

  const pdf = Buffer.from("%PDF-1.4 catálogo de prueba");

  // 1) Crear.
  const creado = await crearArchivo({
    organizationId: a.id,
    nombre: "Catálogo 2027 (prueba 166)",
    data: pdf,
    mimeType: "application/pdf",
    fileName: "catalogo.pdf",
  });
  comprobar(!!creado.id, "se crea el archivo");

  // 2) Los bytes están en el disco.
  const asset = await assetDeArchivo(a.id, creado.id);
  comprobar(!!asset, "se resuelve su asset");
  const ruta = asset ? mediaFilePath(a.id, asset.assetId) : "";
  comprobar(!!ruta && existsSync(ruta), "los bytes quedaron en el volumen");

  // 3) Aparece en el listado de SU organización.
  const deA = await listarArchivos(a.id);
  comprobar(
    deA.some((x) => x.id === creado.id),
    "aparece en el listado de su organización"
  );

  // 4) NO aparece en el de la otra. Esta es la comprobación que importa.
  const deB = await listarArchivos(b.id);
  comprobar(
    !deB.some((x) => x.id === creado.id),
    "NO aparece en el listado de la otra organización"
  );

  // 5) Y no se resuelve desde la otra ni con su id exacto.
  const robado = await assetDeArchivo(b.id, creado.id);
  comprobar(robado === null, "no se resuelve desde la otra organización ni con su id exacto");

  // 6) El nombre repetido se rechaza con un mensaje entendible.
  let mensaje = "";
  try {
    await crearArchivo({
      organizationId: a.id,
      nombre: "catálogo 2027 (PRUEBA 166)", // misma cosa en otra capitalización
      data: pdf,
      mimeType: "application/pdf",
    });
  } catch (e) {
    mensaje = e instanceof ArchivoError ? e.message : String(e);
  }
  comprobar(/Ya hay un archivo llamado/.test(mensaje), "rechaza el nombre repetido");

  // 7) Borrar se lleva la fila Y los bytes.
  const borrado = await borrarArchivo(a.id, creado.id);
  comprobar(borrado, "se borra");
  comprobar(!existsSync(ruta), "el borrado se llevó también los bytes del disco");
  const tras = await listarArchivos(a.id);
  comprobar(!tras.some((x) => x.id === creado.id), "ya no figura en el listado");

  console.log(
    fallos === 0
      ? "\n✓ Todo en orden.\n"
      : `\n✗ ${fallos} comprobación(es) fallaron.\n`
  );
  process.exit(fallos === 0 ? 0 : 1);
}

void main();
