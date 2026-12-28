import { useState } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useModalSlot } from "@/lib/modal-queue";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/brand-logo";
import { INVITE_NOTE } from "@/components/streamexec";

// One-time popup telling customers they can now connect the new billing system.
export function StreamexecAnnouncement() {
  const { user } = useAuth();
  const [location, navigate] = useLocation();
  const [closedFor, setClosedFor] = useState<string | null>(null);
  // New customers finish the welcome tour first.
  const eligible = user?.role === "customer" && !!user.onboardingTourCompletedAt;
  const { data } = useQuery<{ announce: boolean }>({ queryKey: ["/api/streamexec/status"], enabled: eligible });
  // My Services already shows the same message and button.
  const open = eligible && !!data?.announce && closedFor !== user?.id && location !== "/my-services";
  const isMine = useModalSlot("streamexec-connect", 50, open);

  const close = () => {
    setClosedFor(user!.id);
    void apiRequest("POST", "/api/streamexec/announcement/dismiss")
      .then(() => queryClient.invalidateQueries({ queryKey: ["/api/streamexec/status"] }))
      .catch(() => {});
  };

  if (!open || !isMine) return null;

  return (
    <Dialog open onOpenChange={(next) => { if (!next) close(); }}>
      <DialogContent
        className="sh-v11-app w-[calc(100vw-2rem)] sm:max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto"
        data-testid="dialog-streamexec-announcement"
      >
        <DialogHeader>
          <div className="flex justify-center mb-2"><BrandLogo className="h-12" /></div>
          <DialogTitle className="text-center text-xl">Link your services to our new billing system</DialogTitle>
          <DialogDescription className="text-center">
            You can now link your services to the new billing system to see them, your logins and your invoices right here in ServiceHub.
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm font-medium text-center rounded-md border border-primary/35 bg-primary/10 p-3">{INVITE_NOTE}</p>
        <DialogFooter className="flex flex-col gap-2 sm:flex-col">
          <Button className="w-full" onClick={() => { close(); navigate("/my-services"); }} data-testid="button-announcement-link">
            Link my services
          </Button>
          <Button variant="outline" className="w-full" onClick={close} data-testid="button-announcement-dismiss">
            Not now
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
