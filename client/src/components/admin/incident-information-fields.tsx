import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export const emptyIncidentFields = { customerSummary: "", customerAction: "unspecified", customerActionDetail: "", nextUpdateAt: "" };
export type IncidentFields = typeof emptyIncidentFields;
export function informationPayload(value: IncidentFields) {
  return { ...value, nextUpdateAt: value.nextUpdateAt ? new Date(value.nextUpdateAt).toISOString() : "" };
}
export function IncidentInformationFields({ value, onChange }: { value: IncidentFields; onChange: (value: IncidentFields) => void }) {
  return <fieldset className="space-y-3 rounded-md border p-3">
    <legend className="text-sm font-medium">Customer explanation</legend>
    <div><Label htmlFor="incident-summary">Concise customer summary</Label><Input id="incident-summary" maxLength={280} value={value.customerSummary} onChange={e => onChange({ ...value, customerSummary: e.target.value })} /></div>
    <div><Label htmlFor="incident-action">Customer action</Label><select id="incident-action" className="w-full rounded-md border bg-background p-2 text-sm" value={value.customerAction} onChange={e => onChange({ ...value, customerAction: e.target.value })}>
      <option value="unspecified">Not specified</option><option value="none">No action needed</option><option value="required">Action required</option>
    </select></div>
    <div><Label htmlFor="incident-action-detail">Action details {value.customerAction === "required" ? "(required)" : "(optional)"}</Label><Textarea id="incident-action-detail" maxLength={500} required={value.customerAction === "required"} value={value.customerActionDetail} onChange={e => onChange({ ...value, customerActionDetail: e.target.value })} /></div>
    <div><Label htmlFor="incident-next-update">Optional next-update estimate</Label><Input id="incident-next-update" type="datetime-local" value={value.nextUpdateAt} onChange={e => onChange({ ...value, nextUpdateAt: e.target.value })} />
      <p className="text-xs text-muted-foreground">Your time zone: {Intl.DateTimeFormat().resolvedOptions().timeZone}. Leave blank if no estimate is known. Each update replaces earlier guidance.</p></div>
  </fieldset>;
}
