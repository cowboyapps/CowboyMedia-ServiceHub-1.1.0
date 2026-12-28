import { useEffect } from "react";
import { useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { takeStreamexecReturn } from "@/lib/streamexec-return";

const MESSAGES: Record<string, string> = {
  connected: "Your account is connected.",
  cancelled: "You cancelled. Your account wasn't connected.",
  expired: "That took too long. Tap Connect my account to try again.",
  bad_state: "We couldn't verify that request. Sign in to the account you started with and try again.",
  unavailable: "We couldn't connect right now. Please try again in a few minutes.",
};

export function StreamexecReturnHandler() {
  const [, navigate] = useLocation();
  const { toast } = useToast();

  useEffect(() => {
    const returned = takeStreamexecReturn();
    if (!returned) return;
    navigate("/my-services");
    void (async () => {
      let result = "unavailable";
      try {
        const response = await apiRequest("POST", "/api/streamexec/callback", returned);
        result = (await response.json()).result;
      } catch {
        // keep "unavailable"
      }
      await queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("/api/streamexec/") });
      toast({
        title: MESSAGES[result] ?? MESSAGES.unavailable,
        variant: result === "connected" || result === "cancelled" ? "default" : "destructive",
      });
    })();
  }, [navigate, toast]);

  return null;
}
