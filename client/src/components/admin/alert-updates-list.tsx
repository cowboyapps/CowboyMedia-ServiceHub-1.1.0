import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Edit } from "lucide-react";
import type { AlertUpdate } from "@shared/schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ClickableImage } from "@/components/image-lightbox";
import { RichTextContent } from "@/components/rich-text-content";
import { alertStatusLabel } from "@/lib/status-meta";
import { ALERT_STATUS_COLORS } from "./alert-posting-contract";

export function AlertUpdatesList({ alertId, canManage, onEditUpdate }: {
  alertId: string; canManage: boolean; onEditUpdate: (update: AlertUpdate) => void;
}) {
  const { data: updates, isLoading } = useQuery<AlertUpdate[]>({ queryKey: ["/api/alerts", alertId, "updates"] });
  if (isLoading) return <Skeleton className="h-16 mt-2" />;
  if (!updates?.length) return <p className="text-xs text-muted-foreground text-center py-4">No updates yet</p>;
  return <div className="border-t pt-3 mt-2">
    {updates.map((update, index) => {
      const dotColor = update.status === "resolved" ? "bg-emerald-500" : update.status === "monitoring" ? "bg-blue-500" : update.status === "identified" ? "bg-amber-500" : "bg-red-500";
      return <div key={update.id} className="relative flex gap-4 pb-4 last:pb-0 group" data-testid={`alert-update-entry-${update.id}`}>
        <div className="flex flex-col items-center flex-shrink-0">
          <span className={`w-2.5 h-2.5 rounded-full mt-1 ring-2 ring-background ${dotColor}`} aria-hidden="true" />
          {index !== updates.length - 1 && <span className="w-px flex-1 bg-border mt-1.5" aria-hidden="true" />}
        </div>
        <div className="min-w-0 flex-1 -mt-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="outline" className={`text-[10px] font-semibold capitalize ${ALERT_STATUS_COLORS[update.status] || ""}`} data-testid={`badge-alert-update-status-${update.id}`}>{alertStatusLabel(update.status)}</Badge>
            <span className="text-xs text-muted-foreground">{format(new Date(update.createdAt), "MMM d, h:mm a")}</span>
            {canManage && <Button size="icon" variant="ghost" aria-label="Edit update" className="h-6 w-6 ml-auto flex-shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity" onClick={() => onEditUpdate(update)} data-testid={`button-edit-update-${update.id}`}>
              <Edit className="w-3.5 h-3.5" />
            </Button>}
          </div>
          <RichTextContent content={update.message} className="text-xs mt-1.5" testId={`text-alert-update-message-${update.id}`} />
          {update.imageUrl && <ClickableImage src={update.imageUrl} alt="Update image" className="max-h-24 rounded-md mt-2" />}
        </div>
      </div>;
    })}
  </div>;
}
