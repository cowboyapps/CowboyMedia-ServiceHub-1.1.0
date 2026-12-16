import { ExternalLink, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const ACCOUNT_PORTAL_URL = "https://login.cowboymedia.net";

export function BillingMigrationNotice() {
  return (
    <section
      className="rounded-xl border border-primary/35 bg-card overflow-hidden"
      data-testid="card-billing-migration-notice"
    >
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-border">
        <h2 className="text-sm font-semibold flex items-center gap-3">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary">
            <RefreshCw className="h-[18px] w-[18px]" />
          </span>
          New billing system in progress
        </h2>
        <Badge
          variant="secondary"
          className="text-[11px] font-medium bg-primary/15 text-primary"
          data-testid="badge-billing-migration"
        >
          StreamExec
        </Badge>
      </div>
      <div className="p-5 space-y-4">
        <p className="text-sm text-muted-foreground leading-relaxed" data-testid="text-billing-migration-body">
          We are currently in the process of integrating with our new billing system. To access your
          account for now, please visit{" "}
          <a
            href={ACCOUNT_PORTAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary font-medium underline underline-offset-4 hover:opacity-90 break-all"
            data-testid="link-billing-migration-url"
          >
            {ACCOUNT_PORTAL_URL}
          </a>
        </p>
        <div>
          <Button asChild className="w-full sm:w-auto" data-testid="button-billing-migration-portal">
            <a href={ACCOUNT_PORTAL_URL} target="_blank" rel="noopener noreferrer">
              Access your account
              <ExternalLink className="w-4 h-4 ml-2" />
            </a>
          </Button>
        </div>
      </div>
    </section>
  );
}
