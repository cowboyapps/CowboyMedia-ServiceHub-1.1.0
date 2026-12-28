import { Link } from "wouter";
import { Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MyStreamexecServices } from "@/components/streamexec";

export default function MyServicesPage() {
  return (
    <div className="sh-page sh-v11-account-page sh-v11-my-services space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-my-services-title">My Services</h1>
          <p className="text-sm text-muted-foreground mt-1">Your active services, logins, and status</p>
        </div>
        <Button asChild variant="outline" size="sm" data-testid="link-my-invoices">
          <Link href="/billing"><Receipt className="w-3.5 h-3.5 mr-2" />My Invoices</Link>
        </Button>
      </div>

      <MyStreamexecServices />
    </div>
  );
}
