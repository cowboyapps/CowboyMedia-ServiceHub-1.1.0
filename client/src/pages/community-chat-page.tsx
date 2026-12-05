import { handleSendButtonOnlyComposerKeyDown } from "@/lib/chat-composer-keyboard";
import { useState, useEffect, useRef, useCallback, useMemo, memo } from "react";
import { hapticLight } from "@/lib/haptics";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { UserProfileDialog } from "@/components/user-profile-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useIsMobile } from "@/hooks/use-mobile";
import { useKeyboardInset } from "@/hooks/use-keyboard-inset";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { apiRequest, queryClient, uploadRequest } from "@/lib/queryClient";
import { QueryErrorState } from "@/components/query-error-state";
import { useToast } from "@/hooks/use-toast";
import { Send, Shield, ChevronDown, Trash2, Users, Settings, Bell, BellOff, AtSign, AlertTriangle, Ban, X, Reply, UserSearch, Mail, Calendar, Ticket, Loader2, BarChart3, ImagePlus, BookOpen, Newspaper, ChevronRight, Check, Bold, Italic, Strikethrough, Code, Plus } from "lucide-react";
import { ChatMessageContent } from "@/components/chat-message-content";
import { computeNewArrivals } from "@/lib/chat-unread";
import { useTicketConversationScroll } from "@/hooks/use-ticket-conversation-scroll";
import { LiveConnectionBanner } from "@/components/live-connection-banner";
import { useReconnectingWebSocket } from "@/hooks/use-reconnecting-websocket";
import { Link } from "wouter";
import { Poll } from "@/components/poll";
import { KbArticlePickerDialog, type KbArticleRef } from "@/components/kb-article-picker-dialog";
import { NewsArticlePickerDialog } from "@/components/news-article-picker-dialog";
import { PollComposerDialog } from "@/components/poll-composer";
import { Badge } from "@/components/ui/badge";
import { format, isToday, isYesterday } from "date-fns";
import type { CommunityMessage } from "@shared/schema";
import { CommunityMessageActions } from "@/components/community/community-message-actions";
import { CommunityPhoto } from "@/components/community/community-photo";
import { CommunityMessageDetail } from "@/components/community/community-message-detail";
import { CommunityPinnedBanner, COMMUNITY_PIN_QUERY_KEY } from "@/components/community/community-pinned-banner";
import { CommunitySearch } from "@/components/community/community-search";
import { NewsArticleCard } from "@/components/news-article-card";
import type { NewsArticleRef } from "@shared/news-attachments";

type AdminAction =
  | { type: "menu"; messageId: string; userId: string; username: string }
  | { type: "warn"; userId: string; username: string }
  | { type: "review"; userId: string; username: string }
  | { type: "reply-only"; messageId: string; userId: string; username: string }
  | null;

type ReactionGroup = { emoji: string; userIds: string[] };
// Snippet of the message being replied to. `null` = original was deleted
// (degrade gracefully); absent/undefined = not a reply at all.
type ReplySnippet = { id: string; chatUsername: string; content: string; hasImage: boolean; hasNews?: boolean } | null;
type EnrichedMessage = CommunityMessage & { reactions: ReactionGroup[]; isAdmin?: boolean; avatarUrl?: string | null; kbArticle?: KbArticleRef | null; newsArticleId?: string | null; newsArticle?: NewsArticleRef | null; replyTo?: ReplySnippet; hasEditHistory?: boolean; editCount?: number };

const EDIT_WINDOW_MS = 15 * 60 * 1000;
const EMPTY_SCROLL_MESSAGES: readonly { id: string; senderId: string }[] = [];

function BouncingDots() {
  return (
    <span className="inline-flex items-center gap-0.5" data-testid="bouncing-dots-community">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="w-1.5 h-1.5 rounded-full bg-muted-foreground"
          style={{
            animation: "bounce-dot 1.4s infinite ease-in-out both",
            animationDelay: `${i * 0.16}s`,
          }}
        />
      ))}
      <style>{`
        @keyframes bounce-dot {
          0%, 80%, 100% { transform: scale(0); opacity: 0.4; }
          40% { transform: scale(1); opacity: 1; }
        }
      `}</style>
    </span>
  );
}

function formatDateSeparator(date: Date): string {
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";
  return format(date, "MMMM d, yyyy");
}

function UsernameSetupDialog({ open, onComplete }: { open: boolean; onComplete: (username: string, notifPref: string) => void }) {
  const isMobile = useIsMobile();
  const [username, setUsername] = useState("");
  const [notifPref, setNotifPref] = useState("mentions");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const checkAvailability = useCallback(async (name: string) => {
    if (name.length < 2) return;
    setChecking(true);
    try {
      const res = await fetch(`/api/community-chat/username-available?username=${encodeURIComponent(name)}`, { credentials: "include" });
      const data = await res.json();
      if (!data.available) setError("Username already taken");
      else setError("");
    } catch {
      setError("Could not check availability");
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (username.trim().length >= 2) checkAvailability(username.trim());
    }, 500);
    return () => clearTimeout(timer);
  }, [username, checkAvailability]);

  const handleSubmit = async () => {
    const cleaned = username.trim();
    if (cleaned.length < 2 || cleaned.length > 20) {
      setError("Username must be 2-20 characters");
      return;
    }
    if (!/^[a-zA-Z0-9_\-]+$/.test(cleaned)) {
      setError("Only letters, numbers, underscores, and hyphens allowed");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/community-chat/username", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatUsername: cleaned, chatNotifications: notifPref }),
        credentials: "include",
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error || "Failed to save");
        return;
      }
      onComplete(cleaned, notifPref);
    } catch {
      setError("Failed to save username");
    } finally {
      setSaving(false);
    }
  };

  const body = (
    <>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="chat-username">Anonymous Username</Label>
            <p className="text-xs text-muted-foreground">This is how others will see you in the chat.</p>
            <Input
              id="chat-username"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                setError("");
              }}
              placeholder="e.g. CoolRider42"
              maxLength={20}
              data-testid="input-chat-username"
            />
            {error && <p className="text-xs text-destructive" data-testid="text-username-error">{error}</p>}
            {checking && <p className="text-xs text-muted-foreground">Checking availability...</p>}
            <p className="text-[11px] text-muted-foreground">2-20 characters. Letters, numbers, underscores, hyphens only.</p>
          </div>

          <div className="space-y-2">
            <Label>Push Notifications</Label>
            <p className="text-xs text-muted-foreground">Choose when to receive push notifications for chat messages. Admins can always reach everyone with @everyone.</p>
            <RadioGroup value={notifPref} onValueChange={setNotifPref} className="space-y-1.5">
              <label className="flex items-start gap-3 p-2.5 rounded-lg border cursor-pointer hover:bg-muted/50 transition-colors" data-testid="radio-notif-all">
                <RadioGroupItem value="all" className="mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-primary" />
                    <span className="text-sm font-medium">All messages</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Get notified for every new chat message</p>
                </div>
              </label>
              <label className="flex items-start gap-3 p-2.5 rounded-lg border cursor-pointer hover:bg-muted/50 transition-colors" data-testid="radio-notif-mentions">
                <RadioGroupItem value="mentions" className="mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <AtSign className="w-3.5 h-3.5 text-primary" />
                    <span className="text-sm font-medium">Mentions only</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Only when someone tags you with @username</p>
                </div>
              </label>
              <label className="flex items-start gap-3 p-2.5 rounded-lg border cursor-pointer hover:bg-muted/50 transition-colors" data-testid="radio-notif-none">
                <RadioGroupItem value="none" className="mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <BellOff className="w-3.5 h-3.5 text-muted-foreground" />
                    <span className="text-sm font-medium">None</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">No notifications (except admin @everyone)</p>
                </div>
              </label>
            </RadioGroup>
          </div>
        </div>
        <div className="pt-2">
          <Button className="w-full" onClick={handleSubmit} disabled={saving || checking || !!error || username.trim().length < 2} data-testid="button-save-username">
            {saving ? "Saving..." : "Start Chatting"}
          </Button>
        </div>
    </>
  );

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={() => {}}>
        <SheetContent
          side="bottom"
          className="sh-v11-app sh-messaging-v11 h-[92dvh] p-0 flex flex-col rounded-t-2xl"
          onPointerDownOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
          data-testid="dialog-username-setup"
        >
          <div className="flex justify-center pt-2 pb-1">
            <div className="w-10 h-1.5 rounded-full bg-muted-foreground/30" />
          </div>
          <SheetHeader className="px-4 pb-3 text-left">
            <SheetTitle data-testid="text-username-dialog-title">Set Up Community Chat</SheetTitle>
          </SheetHeader>
          <ScrollArea className="flex-1 px-4 pb-6">{body}</ScrollArea>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent className="sh-v11-app sh-messaging-v11 max-h-[88dvh] w-[calc(100vw-2rem)] overflow-y-auto sm:max-w-md" onPointerDownOutside={(e) => e.preventDefault()} data-testid="dialog-username-setup">
        <DialogHeader>
          <DialogTitle data-testid="text-username-dialog-title">Set Up Community Chat</DialogTitle>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}

