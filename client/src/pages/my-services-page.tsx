import { BillingMigrationNotice } from "@/components/billing-migration-notice";

export default function MyServicesPage() {
  return (
    <div className="sh-page sh-v11-account-page sh-v11-my-services space-y-4">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-my-services-title">My Services</h1>
        <p className="text-sm text-muted-foreground mt-1">Your active services, logins, and status</p>
      </div>

      <BillingMigrationNotice />
    </div>
  );
}
