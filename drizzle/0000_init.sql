CREATE TABLE "leads" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"roastId" text NOT NULL,
	"email" text,
	"whatsapp" text,
	"contactOptIn" boolean DEFAULT false NOT NULL,
	"hallOfFlameOptIn" boolean DEFAULT false NOT NULL,
	"lang" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "roasts" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"url" text NOT NULL,
	"domain" text NOT NULL,
	"lang" text NOT NULL,
	"tone" text NOT NULL,
	"score" integer NOT NULL,
	"breakdown" jsonb NOT NULL,
	"speedUnknown" boolean NOT NULL,
	"findings" jsonb NOT NULL,
	"roast" jsonb NOT NULL,
	"hasScreenshot" boolean DEFAULT false NOT NULL,
	"screenshotUrl" text,
	"model" text NOT NULL,
	"costUsd" double precision NOT NULL,
	"durationMs" integer NOT NULL,
	"previousRoastId" text
);
--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_roastId_roasts_id_fk" FOREIGN KEY ("roastId") REFERENCES "public"."roasts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "leads_created_idx" ON "leads" USING btree ("createdAt");--> statement-breakpoint
CREATE INDEX "leads_roast_idx" ON "leads" USING btree ("roastId");--> statement-breakpoint
CREATE INDEX "roasts_domain_created_idx" ON "roasts" USING btree ("domain","createdAt");