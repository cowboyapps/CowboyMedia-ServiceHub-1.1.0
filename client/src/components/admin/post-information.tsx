import { useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth";

export function PostInformation() {
  const [open, setOpen] = useState(false);
  const { hasPermission } = useAuth();
  const alerts = hasPermission("alerts.view") && hasPermission("alerts.manage");
  const updates = hasPermission("service_updates.view") && hasPermission("service_updates.manage");
  if (!alerts && !updates) return null;
  return <><Button onClick={() => setOpen(true)} data-testid="button-post-information">Post information</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
      <DialogHeader><DialogTitle>Post information</DialogTitle><DialogDescription>Choose the kind of information to publish. Nothing is posted until you confirm in the editor.</DialogDescription></DialogHeader>
      <div className="space-y-3 text-sm">
        {alerts && <><Link className="block rounded-md border p-3 hover:bg-muted" href="/admin?tab=alerts&compose=new" onClick={() => setOpen(false)}>New service alert</Link>
          <Link className="block rounded-md border p-3 hover:bg-muted" href="/admin?tab=alerts" onClick={() => setOpen(false)}>Update existing alert<span className="block text-xs text-muted-foreground">Choose Post Update beside the active incident.</span></Link></>}
        {updates && <Link className="block rounded-md border p-3 hover:bg-muted" href="/admin?tab=service-updates&compose=new" onClick={() => setOpen(false)}>General service update</Link>}
      </div>
    </DialogContent></Dialog></>;
}
