import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Check, ChevronDown, Copy, ExternalLink, Eye, EyeOff, KeyRound, Loader2, Plus, Receipt } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient, liveQueryOptions } from "@/lib/queryClient";
import { BillingMigrationNotice } from "@/components/billing-migration-notice";

type State = "unconfigured" | "disconnected" | "rate_limited" | "unavailable" | "ok";

interface Service {
  id: string;
  name: string;
  status: string;
  trial: boolean;
  billing_cycle: string;
  price: number;
  next_due_date: string | null;
  username: string | null;
  password: string | null;
  dns: string | null;
}

interface Invoice {
  id: string;
  number: string;
  status: string;
  total: number;
  date: string | null;
  due_date: string | null;
}

interface Payload {
  state: State;
  currency?: string;
  signIn?: boolean;
  services?: Service[];
  invoices?: Invoice[];
}

export const INVITE_NOTE =
  "Before you can connect, you must have already created your billing account using the email invite you received.";

const CYCLES: Record<string, string> = {
  monthly: "Monthly", quarterly: "Quarterly", semiannual: "Semiannual", annual: "Annual", trial: "Trial",
};

function money(amount: number, currency = "USD"): string {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
}

function date(value: string | null): string {
  if (!value) return "—";
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

const words = (value: string) => value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, " ");

const refresh = () =>
  queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("/api/streamexec/") });

export function ConnectAccountButton() {
  const { toast } = useToast();
  const connect = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/streamexec/connect")).json() as Promise<{ url: string }>,
    onSuccess: ({ url }) => window.location.assign(url),
    onError: () => toast({ title: "We couldn't start the connection. Please try again.", variant: "destructive" }),
  });
  return (
    <Button onClick={() => connect.mutate()} disabled={connect.isPending} data-testid="button-connect-account">
      {connect.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
      Connect my account
    </Button>
  );
}

const SIGN_IN_ERRORS: Record<string, string> = {
  sign_in_off: "This isn't available from ServiceHub right now.",
  invoice_not_found: "We couldn't find that invoice.",
  rate_limited: "Too many requests. Wait a minute and try again.",
  not_linked: "Your account is no longer connected.",
};

/** Asks for a fresh one-time address on every tap and never keeps it. */
function useOpenStreamexec() {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const open = async (target: { to: "services" | "invoices" | "order" } | { invoiceId: string }) => {
    // Open the tab during the tap, or the browser blocks it after the request.
    const tab = window.open("about:blank", "_blank");
    if (tab) tab.opener = null;
    setBusy(true);
    let result = "unavailable";
    try {
      const data = await (await apiRequest("POST", "/api/streamexec/sign-in", target)).json();
      result = data.result;
      if (result === "ok") {
        if (tab) tab.location.href = data.url;
        else window.location.assign(data.url);
        return;
      }
    } catch {
      // handled below
    } finally {
      setBusy(false);
    }
    tab?.close();
    toast({ title: SIGN_IN_ERRORS[result] ?? "We couldn't open that right now. Please try again.", variant: "destructive" });
    if (result === "not_linked" || result === "sign_in_off") void refresh();
  };
  return { open, busy };
}

/** Loading, fallback, connect and error states shared by both lists. */
function Gate({ data, isLoading, children }: { data?: Payload; isLoading: boolean; children: (data: Payload) => JSX.Element }) {
  if (isLoading) return <Skeleton className="h-32 rounded-xl" data-testid="streamexec-loading" />;
  if (data?.state === "ok") return children(data);
  if (data?.state === "unconfigured") return <BillingMigrationNotice />;
  const disconnected = data?.state === "disconnected";
  return (
    <section className="rounded-xl border border-card-border bg-card px-5 py-10 text-center space-y-3" data-testid={`streamexec-${data?.state ?? "unavailable"}`}>
      <KeyRound className="w-9 h-9 mx-auto text-muted-foreground" />
      <p className="text-sm text-muted-foreground">
        {disconnected
          ? "Connect your billing account to see your services and invoices."
          : data?.state === "rate_limited"
            ? "Too many requests. Wait a minute and try again."
            : "We couldn't load your account right now. Please try again in a few minutes."}
      </p>
      {disconnected && <p className="text-sm font-medium" data-testid="text-invite-note">{INVITE_NOTE}</p>}
      {disconnected ? <ConnectAccountButton /> : <Button variant="outline" onClick={() => void refresh()}>Try again</Button>}
    </section>
  );
}

function Field({ label, value, secret, id }: { label: string; value: string | null; secret?: boolean; id: string }) {
  const { toast } = useToast();
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value!);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
      toast({ title: `${label} copied` });
    } catch {
      toast({ title: `Couldn't copy ${label.toLowerCase()}`, variant: "destructive" });
    }
  };
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`text-sm truncate ${secret ? "font-mono" : ""}`} data-testid={`text-service-${label.toLowerCase()}-${id}`}>
          {!value ? "Not set" : secret && !revealed ? "••••••••••••" : value}
        </p>
      </div>
      {value && (
        <div className="flex gap-1 shrink-0">
          {secret && (
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setRevealed((v) => !v)} aria-label={revealed ? "Hide password" : "Show password"}>
              {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </Button>
          )}
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={copy} aria-label={`Copy ${label.toLowerCase()}`}>
            {copied ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
          </Button>
        </div>
      )}
    </div>
  );
}

