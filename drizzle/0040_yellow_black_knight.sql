CREATE TABLE "lista_precios_carga" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"tipo" text NOT NULL,
	"origen_id" text,
	"file_name" text,
	"file_size" integer,
	"storage_path" text,
	"vigente_desde" text NOT NULL,
	"cotizacion" integer NOT NULL,
	"gastos_usd" integer NOT NULL,
	"modelos" jsonb NOT NULL,
	"agotados" jsonb NOT NULL,
	"resumen" jsonb NOT NULL,
	"bloques" jsonb NOT NULL,
	"cargado_por_id" text,
	"cargado_por_etiqueta" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lista_precios_carga" ADD CONSTRAINT "lista_precios_carga_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lista_precios_carga" ADD CONSTRAINT "lista_precios_carga_cargado_por_id_user_id_fk" FOREIGN KEY ("cargado_por_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lista_precios_carga_org_fecha_idx" ON "lista_precios_carga" USING btree ("organization_id","created_at");