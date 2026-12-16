import { BillingMigrationNotice } from "@/components/billing-migration-notice";

export default function BillingPage() {
  return (
    <div className="sh-page sh-v11-account-page sh-v11-billing-page space-y-6">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-billing-title">Billing</h1>
        <p className="text-sm text-muted-foreground mt-1">Your invoices, payments, and account balance</p>
      </div>

      <BillingMigrationNotice />
    </div>
  );
}