function NotificationSettingsPopover({ currentPref, onUpdate }: { currentPref: string; onUpdate: (pref: string) => void }) {
  const [pref, setPref] = useState(currentPref);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const { toast } = useToast();

  useEffect(() => { setPref(currentPref); }, [currentPref]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/community-chat/username", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatNotifications: pref }),
        credentials: "include",
      });
      if (!res.ok) throw new Error();
      onUpdate(pref);
      setOpen(false);
      toast({ title: "Notification preference updated" });
      queryClient.invalidateQueries({ queryKey: ["/api/user"] });
    } catch {
      toast({ title: "Failed to update", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const prefIcon = pref === "all" ? <Bell className="w-3.5 h-3.5" /> : pref === "mentions" ? <AtSign className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Chat notification settings" className="p-1.5 rounded-md hover:bg-muted transition-colors text-muted-foreground" data-testid="button-chat-settings">
          <Settings className="w-4 h-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="sh-v11-app sh-messaging-v11 w-72 max-w-[calc(100vw-2rem)] p-3" data-testid="popover-chat-settings">
        <div className="space-y-3">
          <div>
            <p className="text-sm font-medium">Chat Notifications</p>
            <p className="text-[11px] text-muted-foreground">Admin @everyone always reaches you.</p>
          </div>
          <RadioGroup value={pref} onValueChange={setPref} className="space-y-1">
            <label className="flex items-center gap-2.5 p-2 rounded-md cursor-pointer hover:bg-muted/50 transition-colors" data-testid="settings-radio-all">
              <RadioGroupItem value="all" />
              <Bell className="w-3.5 h-3.5 text-primary flex-shrink-0" />
              <span className="text-sm">All messages</span>
            </label>
            <label className="flex items-center gap-2.5 p-2 rounded-md cursor-pointer hover:bg-muted/50 transition-colors" data-testid="settings-radio-mentions">
              <RadioGroupItem value="mentions" />
              <AtSign className="w-3.5 h-3.5 text-primary flex-shrink-0" />
              <span className="text-sm">Mentions only</span>
            </label>
            <label className="flex items-center gap-2.5 p-2 rounded-md cursor-pointer hover:bg-muted/50 transition-colors" data-testid="settings-radio-none">
              <RadioGroupItem value="none" />
              <BellOff className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
              <span className="text-sm">None</span>
            </label>
          </RadioGroup>
          <Button size="sm" className="w-full" onClick={handleSave} disabled={saving || pref === currentPref} data-testid="button-save-notif-pref">
            {saving ? "Saving..." : "Save"}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

type Participant = { username: string; isAdmin: boolean };

type UserSnapshot = {
  fullName: string;
  email: string;
  username: string;
  chatUsername: string | null;
  createdAt: string;
  subscribedServices: string[];
  openTickets: number;
  totalTickets: number;
  chatBanned: boolean;
};

function ReviewCustomerDialog({ userId, username, onClose }: { userId: string; username: string; onClose: () => void }) {
  const [snapshot, setSnapshot] = useState<UserSnapshot | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/admin/community-chat/user-snapshot/${userId}`, { credentials: "include" })
      .then(r => r.ok ? r.json() : null)
      .then(d => { setSnapshot(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, [userId]);

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="sh-v11-app sh-messaging-v11 max-h-[88dvh] w-[calc(100vw-2rem)] overflow-y-auto sm:max-w-md" data-testid="dialog-review-customer">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserSearch className="w-4 h-4 text-primary" />
            Review Customer
          </DialogTitle>
        </DialogHeader>
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        ) : !snapshot ? (
          <p className="text-sm text-muted-foreground text-center py-4">Could not load customer info.</p>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <Avatar className="w-10 h-10">
                <AvatarFallback className="text-sm font-medium">{snapshot.fullName.charAt(0).toUpperCase()}</AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="font-medium text-sm truncate" data-testid="text-review-fullname">{snapshot.fullName}</p>
                <p className="text-xs text-muted-foreground truncate">@{snapshot.username}</p>
              </div>
              {snapshot.chatBanned && <Badge variant="destructive" className="text-[10px] ml-auto flex-shrink-0">Banned</Badge>}
            </div>
            <div className="grid grid-cols-1 gap-2 text-sm">
              <div className="flex items-center gap-2">
                <AtSign className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                <span className="text-muted-foreground">Chat name:</span>
                <span className="truncate font-medium" data-testid="text-review-chatname">{snapshot.chatUsername || "Not set"}</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                <span className="text-muted-foreground">Email:</span>
                <span className="truncate" data-testid="text-review-email">{snapshot.email}</span>
              </div>
              <div className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                <span className="text-muted-foreground">Member since:</span>
                <span data-testid="text-review-joined">{format(new Date(snapshot.createdAt), "MMM d, yyyy")}</span>
              </div>
              <div className="flex items-center gap-2">
                <Ticket className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                <span className="text-muted-foreground">Tickets:</span>
                <span data-testid="text-review-tickets">{snapshot.openTickets} open / {snapshot.totalTickets} total</span>
              </div>
              <div className="flex items-center gap-2">
                <Bell className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                <span className="text-muted-foreground">Subscriptions:</span>
                <span data-testid="text-review-subs">
                  {snapshot.subscribedServices.length > 0
                    ? snapshot.subscribedServices.join(", ")
                    : "None"}
                </span>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function MessageActionPopup({ action, onClose, onDelete, onWarnSubmit, onBan, onReply, onProfile }: {
  action: AdminAction;
  onClose: (next?: string) => void;
  onDelete: (messageId: string) => void;
  onWarnSubmit: (userId: string, message: string) => void;
  onBan: (userId: string) => void;
  onReply: (username: string, messageId: string) => void;
  onProfile: (userId: string) => void;
}) {
  const [warnMessage, setWarnMessage] = useState("");
  const [saving, setSaving] = useState(false);

  if (!action) return null;

  if (action.type === "review") {
    return <ReviewCustomerDialog userId={action.userId} username={action.username} onClose={() => onClose()} />;
  }

  if (action.type === "warn") {
    return (
      <Dialog open onOpenChange={() => onClose()}>
        <DialogContent className="sh-v11-app sh-messaging-v11 max-h-[88dvh] w-[calc(100vw-2rem)] overflow-y-auto sm:max-w-md" data-testid="dialog-warn-user">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-yellow-500" />
              Warn {action.username}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Send a warning notification to this user. They'll receive a push notification and in-app alert.</p>
            <Textarea
              value={warnMessage}
              onChange={(e) => setWarnMessage(e.target.value)}
              placeholder="Enter your warning message..."
              className="min-h-[80px] text-sm"
              data-testid="input-warn-message"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => onClose()} data-testid="button-cancel-warn">Cancel</Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={!warnMessage.trim() || saving}
              onClick={async () => {
                setSaving(true);
                await onWarnSubmit(action.userId, warnMessage.trim());
                setSaving(false);
              }}
              data-testid="button-send-warning"
            >
              {saving ? "Sending..." : "Send Warning"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  if (action.type === "reply-only") {
    return (
      <Dialog open onOpenChange={() => onClose()}>
        <DialogContent className="sh-v11-app sh-messaging-v11 w-[calc(100vw-2rem)] sm:max-w-[280px] p-0 gap-0" data-testid="dialog-reply-actions">
          <div className="px-4 py-3 border-b">
            <p className="text-sm font-medium truncate">{action.username}</p>
          </div>
          <div className="py-1">
            <button
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-muted transition-colors"
              onClick={() => { onReply(action.username, action.messageId); onClose(); }}
              data-testid="button-reply"
            >
              <Reply className="w-4 h-4 text-muted-foreground" />
              Reply
            </button>
            <button
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-muted transition-colors"
              onClick={() => { onProfile(action.userId); onClose(); }}
              data-testid="button-view-profile"
            >
              <UserSearch className="w-4 h-4 text-muted-foreground" />
              View Profile
            </button>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent className="sh-v11-app sh-messaging-v11 w-[calc(100vw-2rem)] sm:max-w-[280px] p-0 gap-0" data-testid="dialog-admin-actions">
        <div className="px-4 py-3 border-b">
          <p className="text-sm font-medium truncate">{action.username}</p>
        </div>
        <div className="py-1">
          <button
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-muted transition-colors"
            onClick={() => { onReply(action.username, action.messageId); onClose(); }}
            data-testid="button-reply"
          >
            <Reply className="w-4 h-4 text-muted-foreground" />
            Reply
          </button>
          <button
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-muted transition-colors"
            onClick={() => onClose("review")}
            data-testid="button-review-customer"
          >
            <UserSearch className="w-4 h-4 text-muted-foreground" />
            Review Customer
          </button>
          <button
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-muted transition-colors"
            onClick={() => { onDelete(action.messageId); onClose(); }}
            data-testid="button-admin-delete-msg"
          >
            <Trash2 className="w-4 h-4 text-muted-foreground" />
            Delete Message
          </button>
          <button
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-muted transition-colors"
            onClick={() => onClose("warn")}
            data-testid="button-admin-warn-user"
          >
            <AlertTriangle className="w-4 h-4 text-yellow-500" />
            Warn User
          </button>
          <button
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-destructive hover:bg-muted transition-colors"
            onClick={() => { onBan(action.userId); onClose(); }}
            data-testid="button-admin-ban-user"
          >
            <Ban className="w-4 h-4" />
            Ban from Chat
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function MentionAutocomplete({
  query,
  participants,
  isAdmin,
  onSelect,
  selectedIndex,
}: {
  query: string;
  participants: Participant[];
  isAdmin: boolean;
  onSelect: (username: string) => void;
  selectedIndex: number;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const q = query.toLowerCase();

  const filtered = useMemo(() => {
    const items: Participant[] = [];
    if (isAdmin && "everyone".startsWith(q)) {
      items.push({ username: "everyone", isAdmin: true });
    }
    for (const p of participants) {
      if (p.username.toLowerCase().startsWith(q)) {
        items.push(p);
      }
    }
    if (items.length === 0) {
      for (const p of participants) {
        if (p.username.toLowerCase().includes(q) && !items.some(i => i.username === p.username)) {
          items.push(p);
        }
      }
    }
    return items.slice(0, 8);
  }, [q, participants, isAdmin]);

  useEffect(() => {
    const el = listRef.current?.children[selectedIndex] as HTMLElement;
    if (el) el.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  if (filtered.length === 0) return null;

  return (
    <div ref={listRef} className="absolute bottom-full mb-1 left-0 right-0 bg-popover border rounded-lg shadow-lg overflow-y-auto max-h-48 z-50" data-testid="mention-autocomplete">
      {filtered.map((p, i) => (
        <button
          key={p.username}
          onMouseDown={(e) => { e.preventDefault(); onSelect(p.username); }}
          className={`w-full text-left px-3 py-2 flex items-center gap-2 text-sm transition-colors ${i === selectedIndex ? "bg-accent text-accent-foreground" : "hover:bg-muted"}`}
          data-testid={`mention-option-${p.username}`}
        >
          {p.username === "everyone" ? (
            <Users className="w-3.5 h-3.5 text-primary flex-shrink-0" />
          ) : p.isAdmin ? (
            <Shield className="w-3.5 h-3.5 text-primary flex-shrink-0" />
          ) : (
            <AtSign className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
          )}
          <span className="truncate">{p.username === "everyone" ? "@everyone" : p.username}</span>
          {p.username === "everyone" && (
            <span className="text-[10px] text-muted-foreground ml-auto flex-shrink-0">notify all</span>
          )}
          {p.isAdmin && p.username !== "everyone" && (
            <span className="text-[10px] text-muted-foreground ml-auto flex-shrink-0">admin</span>
          )}
        </button>
      ))}
    </div>
  );
}

// Admin-only dialog listing every prior version of an edited message, newest
// first, with who made each edit and when. Fetches lazily on open.
type MessageEditHistory = {
  current: { content: string; editedAt: string | null };
  edits: Array<{ id: string; previousContent: string; editedByUsername: string; createdAt: string }>;
};

function EditHistoryDialog({ messageId, onOpenChange }: { messageId: string | null; onOpenChange: (open: boolean) => void }) {
  const { data, isLoading, isError } = useQuery<MessageEditHistory>({
    queryKey: ["/api/community-chat/messages", messageId, "history"],
    enabled: !!messageId,
    // History can grow while the app stays open (global staleTime is
    // Infinity); refetch on every dialog open so it's never stale.
    staleTime: 0,
  });
  return (
    <Dialog open={!!messageId} onOpenChange={onOpenChange}>
      <DialogContent className="sh-v11-app sh-messaging-v11 max-h-[88dvh] w-[calc(100vw-2rem)] overflow-y-auto sm:max-w-md" data-testid="dialog-edit-history">
        <DialogHeader>
          <DialogTitle>Edit history</DialogTitle>
        </DialogHeader>
        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : isError ? (
          <p className="text-sm text-destructive" data-testid="text-history-error">Could not load edit history.</p>
        ) : data ? (
          <div className="space-y-3 max-h-[60vh] overflow-y-auto">
            <div className="rounded-md border border-primary/30 bg-primary/5 p-3" data-testid="history-current-version">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-[10px] font-medium uppercase tracking-wide text-primary">Current</span>
                {data.current.editedAt && (
                  <span className="text-[10px] text-muted-foreground">{format(new Date(data.current.editedAt), "MMM d, h:mm a")}</span>
                )}
              </div>
              <p className="text-sm whitespace-pre-wrap break-words">{data.current.content}</p>
            </div>
            {data.edits.length === 0 ? (
              <p className="text-xs text-muted-foreground" data-testid="text-history-empty">
                No earlier versions recorded. (History is only kept for edits made after this feature shipped.)
              </p>
            ) : (
              data.edits.map((edit) => (
                <div key={edit.id} className="rounded-md border border-border p-3" data-testid={`history-version-${edit.id}`}>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[10px] text-muted-foreground">
                      Replaced by <span className="font-medium">{edit.editedByUsername}</span>
                    </span>
                    <span className="text-[10px] text-muted-foreground">{format(new Date(edit.createdAt), "MMM d, h:mm a")}</span>
                  </div>
                  <p className="text-sm whitespace-pre-wrap break-words text-muted-foreground">{edit.previousContent}</p>
                </div>
              ))
            )}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

interface CommunityRowProps {
  msg: EnrichedMessage;
  isMe: boolean;
  msgIsAdmin: boolean;
  isFirstInRun: boolean;
  isLastInRun: boolean;
  tailClass: string;
  isNewSinceMount: boolean;
  showSeparator: boolean;
  dateSepLabel: string;
  rowGap: string;
  rowExtra: string;
  msgDate: Date;
  isAdminUser: boolean;
  isPinned: boolean;
  currentUserId: string;
  selfUsername: string | null;
  showUnreadDivider: boolean;
  isEditing: boolean;
  onProfileClick: (userId: string) => void;
  onAdminMenu: (a: AdminAction) => void;
  onReply: (username: string, messageId?: string) => void;
  onReact: (messageId: string, emoji: string) => void;
  onPollDeleted: () => void;
  onJumpToMessage: (id: string) => void;
  onStartEdit: (id: string) => void;
  onCancelEdit: () => void;
  onSaveEdit: (id: string, content: string) => Promise<boolean>;
  onShowHistory: (id: string) => void;
  onDelete: (id: string) => void;
}

const CommunityMessageRow = memo(function CommunityMessageRow(props: CommunityRowProps) {
  const {
    msg, isMe, msgIsAdmin, isFirstInRun, isLastInRun: _ignored, tailClass,
    isNewSinceMount, showSeparator, dateSepLabel, rowGap, rowExtra, msgDate,
    isAdminUser, isPinned, currentUserId, selfUsername,
    showUnreadDivider, isEditing,
    onProfileClick, onAdminMenu, onReply,
    onReact, onPollDeleted, onJumpToMessage, onStartEdit, onCancelEdit, onSaveEdit,
    onShowHistory, onDelete,
  } = props;
  const animClass = isNewSinceMount ? " chat-msg-enter" : "";
  const [editText, setEditText] = useState(msg.content);
  const [savingEdit, setSavingEdit] = useState(false);
  useEffect(() => {
    if (isEditing) setEditText(msg.content);
  }, [isEditing, msg.content]);
  const canEdit = !msg.pollId && (isAdminUser || (isMe && Date.now() - msgDate.getTime() < EDIT_WINDOW_MS));
  return (
    <div data-testid={`community-message-${msg.id}`} className={`${animClass}`.trim() || undefined}>
      {showUnreadDivider && (
        <div className="flex items-center gap-2 my-3" data-testid="divider-unread-messages">
          <div className="flex-1 h-px bg-primary/30" />
          <span className="text-[10px] font-medium text-primary uppercase tracking-wide">New messages</span>
          <div className="flex-1 h-px bg-primary/30" />
        </div>
      )}
      {showSeparator && (
        <div className="flex items-center justify-center my-3">
          <span className="text-[10px] text-muted-foreground bg-muted px-2 py-0.5 rounded-full">{dateSepLabel}</span>
        </div>
      )}
      <div className={`flex ${isMe ? "justify-end" : "justify-start"} ${rowGap}${rowExtra} gap-2`}>
        {!isMe && (
          isFirstInRun ? (
            <button
              type="button"
              onClick={() => onProfileClick(msg.userId)}
              className="flex-shrink-0 self-end mb-1 rounded-full hover:opacity-80 transition-opacity"
              aria-label={`View ${msg.chatUsername} profile`}
              data-testid={`button-avatar-${msg.id}`}
            >
              <Avatar className="w-7 h-7">
                {msg.avatarUrl && <AvatarImage src={msg.avatarUrl} alt={msg.chatUsername} />}
                <AvatarFallback className="text-[10px]">{msg.chatUsername?.[0]?.toUpperCase() || "?"}</AvatarFallback>
              </Avatar>
            </button>
          ) : (
            <div className="w-7 flex-shrink-0" aria-hidden="true" />
          )
        )}
        <CommunityMessageActions id={msg.id} content={msg.content || ""} reactions={msg.reactions} userId={currentUserId}
          canReply={!msg.pollId} canEdit={canEdit && !isEditing} canDelete={isAdminUser && !isEditing}
          canPin={isAdminUser && !msg.pollId} pinned={isPinned}
          onReply={() => onReply(msg.chatUsername, msg.id)} onEdit={() => onStartEdit(msg.id)}
          onDelete={() => onDelete(msg.id)} onReact={(emoji) => onReact(msg.id, emoji)}>
        <div className="relative max-w-full min-w-0">
          <div className={`cm-v11-bubble rounded-2xl px-3 py-2${tailClass} ${isMe ? "cm-v11-own-bubble" : "bg-muted"}`}>
            {isFirstInRun && (
              <p className={`text-xs font-semibold mb-1 flex items-center gap-1 ${isMe ? "text-primary-foreground/80" : msgIsAdmin ? "text-primary" : "text-foreground/75"}`}>
                {!isMe ? (
                  <button
                    className="truncate underline decoration-dotted underline-offset-2 hover:opacity-80 transition-opacity"
                    onClick={() => {
                      if (isAdminUser && !msgIsAdmin) {
                        onAdminMenu({ type: "menu", messageId: msg.id, userId: msg.userId, username: msg.chatUsername });
                      } else {
                        onAdminMenu({ type: "reply-only", messageId: msg.id, userId: msg.userId, username: msg.chatUsername });
                      }
                    }}
                    data-testid={`button-username-${msg.id}`}
                  >
                    {msg.chatUsername}
                  </button>
                ) : (
                  <span className="truncate">{msg.chatUsername}</span>
                )}
                {msgIsAdmin && <Shield className="w-2.5 h-2.5 flex-shrink-0" />}
              </p>
            )}
            {msg.replyTo !== undefined && (
              msg.replyTo === null ? (
                <div
                  className={`mb-1 -mx-0.5 rounded-md border-l-2 px-2 py-1 text-xs italic ${isMe ? "border-primary-foreground/40 bg-primary-foreground/10 text-primary-foreground/60" : "border-border bg-background/50 text-muted-foreground"}`}
                  data-testid={`quote-deleted-${msg.id}`}
                >
                  Message deleted
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onJumpToMessage(msg.replyTo!.id)}
                  className={`block w-full text-left mb-1 -mx-0.5 rounded-md border-l-2 px-2 py-1 cursor-pointer transition-opacity hover:opacity-80 ${isMe ? "border-primary-foreground/50 bg-primary-foreground/10" : "border-primary bg-background/50"}`}
                  data-testid={`quote-reply-${msg.id}`}
                >
                  <p className={`text-[10px] font-medium truncate ${isMe ? "text-primary-foreground/80" : "text-primary"}`}>{msg.replyTo.chatUsername}</p>
                  <p className={`text-xs truncate ${isMe ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                    {msg.replyTo.content ? msg.replyTo.content : msg.replyTo.hasImage ? "Photo" : msg.replyTo.hasNews ? "News article" : "…"}
                  </p>
                </button>
              )
            )}
            {msg.pollId ? (
              <div className="my-1 -mx-1">
                <Poll pollId={msg.pollId} onDeleted={onPollDeleted} />
              </div>
            ) : (
              <>
                {msg.imageUrl && (
                  <div className="my-2 -mx-1 max-w-[320px]">
                    <CommunityPhoto
                      src={msg.imageUrl}
                      alt="Photo shared in community chat"
                      messageId={msg.id}
                    />
                  </div>
                )}
                {isEditing ? (
                  <div className="my-1 min-w-[200px]" data-testid={`container-edit-msg-${msg.id}`}>
                    <Textarea
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      onKeyDown={async (e) => {
                        if (e.key === "Escape") { e.preventDefault(); onCancelEdit(); }
                        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          if (!editText.trim() && !msg.imageUrl && !msg.kbArticleSlug && !msg.newsArticleId) return;
                          setSavingEdit(true);
                          const ok = await onSaveEdit(msg.id, editText);
                          setSavingEdit(false);
                          if (ok) onCancelEdit();
                        }
                      }}
                      autoFocus
                      rows={2}
                      className={`text-sm min-h-[52px] resize-none ${isMe ? "bg-primary-foreground/10 text-primary-foreground border-primary-foreground/30 placeholder:text-primary-foreground/50" : ""}`}
                      data-testid={`input-edit-msg-${msg.id}`}
                    />
                    <div className="flex items-center justify-end gap-1 mt-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        className={`h-6 w-6 ${isMe ? "text-primary-foreground/70 hover:text-primary-foreground" : ""}`}
                        onClick={onCancelEdit}
                        disabled={savingEdit}
                        data-testid={`button-cancel-edit-${msg.id}`}
                        aria-label="Cancel editing message"
                      >
                        <X className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className={`h-6 w-6 ${isMe ? "text-primary-foreground/70 hover:text-primary-foreground" : ""}`}
                        disabled={savingEdit || (!editText.trim() && !msg.imageUrl && !msg.kbArticleSlug && !msg.newsArticleId)}
                        onClick={async () => {
                          setSavingEdit(true);
                          const ok = await onSaveEdit(msg.id, editText);
                          setSavingEdit(false);
                          if (ok) onCancelEdit();
                        }}
                        data-testid={`button-save-edit-${msg.id}`}
                        aria-label="Save edited message"
                      >
                        {savingEdit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      </Button>
                    </div>
                  </div>
                ) : msg.content ? (
                  <ChatMessageContent
                    content={msg.content}
                    selfUsername={selfUsername}
                    onPrimary={false}
                    data-testid={`text-community-msg-${msg.id}`}
                  />
                ) : null}
                {msg.kbArticle && (
                  <Link href={`/knowledge/${msg.kbArticle.slug}`}>
                    <div
                      className={`mt-1.5 -mx-0.5 rounded-md border p-2 cursor-pointer hover-elevate tap-interactive ${isMe ? "border-primary-foreground/30 bg-primary-foreground/10" : "border-border bg-background/60"}`}
                      data-testid={`card-kb-article-msg-${msg.id}`}
                    >
                      <div className="flex items-start gap-2">
                        <BookOpen className={`w-4 h-4 flex-shrink-0 mt-0.5 ${isMe ? "text-primary-foreground/80" : "text-primary"}`} />
                        <div className="min-w-0 flex-1">
                          <p className={`text-sm font-medium truncate ${isMe ? "text-primary-foreground" : ""}`}>{msg.kbArticle.title}</p>
                          {msg.kbArticle.categoryName && (
                            <p className={`text-[10px] mt-0.5 ${isMe ? "text-primary-foreground/70" : "text-muted-foreground"}`}>{msg.kbArticle.categoryName}</p>
                          )}
                          {msg.kbArticle.summary && (
                            <p className={`text-xs mt-1 line-clamp-2 ${isMe ? "text-primary-foreground/80" : "text-muted-foreground"}`}>{msg.kbArticle.summary}</p>
                          )}
                        </div>
                        <ChevronRight className={`w-3.5 h-3.5 flex-shrink-0 mt-1 ${isMe ? "text-primary-foreground/70" : "text-muted-foreground"}`} />
                      </div>
                    </div>
                  </Link>
                )}
                {msg.newsArticleId && <NewsArticleCard id={msg.newsArticleId} article={msg.newsArticle} messageId={msg.id} onBubble={isMe} />}
              </>
            )}
            <div className={`flex items-center gap-1.5 mt-1.5 ${isMe ? "justify-end" : "justify-start"}`}>
              <p className={`text-[11px] tabular-nums flex-shrink-0 ${isMe ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                {format(msgDate, "h:mm a")}
                {msg.editedAt && (
                  isAdminUser && msg.hasEditHistory ? (
                    <button
                      onClick={() => onShowHistory(msg.id)}
                      className="ml-1 italic underline decoration-dotted underline-offset-2 cursor-pointer"
                      data-testid={`label-edited-${msg.id}`}
                      title="View edit history"
                    >
                      {(msg.editCount ?? 0) > 1 ? `(edited ×${msg.editCount})` : "(edited)"}
                    </button>
                  ) : (
                    <span className="ml-1 italic" data-testid={`label-edited-${msg.id}`}>(edited)</span>
                  )
                )}
              </p>
            </div>
          </div>
        </div>
        </CommunityMessageActions>
      </div>
    </div>
  );
});

export default function CommunityChatPage() {
  const { user, isAdmin } = useAuth();
  const { toast } = useToast();
  const [message, setMessage] = useState("");
  const [showUsernameDialog, setShowUsernameDialog] = useState(false);
  const [chatUsername, setChatUsername] = useState<string | null>(null);
  const [chatNotifPref, setChatNotifPref] = useState("mentions");
  const [typingUsers, setTypingUsers] = useState<Map<string, string>>(new Map());
  const [showNewMessagesPill, setShowNewMessagesPill] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadDividerId, setUnreadDividerId] = useState<string | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  // Message whose edit history is open in the admin-only history dialog.
  const [historyMessageId, setHistoryMessageId] = useState<string | null>(null);
  // Reply target: quote chip in the composer + replyToId on send.
  const [replyTarget, setReplyTarget] = useState<{ id: string; username: string; content: string; hasImage: boolean; hasNews?: boolean } | null>(null);
  const replyTargetRef = useRef<typeof replyTarget>(null);
  replyTargetRef.current = replyTarget;
  // Tracks message IDs present on first load so only newly-arrived messages
  // get the fade-in animation (initial history paints instantly).
  const initialMessageIdsRef = useRef<Set<string> | null>(null);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [adminAction, setAdminAction] = useState<AdminAction>(null);
  const [profileUserId, setProfileUserId] = useState<string | null>(null);
  const [pollDialogOpen, setPollDialogOpen] = useState(false);
  const [detailMessage, setDetailMessage] = useState<CommunityMessage | null>(null);
  const detailMessageRef = useRef<CommunityMessage | null>(null);
  detailMessageRef.current = detailMessage;
  const [pendingImage, setPendingImage] = useState<File | null>(null);
  // We mirror pendingImage into a ref so handleSend (a memoised callback)
  // can read the freshest file value without us having to take the file
  // as a dep — pulling pendingImage into handleSend's deps would also pull
  // every other consumer of handleSend's identity into a rerender storm.
  const pendingImageRef = useRef<File | null>(null);
  const imagePreviewUrl = useMemo(() => {
    if (!pendingImage) return null;
    return URL.createObjectURL(pendingImage);
  }, [pendingImage]);
  useEffect(() => {
    return () => {
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    };
  }, [imagePreviewUrl]);
  const imageFileInputRef = useRef<HTMLInputElement>(null);
  const [pendingKbArticle, setPendingKbArticle] = useState<KbArticleRef | null>(null);
  // Same ref-mirror trick as pendingImage — handleSend reads it without
  // needing to take pendingKbArticle as a dep.
  const pendingKbArticleRef = useRef<KbArticleRef | null>(null);
  const [kbPickerOpen, setKbPickerOpen] = useState(false);
  const [pendingNewsArticle, setPendingNewsArticle] = useState<NewsArticleRef | null>(null);
  const pendingNewsArticleRef = useRef<NewsArticleRef | null>(null);
  const [newsPickerOpen, setNewsPickerOpen] = useState(false);
  const mentionStartRef = useRef<number | null>(null);
  const isNearBottomRef = useRef(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messageInputRef = useRef<HTMLTextAreaElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const lastTypingSentRef = useRef<number>(0);
  const typingTimeoutsRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    if (!user) return;
    const isAdminUser = user.role === "admin" || user.role === "master_admin";
    if (isAdminUser) {
      setChatUsername(user.fullName);
    } else if (user.chatUsername) {
      setChatUsername(user.chatUsername);
    } else {
      setShowUsernameDialog(true);
    }
    setChatNotifPref(user.chatNotifications || "mentions");
  }, [user]);

  const { data: messages, isLoading, isError, error, refetch, isFetching } = useQuery<EnrichedMessage[]>({
    queryKey: ["/api/community-chat/messages"],
    refetchInterval: 30000,
  });
  const scrollMessages = useMemo(() => messages?.map(item => ({ id: item.id, senderId: item.userId })), [messages]);
  const { scrollContainerRef, contentRef, requestFollow, jumpToLatest, showLatest } = useTicketConversationScroll({
    conversationId: "community",
    enabled: !!user,
    messages: scrollMessages,
    optimisticMessages: EMPTY_SCROLL_MESSAGES,
    actorId: user?.id,
  });

  const { data: participants } = useQuery<Participant[]>({
    queryKey: ["/api/community-chat/participants"],
    staleTime: 60000,
  });

  const { data: pinData } = useQuery<{ message: CommunityMessage | null }>({
    queryKey: COMMUNITY_PIN_QUERY_KEY,
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/community-chat/pin");
      if (!response.ok) throw new Error("Could not load pinned message");
      return response.json();
    },
  });

  const detectMention = useCallback((text: string, cursorPos: number) => {
    const before = text.slice(0, cursorPos);
    const match = before.match(/@([^\s@]*)$/);
    if (match) {
      mentionStartRef.current = cursorPos - match[1].length;
      setMentionQuery(match[1]);
      setMentionIndex(0);
    } else {
      mentionStartRef.current = null;
      setMentionQuery(null);
    }
  }, []);

  const insertMention = useCallback((username: string) => {
    const el = messageInputRef.current;
    if (!el || mentionStartRef.current === null) return;
    const start = mentionStartRef.current - 1;
    const before = message.slice(0, start);
    const after = message.slice(el.selectionStart);
    const newMsg = `${before}@${username} ${after}`;
    setMessage(newMsg);
    setMentionQuery(null);
    mentionStartRef.current = null;
    setTimeout(() => {
      const pos = start + username.length + 2;
      el.setSelectionRange(pos, pos);
      el.focus();
    }, 0);
  }, [message]);

  const currentUserIdRef = useRef<string | null>(null);
  currentUserIdRef.current = user?.id ?? null;

  // Skip the catch-up invalidation on the very first socket open — the
  // initial page queries are already (re)fetching at that point.
  const hasOpenedOnceRef = useRef(false);
  const catchUpOnMissedMessages = useCallback(() => {
    // Anything broadcast while the app was backgrounded / the socket was down
    // never reached us — refetch the list instead of trusting the cache.
    queryClient.invalidateQueries({ queryKey: ["/api/community-chat/messages"] });
    queryClient.invalidateQueries({ queryKey: ["/api/community-chat/participants"] });
    queryClient.invalidateQueries({ queryKey: ["/api/community-chat/search"] });
    setDetailMessage(null);
    queryClient.invalidateQueries({ queryKey: COMMUNITY_PIN_QUERY_KEY });
  }, []);

  const wsStatus = useReconnectingWebSocket({
    path: "/ws",
    wsRef,
    deps: [user?.id],
    onOpen: () => {
      if (!hasOpenedOnceRef.current) {
        hasOpenedOnceRef.current = true;
        return;
      }
      // Reconnected (network blip, or forced replace after the app was
      // backgrounded) — pull whatever was missed while we weren't listening.
      catchUpOnMissedMessages();
    },
    onVisible: () => {
      // App became visible again with the socket still healthy (short hide).
      // Cheap safety net: a frame can still slip through right around the
      // hide/show boundary, so re-sync the list.
      catchUpOnMissedMessages();
    },
    onMessage: (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "community_message") {
          queryClient.invalidateQueries({ queryKey: ["/api/community-chat/search"] });
          // Patch the new message straight into the cached list (appended —
          // list is oldest-first) instead of refetching the whole page.
          // Dedup by id: the sender's own POST handler also invalidates, and
          // reconnects can replay events.
          const incoming = data.message as EnrichedMessage | undefined;
          const cached = queryClient.getQueryData<EnrichedMessage[]>(["/api/community-chat/messages"]);
          if (incoming?.id && cached) {
            if (!cached.some((m) => m.id === incoming.id)) {
              queryClient.setQueryData<EnrichedMessage[]>(
                ["/api/community-chat/messages"],
                [...cached, incoming],
              );
            }
          } else {
            // No cache yet or malformed payload — fall back to a refetch.
            queryClient.invalidateQueries({ queryKey: ["/api/community-chat/messages"] });
          }
        }
        if (data.type === "community_message_deleted") {
          queryClient.invalidateQueries({ queryKey: COMMUNITY_PIN_QUERY_KEY });
          queryClient.invalidateQueries({ queryKey: ["/api/community-chat/search"] });
          queryClient.setQueryData<{ message: CommunityMessage | null }>(COMMUNITY_PIN_QUERY_KEY, (old) =>
            old?.message?.id === data.messageId ? { message: null } : old);
          queryClient.setQueriesData<{ messages: CommunityMessage[]; truncated: boolean }>(
            { queryKey: ["/api/community-chat/search"] },
            (old) => old ? { ...old, messages: old.messages.filter((item) => item.id !== data.messageId) } : old,
          );
          if (detailMessageRef.current?.id === data.messageId) setDetailMessage(null);
          // Remove the deleted message from the cached list in place.
          const cached = queryClient.getQueryData<EnrichedMessage[]>(["/api/community-chat/messages"]);
          if (data.messageId && cached && cached.some((m) => m.id === data.messageId)) {
            queryClient.setQueryData<EnrichedMessage[]>(
              ["/api/community-chat/messages"],
              cached.filter((m) => m.id !== data.messageId),
            );
          } else {
            // Message not in cache (older page, no cache yet) or malformed payload — refetch.
            queryClient.invalidateQueries({ queryKey: ["/api/community-chat/messages"] });
          }
        }
        if (data.type === "community_message_edited") {
          queryClient.invalidateQueries({ queryKey: COMMUNITY_PIN_QUERY_KEY });
          queryClient.invalidateQueries({ queryKey: ["/api/community-chat/search"] });
          queryClient.setQueryData<{ message: CommunityMessage | null }>(COMMUNITY_PIN_QUERY_KEY, (old) =>
            old && old.message && old.message.id === data.messageId
              ? { message: { ...old.message, content: data.content ?? old.message.content, editedAt: data.editedAt ?? old.message.editedAt } }
              : old);
          queryClient.setQueriesData<{ messages: CommunityMessage[]; truncated: boolean }>(
            { queryKey: ["/api/community-chat/search"] },
            (old) => old ? {
              ...old,
              messages: old.messages.map((item) => item.id === data.messageId
                ? { ...item, content: data.content ?? item.content, editedAt: data.editedAt ?? item.editedAt }
                : item),
            } : old,
          );
          if (detailMessageRef.current?.id === data.messageId) setDetailMessage(null);
          // In-place patch of the edited message's content/editedAt.
          const cached = queryClient.getQueryData<EnrichedMessage[]>(["/api/community-chat/messages"]);
          if (data.messageId && cached && cached.some((m) => m.id === data.messageId)) {
            queryClient.setQueryData<EnrichedMessage[]>(
              ["/api/community-chat/messages"],
              cached.map((m) =>
                m.id === data.messageId
                  ? {
                      ...m,
                      content: data.content ?? m.content,
                      editedAt: data.editedAt ?? m.editedAt,
                      hasEditHistory: data.hasEditHistory === true ? true : m.hasEditHistory,
                      // A recorded edit means one more history row exists.
                      editCount: data.hasEditHistory === true ? (m.editCount ?? 0) + 1 : m.editCount,
                    }
                  : m,
              ),
            );
          } else {
            // Message not in cache (older page, or no cache yet) — refetch.
            queryClient.invalidateQueries({ queryKey: ["/api/community-chat/messages"] });
          }
        }
        if (data.type === "community_reaction") {
          const cached = queryClient.getQueryData<EnrichedMessage[]>(["/api/community-chat/messages"]);
          if (data.messageId && data.userId && data.emoji && cached && cached.some((m) => m.id === data.messageId)) {
            queryClient.setQueryData<EnrichedMessage[]>(
              ["/api/community-chat/messages"],
              cached.map((m) => {
                if (m.id !== data.messageId) return m;
                const groups = m.reactions ?? [];
                const existing = groups.find((g) => g.emoji === data.emoji);
                let reactions: ReactionGroup[];
                if (data.added) {
                  if (existing) {
                    if (existing.userIds.includes(data.userId)) return m;
                    reactions = groups.map((g) =>
                      g.emoji === data.emoji ? { ...g, userIds: [...g.userIds, data.userId] } : g,
                    );
                  } else {
                    reactions = [...groups, { emoji: data.emoji, userIds: [data.userId] }];
                  }
                } else {
                  if (!existing || !existing.userIds.includes(data.userId)) return m;
                  reactions = groups
                    .map((g) =>
                      g.emoji === data.emoji ? { ...g, userIds: g.userIds.filter((id) => id !== data.userId) } : g,
                    )
                    .filter((g) => g.userIds.length > 0);
                }
                return { ...m, reactions };
              }),
            );
          } else {
            // Message not in cache (older page, or no cache yet) — refetch.
            queryClient.invalidateQueries({ queryKey: ["/api/community-chat/messages"] });
          }
        }
        if (data.type === "community_pin_changed") {
          queryClient.invalidateQueries({ queryKey: COMMUNITY_PIN_QUERY_KEY });
        }
        if (data.type === "poll_vote" || data.type === "poll_deleted") {
          if (data.pollId) queryClient.invalidateQueries({ queryKey: ["/api/polls", data.pollId] });
          if (data.type === "poll_deleted" && data.parentType === "community") {
            queryClient.invalidateQueries({ queryKey: ["/api/community-chat/messages"] });
          }
        }
        if (data.type === "community_typing" && data.userId !== currentUserIdRef.current) {
          setTypingUsers((prev) => {
            const next = new Map(prev);
            next.set(data.userId, data.chatUsername);
            return next;
          });
          const existing = typingTimeoutsRef.current.get(data.userId);
          if (existing) clearTimeout(existing);
          typingTimeoutsRef.current.set(data.userId, setTimeout(() => {
            setTypingUsers((prev) => {
              const next = new Map(prev);
              next.delete(data.userId);
              return next;
            });
          }, 3000));
        }
      } catch {}
    },
  });

  useEffect(() => {
    const timeouts = typingTimeoutsRef.current;
    return () => {
      timeouts.forEach((t) => clearTimeout(t));
    };
  }, []);

  const scrollToBottom = useCallback(() => {
    jumpToLatest();
    isNearBottomRef.current = true;
    setShowNewMessagesPill(false);
    setUnreadCount(0);
    setUnreadDividerId(null);
  }, [jumpToLatest]);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 2;
    isNearBottomRef.current = nearBottom;
    if (nearBottom) {
      setShowNewMessagesPill(false);
      setUnreadCount(0);
      setUnreadDividerId(null);
    }
  }, [scrollContainerRef]);

  // Tracks IDs of the previous message list so newly-arrived messages can be
  // identified for the unread divider (index math breaks under pagination).
  const prevMessageIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const prevIds = prevMessageIdsRef.current;
    if (messages) prevMessageIdsRef.current = new Set(messages.map((m) => m.id));
    // Key off ID delta, NOT list length: the API list is capped, so at the cap
    // new arrivals keep the length constant while old messages roll off.
    const newArrivals = computeNewArrivals(prevIds, messages);
    if (newArrivals.length > 0) {
      if (!isNearBottomRef.current) {
        setShowNewMessagesPill(true);
        setUnreadCount((c) => c + newArrivals.length);
        setUnreadDividerId((curr) => curr ?? newArrivals[0]);
      }
    }
  }, [messages]);

  const sendTypingEvent = useCallback(() => {
    const now = Date.now();
    if (now - lastTypingSentRef.current < 2000) return;
    lastTypingSentRef.current = now;
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && chatUsername) {
      ws.send(JSON.stringify({ type: "community_typing", chatUsername }));
    }
  }, [chatUsername]);

  const handleSend = useCallback(async () => {
    const content = message.trim();
    const file = pendingImageRef.current;
    const kbArticle = pendingKbArticleRef.current;
    const newsArticle = pendingNewsArticleRef.current;
    const reply = replyTargetRef.current;
    if (!content && !file && !kbArticle && !newsArticle) return;
    // Sending is an explicit request to follow this outgoing message, even
    // after browsing history. The shared scroller also follows image/keyboard
    // layout changes without pulling a reader away from older messages.
    isNearBottomRef.current = true;
    requestFollow();
    setShowNewMessagesPill(false);
    setUnreadCount(0);
    hapticLight();
    setMessage("");
    setPendingImage(null);
    pendingImageRef.current = null;
    setPendingKbArticle(null);
    pendingKbArticleRef.current = null;
    setPendingNewsArticle(null);
    pendingNewsArticleRef.current = null;
    setReplyTarget(null);
    setMentionQuery(null);
    mentionStartRef.current = null;
    setUnreadDividerId(null);
    const restore = () => {
      setMessage(content);
      if (file) {
        setPendingImage(file);
        pendingImageRef.current = file;
      }
      if (kbArticle) {
        setPendingKbArticle(kbArticle);
        pendingKbArticleRef.current = kbArticle;
      }
      if (newsArticle) {
        setPendingNewsArticle(newsArticle);
        pendingNewsArticleRef.current = newsArticle;
      }
      if (reply) setReplyTarget(reply);
    };
    try {
      const formData = new FormData();
      formData.append("content", content);
      if (file) formData.append("image", file);
      if (kbArticle) formData.append("kbArticleSlug", kbArticle.slug);
      if (newsArticle) formData.append("newsArticleId", newsArticle.id);
      if (reply) formData.append("replyToId", reply.id);
      const res = await uploadRequest("POST", "/api/community-chat/messages", formData);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast({ title: "Failed to send", description: data.error, variant: "destructive" });
        restore();
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["/api/community-chat/messages"] });
      if (isNearBottomRef.current) setTimeout(() => scrollToBottom(), 50);
    } catch {
      toast({ title: "Failed to send message", variant: "destructive" });
      restore();
    }
    setTimeout(() => {
      const el = messageInputRef.current;
      if (el) { el.style.height = "auto"; el.focus(); }
    }, 0);
  }, [message, requestFollow, scrollToBottom, toast]);

  const handleProfileClick = useCallback((userId: string) => {
    setProfileUserId(userId);
  }, []);
  const handlePollDeleted = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["/api/community-chat/messages"] });
  }, []);

  const handleReaction = useCallback(async (messageId: string, emoji: string) => {
    try {
      const response = await fetch(`/api/community-chat/messages/${messageId}/reactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emoji }),
        credentials: "include",
      });
      if (!response.ok) throw new Error("Reaction could not be saved");
      queryClient.invalidateQueries({ queryKey: ["/api/community-chat/messages"] });
    } catch {
      toast({ title: "Failed to react", variant: "destructive" });
    }
  }, [toast]);

  const handleDeleteMessage = useCallback(async (messageId: string) => {
    try {
      const res = await fetch(`/api/community-chat/messages/${messageId}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error();
      queryClient.invalidateQueries({ queryKey: ["/api/community-chat/messages"] });
      toast({ title: "Message deleted" });
    } catch {
      toast({ title: "Failed to delete", variant: "destructive" });
    }
  }, [toast]);

  // Trash icon on each row for admins: confirm first — it's a one-tap
  // permanent delete, unlike the buried moderation-menu path.
  const handleDeleteWithConfirm = useCallback((messageId: string) => {
    if (window.confirm("Delete this message for everyone?")) {
      handleDeleteMessage(messageId);
    }
  }, [handleDeleteMessage]);

  // Formatting toolbar: wraps the current selection in the composer with the
  // given markers, or inserts them and places the caret between.
  const applyFormat = useCallback((prefix: string, suffix: string = prefix) => {
    const el = messageInputRef.current;
    const start = el?.selectionStart ?? message.length;
    const end = el?.selectionEnd ?? start;
    const selected = message.slice(start, end);
    const next = message.slice(0, start) + prefix + selected + suffix + message.slice(end);
    setMessage(next);
    setTimeout(() => {
      const input = messageInputRef.current;
      if (!input) return;
      input.focus();
      const caret = selected
        ? end + prefix.length + suffix.length
        : start + prefix.length;
      input.setSelectionRange(caret, caret);
    }, 0);
  }, [message]);

  const handleUsernameComplete = useCallback((newUsername: string, notifPref: string) => {
    setChatUsername(newUsername);
    setChatNotifPref(notifPref);
    setShowUsernameDialog(false);
    queryClient.invalidateQueries({ queryKey: ["/api/user"] });
  }, []);

  const handleWarnUser = useCallback(async (userId: string, warnMsg: string) => {
    try {
      const res = await fetch("/api/community-chat/warn-user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, message: warnMsg }),
        credentials: "include",
      });
      if (!res.ok) throw new Error();
      toast({ title: "Warning sent to user" });
      setAdminAction(null);
    } catch {
      toast({ title: "Failed to send warning", variant: "destructive" });
    }
  }, [toast]);

  const handleBanUser = useCallback(async (userId: string) => {
    try {
      const res = await fetch("/api/community-chat/ban-user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
        credentials: "include",
      });
      if (!res.ok) {
        const data = await res.json();
        toast({ title: data.error || "Failed to ban", variant: "destructive" });
        return;
      }
      toast({ title: "User banned from community chat" });
      setAdminAction(null);
    } catch {
      toast({ title: "Failed to ban user", variant: "destructive" });
    }
  }, [toast]);

  // The message list mirrored into a ref so memoised callbacks can look up
  // messages without taking the whole list as a dep.
  const messagesRef = useRef<EnrichedMessage[] | undefined>(undefined);
  messagesRef.current = messages;

  const handleJumpToMessage = useCallback((id: string) => {
    const container = scrollContainerRef.current;
    const el = container?.querySelector(`[data-testid="community-message-${id}"]`) as HTMLElement | null;
    if (!el) {
      toast({ title: "That message isn't loaded", description: "It may be further up in history." });
      return;
    }
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("chat-jump-highlight");
    setTimeout(() => el.classList.remove("chat-jump-highlight"), 1600);
  }, [scrollContainerRef, toast]);

  const handleStartEdit = useCallback((id: string) => {
    setEditingMessageId(id);
  }, []);
  const handleCancelEdit = useCallback(() => {
    setEditingMessageId(null);
  }, []);
  const handleSaveEdit = useCallback(async (id: string, content: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/community-chat/messages/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
        credentials: "include",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast({ title: "Couldn't save edit", description: data.error, variant: "destructive" });
        return false;
      }
      queryClient.invalidateQueries({ queryKey: ["/api/community-chat/messages"] });
      return true;
    } catch {
      toast({ title: "Couldn't save edit", variant: "destructive" });
      return false;
    }
  }, [toast]);

  const handleReply = useCallback((username: string, messageId?: string) => {
    if (messageId) {
      const original = messagesRef.current?.find((m) => m.id === messageId);
      if (original) {
        setReplyTarget({
          id: original.id,
          username: original.chatUsername,
          content: original.content,
          hasImage: !!original.imageUrl,
          hasNews: !!original.newsArticleId,
        });
      }
    }
    const el = messageInputRef.current;
    const mention = `@${username} `;
    if (el) {
      const start = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? start;
      const before = message.slice(0, start);
      const after = message.slice(end);
      const newMsg = before + mention + after;
      setMessage(newMsg);
      setTimeout(() => {
        const pos = start + mention.length;
        el.setSelectionRange(pos, pos);
        el.focus();
      }, 0);
    } else {
      setMessage((prev) => prev + mention);
    }
  }, [message]);

  const handleAdminClose = useCallback((next?: string) => {
    if (next === "warn" && adminAction && "userId" in adminAction) {
      setAdminAction({ type: "warn", userId: adminAction.userId, username: adminAction.username });
    } else if (next === "review" && adminAction && "userId" in adminAction) {
      setAdminAction({ type: "review", userId: adminAction.userId, username: adminAction.username });
    } else {
      setAdminAction(null);
    }
  }, [adminAction]);

  const typingNames = useMemo(() => Array.from(typingUsers.values()), [typingUsers]);

  // Keep the composer pinned above the iOS on-screen keyboard: pad the page by
  // the keyboard height so the content shrinks instead of the page scrolling.
  const keyboardInset = useKeyboardInset();

  const isAdminUser = user?.role === "admin" || user?.role === "master_admin";
  const isBanned = user?.chatBanned === true;

  return (
    <div
      className="sh-panel sh-messaging-v11 flex flex-col h-full bg-card rounded-xl border border-card-border overflow-hidden"
      style={{
        overscrollBehavior: "none",
        paddingBottom: keyboardInset ? `${keyboardInset}px` : undefined,
        transition: keyboardInset ? "none" : "padding-bottom 150ms ease-out",
      }}
      data-testid="community-chat-page"
    >
      <div className="cm-v11-header flex items-center gap-3 px-5 py-4 border-b border-border flex-shrink-0 bg-card relative">
        <div className="flex items-center justify-center w-9 h-9 rounded-md bg-primary/10 text-primary flex-shrink-0">
          <Users className="w-[18px] h-[18px]" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-sm font-semibold" data-testid="text-community-title">Community Chat</h1>
            <Badge variant="secondary" className="text-[10px] uppercase font-bold" data-testid="badge-community-beta">Beta</Badge>
          </div>
          <p className="truncate text-xs text-muted-foreground mt-0.5" title={chatUsername || undefined}>
            Chatting as <span className="font-medium text-foreground">{chatUsername || "..."}</span>
            {isAdminUser && <Shield className="w-3 h-3 inline ml-1 text-primary" />}
          </p>
        </div>
        <NotificationSettingsPopover currentPref={chatNotifPref} onUpdate={setChatNotifPref} />
      </div>

      <LiveConnectionBanner status={wsStatus} className="mx-2 sm:mx-3 mt-2" />

      <CommunityPinnedBanner onPreview={setDetailMessage} canManage={isAdminUser} />
      <CommunitySearch onPreview={setDetailMessage} />

      <div ref={scrollContainerRef} onScroll={handleScroll} className="cm-v11-history flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 sm:px-5 sm:py-5 min-h-0">
        <div ref={contentRef} className="space-y-3">
        {isLoading ? (
          <div className="space-y-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className={`flex gap-3 ${i % 2 === 0 ? "flex-row-reverse" : ""}`}>
                <Skeleton className="h-10 w-10 rounded-full flex-shrink-0" />
                <div className={`space-y-2 ${i % 2 === 0 ? "items-end flex flex-col" : ""}`}>
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-16 w-48 max-w-full rounded-2xl" />
                </div>
              </div>
            ))}
          </div>
        ) : isError ? (
          <div className="flex items-center justify-center h-full">
            <QueryErrorState
              error={error}
              onRetry={() => refetch()}
              isRetrying={isFetching}
              resourceName="the chat"
              data-testid="error-community-chat"
            />
          </div>
        ) : !messages || messages.length === 0 ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <Users className="w-10 h-10 mx-auto mb-3 text-muted-foreground" />
              <p className="text-sm text-muted-foreground" data-testid="text-no-community-messages">No messages yet</p>
              <p className="text-xs text-muted-foreground mt-1">Be the first to say something!</p>
            </div>
          </div>
        ) : (
          <>
            {(() => {
              // Only snapshot once we actually have the loaded list; if we
              // snapshot during isLoading (empty array) the real history
              // would animate when it arrives.
              if (initialMessageIdsRef.current === null && !isLoading && messages) {
                initialMessageIdsRef.current = new Set(messages.map((m) => m.id));
              }
              return null;
            })()}
            {messages.map((msg, idx) => {
              const isMe = msg.userId === user?.id;
              const msgDate = new Date(msg.createdAt);
              const prevMsg = idx > 0 ? messages[idx - 1] : null;
              const prevDate = prevMsg ? new Date(prevMsg.createdAt) : null;
              const showSeparator = !prevDate || formatDateSeparator(msgDate) !== formatDateSeparator(prevDate);
              const msgIsAdmin = msg.isAdmin || false;

              // Consecutive bubbles from same user within 2min collapse: hide
              // avatar + name on continuation rows, tighter spacing.
              const sameRunAsPrev = !!prevMsg
                && !showSeparator
                && prevMsg.userId === msg.userId
                && (msgDate.getTime() - (prevDate?.getTime() ?? 0)) < 2 * 60 * 1000;
              const isFirstInRun = !sameRunAsPrev;

              const nextMsg = idx + 1 < messages.length ? messages[idx + 1] : null;
              const nextDate = nextMsg ? new Date(nextMsg.createdAt) : null;
              const nextDateSep = !!nextDate && formatDateSeparator(nextDate) !== formatDateSeparator(msgDate);
              const sameRunAsNext = !!nextMsg
                && !nextDateSep
                && nextMsg.userId === msg.userId
                && ((nextDate?.getTime() ?? 0) - msgDate.getTime()) < 2 * 60 * 1000;
              const isLastInRun = !sameRunAsNext;

              // Tail rounding: shrink the corner on the sender side that
              // touches the adjacent bubble in the run.
              const tailClass = isMe
                ? `${!isFirstInRun ? " rounded-tr-md" : ""}${!isLastInRun ? " rounded-br-md" : ""}`
                : `${!isFirstInRun ? " rounded-tl-md" : ""}${!isLastInRun ? " rounded-bl-md" : ""}`;

              const isNewSinceMount = initialMessageIdsRef.current
                ? !initialMessageIdsRef.current.has(msg.id)
                : false;

              const rowGap = isFirstInRun ? "mb-1" : "mb-0";
              const rowExtra = !isFirstInRun ? " -mt-0.5" : "";

              return (
                <CommunityMessageRow
                  key={msg.id}
                  msg={msg}
                  isMe={isMe}
                  msgIsAdmin={msgIsAdmin}
                  isFirstInRun={isFirstInRun}
                  isLastInRun={isLastInRun}
                  tailClass={tailClass}
                  isNewSinceMount={isNewSinceMount}
                  showSeparator={showSeparator}
                  dateSepLabel={formatDateSeparator(msgDate)}
                  rowGap={rowGap}
                  rowExtra={rowExtra}
                  msgDate={msgDate}
                  isAdminUser={isAdminUser}
                  isPinned={pinData?.message?.id === msg.id}
                  currentUserId={user?.id || ""}
                  selfUsername={chatUsername}
                  showUnreadDivider={unreadDividerId === msg.id}
                  isEditing={editingMessageId === msg.id}
                  onProfileClick={handleProfileClick}
                  onAdminMenu={setAdminAction}
                  onReply={handleReply}
                  onReact={handleReaction}
                  onPollDeleted={handlePollDeleted}
                  onJumpToMessage={handleJumpToMessage}
                  onStartEdit={handleStartEdit}
                  onCancelEdit={handleCancelEdit}
                  onSaveEdit={handleSaveEdit}
                  onShowHistory={setHistoryMessageId}
                  onDelete={handleDeleteWithConfirm}
                />
              );
            })}
            <div ref={messagesEndRef} />
          </>
        )}
        </div>
      </div>

      {(showNewMessagesPill || showLatest) && (
        <div className="relative z-10 h-0 shrink-0">
          <Button size="sm" variant="secondary" className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full shadow-lg text-xs gap-1 px-3" onClick={() => scrollToBottom()} data-testid="button-community-new-messages">
            <ChevronDown className="w-3 h-3" />
            {unreadCount > 0 ? `${unreadCount} new message${unreadCount === 1 ? "" : "s"}` : "Latest messages"}
          </Button>
        </div>
      )}

      {isBanned ? (
        <div className="border-t border-border p-4 flex-shrink-0 text-center bg-card" data-testid="text-chat-banned">
          <div className="flex items-center justify-center gap-2 text-destructive">
            <Ban className="w-4 h-4" />
            <p className="text-sm font-medium">You have been banned from community chat</p>
          </div>
        </div>
      ) : (
        <div className="cm-v11-composer border-t border-border p-3 sm:p-4 flex-shrink-0 bg-card ios-input-fix">
          <div className="cm-v11-composer-tools">
          {typingNames.length > 0 && (
            <div className="flex items-center gap-1.5 mb-1.5 px-1" data-testid="text-typing-indicator">
              <span className="text-xs text-muted-foreground italic">
                {typingNames.length === 1
                  ? `${typingNames[0]} is typing`
                  : typingNames.length === 2
                  ? `${typingNames[0]} and ${typingNames[1]} are typing`
                  : `${typingNames.length} people are typing`}
              </span>
              <BouncingDots />
            </div>
          )}
          {replyTarget && (
            <div className="mb-2 flex items-center gap-2 rounded-md border-l-2 border-primary bg-muted/40 px-2 py-1.5" data-testid="container-reply-target">
              <Reply className="w-3.5 h-3.5 text-primary flex-shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-medium text-primary truncate">Replying to {replyTarget.username}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {replyTarget.content || (replyTarget.hasImage ? "Photo" : replyTarget.hasNews ? "News article" : "…")}
                </p>
              </div>
              <Button
                size="icon"
                variant="ghost"
                className="h-6 w-6 flex-shrink-0"
                onClick={() => setReplyTarget(null)}
                data-testid="button-cancel-reply"
                aria-label="Cancel reply"
              >
                <X className="w-3 h-3" />
              </Button>
            </div>
          )}
          {pendingImage && imagePreviewUrl && (
            <div className="mb-2 inline-flex items-center gap-2 rounded-md border bg-muted/40 p-1.5 pr-2" data-testid="container-pending-image">
              <img
                src={imagePreviewUrl}
                alt="Pending attachment"
                className="h-12 w-12 rounded object-cover"
              />
              <span className="text-xs text-muted-foreground max-w-[140px] truncate">{pendingImage.name}</span>
              <Button
                size="icon"
                variant="ghost"
                className="h-6 w-6 flex-shrink-0"
                onClick={() => {
                  setPendingImage(null);
                  pendingImageRef.current = null;
                }}
                data-testid="button-remove-pending-image"
                aria-label="Remove image"
              >
                <X className="w-3 h-3" />
              </Button>
            </div>
          )}
          {pendingKbArticle && (
            <div className="mb-2 inline-flex items-center gap-2 rounded-md border bg-muted/40 p-1.5 pr-2 max-w-full" data-testid="container-pending-kb-article">
              <BookOpen className="w-4 h-4 text-primary flex-shrink-0 ml-1" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium truncate">{pendingKbArticle.title}</p>
                {pendingKbArticle.categoryName && (
                  <p className="text-[10px] text-muted-foreground truncate">{pendingKbArticle.categoryName}</p>
                )}
              </div>
              <Button
                size="icon"
                variant="ghost"
                className="h-6 w-6 flex-shrink-0"
                onClick={() => {
                  setPendingKbArticle(null);
                  pendingKbArticleRef.current = null;
                }}
                data-testid="button-remove-pending-kb-article"
                aria-label="Remove article link"
              >
                <X className="w-3 h-3" />
              </Button>
            </div>
          )}
          {pendingNewsArticle && (
            <div className="mb-2 inline-flex max-w-full items-center gap-2 rounded-md border bg-muted/40 p-1.5 pr-2" data-testid="container-pending-news-article">
              <Newspaper className="ml-1 h-4 w-4 flex-shrink-0 text-primary" />
              <div className="min-w-0 flex-1"><p className="truncate text-xs font-medium">{pendingNewsArticle.title}</p><p className="text-[10px] text-muted-foreground">News article</p></div>
              <Button size="icon" variant="ghost" className="h-6 w-6 flex-shrink-0" onClick={() => { setPendingNewsArticle(null); pendingNewsArticleRef.current = null; }} data-testid="button-remove-pending-news-article" aria-label="Remove news article"><X className="h-3 w-3" /></Button>
            </div>
          )}
          </div>
          <input
            ref={imageFileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            data-testid="input-community-image-file"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              if (!file.type.startsWith("image/")) {
                toast({ title: "Only images can be attached", variant: "destructive" });
                return;
              }
              if (file.size > 25 * 1024 * 1024) {
                toast({ title: "Image is too large (max 25 MB)", variant: "destructive" });
                return;
              }
              setPendingImage(file);
              pendingImageRef.current = file;
            }}
          />
          <div className="flex items-center gap-0.5 mb-1" data-testid="toolbar-formatting">
            <button
              type="button"
              onClick={() => applyFormat("**")}
              className="h-6 w-6 flex items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              data-testid="button-format-bold"
              aria-label="Bold"
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => applyFormat("*")}
              className="h-6 w-6 flex items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              data-testid="button-format-italic"
              aria-label="Italic"
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => applyFormat("~~")}
              className="h-6 w-6 flex items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              data-testid="button-format-strike"
              aria-label="Strikethrough"
            >
              <Strikethrough className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => applyFormat("`")}
              className="h-6 w-6 flex items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              data-testid="button-format-code"
              aria-label="Code"
            >
              <Code className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-end gap-2 relative">
            {mentionQuery !== null && participants && (
              <MentionAutocomplete
                query={mentionQuery}
                participants={participants}
                isAdmin={isAdminUser}
                onSelect={insertMention}
                selectedIndex={mentionIndex}
              />
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="icon"
                  variant="outline"
                  className="flex-shrink-0 h-9 w-9"
                  data-testid="button-composer-attach-menu"
                  aria-label="Add attachment"
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="sh-v11-app sh-messaging-v11" align="start" side="top">
                <DropdownMenuItem
                  onSelect={() => {
                    // Defer past Radix's close/focus-restore so the programmatic
                    // click on the hidden file input isn't swallowed.
                    setTimeout(() => imageFileInputRef.current?.click(), 0);
                  }}
                  data-testid="button-attach-community-image"
                >
                  <ImagePlus className="w-4 h-4 mr-2" />
                  Attach an image
                </DropdownMenuItem>
                {isAdminUser && (
                  <>
                    <DropdownMenuItem
                      onSelect={() => setKbPickerOpen(true)}
                      data-testid="button-attach-kb-article"
                    >
                      <BookOpen className="w-4 h-4 mr-2" />
                      Link a KB article
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setNewsPickerOpen(true)} data-testid="button-attach-news-article">
                      <Newspaper className="mr-2 h-4 w-4" />
                      Share a news article
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => setPollDialogOpen(true)}
                      data-testid="button-open-poll-composer"
                    >
                      <BarChart3 className="w-4 h-4 mr-2" />
                      Post a poll
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <Textarea
              ref={messageInputRef}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                if (e.target.value.trim()) sendTypingEvent();
                const el = e.target;
                el.style.height = "auto";
                el.style.height = Math.min(el.scrollHeight, 120) + "px";
                detectMention(e.target.value, el.selectionStart);
              }}
              onKeyDown={(e) => {
                if (mentionQuery !== null && participants) {
                  const q = mentionQuery.toLowerCase();
                  const filtered: Participant[] = [];
                  if (isAdminUser && "everyone".startsWith(q)) {
                    filtered.push({ username: "everyone", isAdmin: true });
                  }
                  for (const p of participants) {
                    if (p.username.toLowerCase().startsWith(q)) filtered.push(p);
                  }
                  if (filtered.length === 0) {
                    for (const p of participants) {
                      if (p.username.toLowerCase().includes(q) && !filtered.some(f => f.username === p.username)) filtered.push(p);
                    }
                  }
                  const shown = filtered.slice(0, 8);
                  if (shown.length > 0) {
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setMentionIndex(i => (i + 1) % shown.length);
                      return;
                    }
                    if (e.key === "ArrowUp") {
                      e.preventDefault();
                      setMentionIndex(i => (i - 1 + shown.length) % shown.length);
                      return;
                    }
                    if (e.key === "Enter" || e.key === "Tab") {
                      e.preventDefault();
                      insertMention(shown[mentionIndex].username);
                      return;
                    }
                    if (e.key === "Escape") {
                      e.preventDefault();
                      setMentionQuery(null);
                      mentionStartRef.current = null;
                      return;
                    }
                  }
                }
                handleSendButtonOnlyComposerKeyDown(e);
              }}
              onSelect={(e) => {
                const el = e.target as HTMLTextAreaElement;
                detectMention(el.value, el.selectionStart);
              }}
              placeholder="Type a message..."
              className="flex-1 min-h-[36px] max-h-[120px] resize-none text-sm"
              rows={1}
              data-testid="input-community-message"
            />
            <Button
              size="icon"
              className="flex-shrink-0 h-9 w-9"
              onClick={handleSend}
              disabled={!message.trim() && !pendingImage && !pendingKbArticle && !pendingNewsArticle}
              aria-label="Send message"
              data-testid="button-send-community-message"
            >
              <Send className="w-4 h-4" />
            </Button>
          </div>
          <p className="hidden sm:block text-[10px] text-muted-foreground mt-1 px-1" data-testid="text-formatting-hint">
            **bold** *italic* ~~strike~~ `code`
          </p>
        </div>
      )}

      <PollComposerDialog open={pollDialogOpen} onOpenChange={setPollDialogOpen} parentType="community" />
      <KbArticlePickerDialog
        open={kbPickerOpen}
        onOpenChange={setKbPickerOpen}
        onSelect={(article) => {
          setPendingKbArticle(article);
          pendingKbArticleRef.current = article;
          setKbPickerOpen(false);
        }}
      />
      {isAdminUser && <NewsArticlePickerDialog open={newsPickerOpen} onOpenChange={setNewsPickerOpen} onSelect={article => {
        setPendingNewsArticle(article);
        pendingNewsArticleRef.current = article;
      }} />}
      <UsernameSetupDialog open={showUsernameDialog} onComplete={handleUsernameComplete} />
      <UserProfileDialog
        userId={profileUserId}
        open={!!profileUserId}
        onOpenChange={(o) => { if (!o) setProfileUserId(null); }}
      />
      <MessageActionPopup
        action={adminAction}
        onClose={handleAdminClose}
        onDelete={handleDeleteMessage}
        onWarnSubmit={handleWarnUser}
        onBan={handleBanUser}
        onReply={handleReply}
        onProfile={handleProfileClick}
      />
      <EditHistoryDialog
        messageId={historyMessageId}
        onOpenChange={(o) => { if (!o) setHistoryMessageId(null); }}
      />
      <CommunityMessageDetail message={detailMessage} onClose={() => setDetailMessage(null)} />
    </div>
  );
}
