CREATE TABLE "streamexec_links" (
	"user_id" varchar PRIMARY KEY NOT NULL,
	"link_key" text,
	"linked_at" timestamp,
	"connect_state" text,
	"connect_state_expires_at" timestamp,
	"email_link_tried_at" timestamp,
	"email_link_blocked" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "streamexec_links" ADD CONSTRAINT "streamexec_links_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;