function ServiceRow({ service, currency, signIn }: { service: Service; currency?: string; signIn?: boolean }) {
  const [open, setOpen] = useState(false);
  const external = useOpenStreamexec();
  const trial = service.trial || service.billing_cycle === "trial";
  return (
    <div className="px-5 py-3.5" data-testid={`card-active-service-${service.id}`}>
      <button type="button" className="w-full flex items-center justify-between gap-3 text-left" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <div className="min-w-0">
          <p className="font-medium text-sm truncate">{service.name}</p>
          <p className="text-xs text-muted-foreground">
            {CYCLES[service.billing_cycle] ?? service.billing_cycle} · {money(service.price, currency)}
            {service.next_due_date ? ` · Next due ${date(service.next_due_date)}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {trial && <Badge variant="secondary" data-testid={`badge-trial-${service.id}`}>Trial</Badge>}
          <Badge
            variant="outline"
            className={
              service.status === "active" ? "bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/30"
              : service.status === "suspended" ? "bg-destructive/15 text-destructive border-destructive/30"
              : "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30"
            }
          >
            {words(service.status)}
          </Badge>
          <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
        </div>
      </button>
      {open && (
        <div className="mt-3 pt-3 border-t space-y-3">
          <Field label="Username" value={service.username} id={service.id} />
          <Field label="Password" value={service.password} secret id={service.id} />
          <Field label="DNS" value={service.dns} id={service.id} />
          {signIn && (
            <div className="flex gap-2">
              <Button size="sm" variant="outline" className="flex-1" disabled={external.busy} onClick={() => external.open({ to: "services" })} data-testid={`button-renew-${service.id}`}>
                Renew <ExternalLink className="w-3.5 h-3.5 ml-2" />
              </Button>
              <Button size="sm" className="flex-1" disabled={external.busy} onClick={() => external.open({ to: "invoices" })} data-testid={`button-pay-${service.id}`}>
                Pay <ExternalLink className="w-3.5 h-3.5 ml-2" />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function MyStreamexecServices() {
  const { data, isLoading } = useQuery<Payload>({ queryKey: ["/api/streamexec/services"], ...liveQueryOptions, gcTime: 0 });
  const external = useOpenStreamexec();
  return (
    <Gate data={data} isLoading={isLoading}>
      {({ services = [], currency, signIn }) => (
        <section className="rounded-xl border border-card-border bg-card overflow-hidden" data-testid="my-active-services">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-border">
            <h2 className="text-sm font-semibold">Your services</h2>
            {signIn && (
              <Button size="sm" variant="outline" disabled={external.busy} onClick={() => external.open({ to: "order" })} data-testid="button-order-service">
                <Plus className="w-3.5 h-3.5 mr-2" /> Order a new service
              </Button>
            )}
          </div>
          {services.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">You don't have any services right now.</p>
          ) : (
            <div className="divide-y divide-border">
              {services.map((s) => <ServiceRow key={s.id} service={s} currency={currency} signIn={signIn} />)}
            </div>
          )}
        </section>
      )}
    </Gate>
  );
}

export function MyInvoices() {
  const { data, isLoading } = useQuery<Payload>({ queryKey: ["/api/streamexec/invoices"], ...liveQueryOptions, gcTime: 0 });
  const external = useOpenStreamexec();
  return (
    <Gate data={data} isLoading={isLoading}>
      {({ invoices = [], currency, signIn }) => (
        <section className="rounded-xl border border-card-border bg-card overflow-hidden" data-testid="my-invoices">
          <div className="px-5 py-4 border-b border-border flex items-center gap-2">
            <Receipt className="w-4 h-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold">My Invoices</h2>
          </div>
          {invoices.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">You don't have any invoices yet.</p>
          ) : (
            <div className="divide-y divide-border">
              {[...invoices].sort((a, b) => String(b.date).localeCompare(String(a.date))).map((invoice) => (
                <div
                  key={invoice.id}
                  className={`px-5 py-3.5 space-y-2 border-l-4 ${
                    invoice.status === "overdue" ? "border-l-destructive bg-destructive/10"
                    : invoice.status === "unpaid" ? "border-l-amber-500 bg-amber-500/10"
                    : "border-l-transparent"
                  }`}
                  data-testid={`row-invoice-${invoice.id}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-medium text-sm">{invoice.number}</p>
                    <p className="font-semibold text-sm">{money(invoice.total, currency)}</p>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-muted-foreground">Date {date(invoice.date)} · Due {date(invoice.due_date)}</p>
                    <Badge variant={invoice.status === "overdue" ? "destructive" : "outline"}>{words(invoice.status)}</Badge>
                  </div>
                  {signIn && (
                    <Button size="sm" variant="outline" disabled={external.busy} onClick={() => external.open({ invoiceId: invoice.id })} data-testid={`button-view-pay-${invoice.id}`}>
                      View / Pay <ExternalLink className="w-3.5 h-3.5 ml-2" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </Gate>
  );
}
