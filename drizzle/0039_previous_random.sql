CREATE TABLE "archivo_del_negocio" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"nombre" text NOT NULL,
	"media_asset_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "archivo_del_negocio" ADD CONSTRAINT "archivo_del_negocio_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "archivo_del_negocio" ADD CONSTRAINT "archivo_del_negocio_media_asset_id_media_asset_id_fk" FOREIGN KEY ("media_asset_id") REFERENCES "public"."media_asset"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "archivo_negocio_org_idx" ON "archivo_del_negocio" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "archivo_negocio_org_nombre_uq" ON "archivo_del_negocio" USING btree ("organization_id",lower("nombre"));