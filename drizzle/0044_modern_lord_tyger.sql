CREATE TABLE "repaso_enviado" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"kind" text NOT NULL,
	"periodo" text NOT NULL,
	"sent_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "ad_spend_owner_phone" text;--> statement-breakpoint
ALTER TABLE "repaso_enviado" ADD CONSTRAINT "repaso_enviado_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "repaso_enviado_uq" ON "repaso_enviado" USING btree ("organization_id","kind","periodo");