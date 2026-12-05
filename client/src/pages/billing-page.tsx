import { useQuery } from "@tanstack/react-query";
import { liveQueryOptions } from "@/lib/queryClient";
import { BillingSummaryView, type BillingSummary } from "@/components/billing-summary";
import { WhmcsProfileCard } from "@/components/whmcs-profile-card";

export default function BillingPage() {
  const { data, isLoading } = useQuery<BillingSummary>({
    queryKey: ["/api/billing"],
    ...liveQueryOptions,
  });

  return (
    <div className="sh-page sh-v11-account-page sh-v11-billing-page space-y-6">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-billing-title">Billing</h1>
        <p className="text-sm text-muted-foreground mt-1">Your invoices, payments, and account balance</p>
      </div>

      <BillingSummaryView data={data} isLoading={isLoading} context="customer" />

      <WhmcsProfileCard />
    </div>
  );
}
