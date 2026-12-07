ALTER TABLE "alert_updates" ADD COLUMN "customer_summary" text;--> statement-breakpoint
ALTER TABLE "alert_updates" ADD COLUMN "customer_action" text;--> statement-breakpoint
ALTER TABLE "alert_updates" ADD COLUMN "customer_action_detail" text;--> statement-breakpoint
ALTER TABLE "alert_updates" ADD COLUMN "next_update_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "service_alerts" ADD COLUMN "customer_summary" text;--> statement-breakpoint
ALTER TABLE "service_alerts" ADD COLUMN "customer_action" text;--> statement-breakpoint
ALTER TABLE "service_alerts" ADD COLUMN "customer_action_detail" text;--> statement-breakpoint
ALTER TABLE "service_alerts" ADD COLUMN "next_update_at" timestamp with time zone;