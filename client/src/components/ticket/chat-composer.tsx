import * as React from "react";
import { useState, useRef, useEffect, useMemo, useCallback, useImperativeHandle, forwardRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Paperclip, X, Send, Lock, Sparkles, Loader2, AlertTriangle, FileText, Film, BookOpen, Newspaper, Plus, Zap, Download, Bell, Activity } from "lucide-react";
import { QuickResponsePicker } from "@/components/quick-response-picker";
import { KbArticlePickerDialog, type KbArticleRef } from "@/components/kb-article-picker-dialog";
import { NewsArticlePickerDialog } from "@/components/news-article-picker-dialog";
import type { NewsArticleRef } from "@shared/news-attachments";
import { DownloadPickerDialog } from "@/components/download-picker-dialog";
import { appendDownloadLink } from "@/lib/download-links";
import { ServiceReferencePickerDialog, type ServiceReference } from "@/components/service-reference-picker-dialog";
import { appendServiceReference } from "@/lib/service-reference-links";
import { apiRequest } from "@/lib/queryClient";
import { handleSendButtonOnlyComposerKeyDown } from "@/lib/chat-composer-keyboard";
import { useToast } from "@/hooks/use-toast";
import { useTicketComposerSize } from "@/hooks/use-ticket-composer-size";
import { PendingTicketAttachment } from "./pending-attachment";
import {
  findUnfilledPlaceholders,
  walkPlaceholderOverlay,
  suggestKnownVariable,
  PLACEHOLDER_VARIABLE_LABELS,
  PLACEHOLDER_EMPTY_REASONS,
} from "@shared/quick-response-vars";

/**
 * Max bytes per attachment — mirror of the server's multer cap (25MB in
 * server/routes.ts). The server stays the source of truth; this only lets the
 * composer warn the customer before they hit send.
 */
const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;

/** Human-readable file size, e.g. "4.2 MB" / "812 KB". */
function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

export type ComposerSendPayload = {
  text: string;
  file: File | null;
  kb: KbArticleRef | null;
  news: NewsArticleRef | null;
  internal: boolean;
};

export interface ChatComposerHandle {
  clear: () => void;
  focus: () => void;
}

type Suggestion = { id: string; title: string; message: string };

type PlaceholderContext = {
  customer_name: string | null;
  ticket_subject: string | null;
  admin_name: string | null;
};

interface ChatComposerProps {
  ticketId: string;
  canReply: boolean;
  ticketClosed: boolean;
  disabledReason: string | null;
  adminUnclaimed: boolean;
  ticketClaimedByOther: boolean;
  isAdmin: boolean;
  userId: string | undefined;
  userFullName: string | undefined | null;
  placeholderContext: PlaceholderContext;
  suggestions?: Suggestion[];
  aiStatus?: { enabled: boolean };
  internalNotesCount: number;
  onRequestSend: (payload: ComposerSendPayload) => void;
  onTyping: () => void;
  onOpenInternalNotes: () => void;
  onClaimTicket: () => void;
  claimPending: boolean;
}

export const ChatComposer = forwardRef<ChatComposerHandle, ChatComposerProps>(function ChatComposer(props, ref) {
  const {
    ticketId,
    canReply,
    ticketClosed,
    disabledReason,
    adminUnclaimed,
    ticketClaimedByOther,
    isAdmin,
    userId,
    userFullName,
    placeholderContext,
    suggestions,
    aiStatus,
    internalNotesCount,
    onRequestSend,
    onTyping,
    onOpenInternalNotes,
    onClaimTicket,
    claimPending,
  } = props;

  const { toast } = useToast();

  const [message, setMessage] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [kbArticle, setKbArticle] = useState<KbArticleRef | null>(null);
  const [newsArticle, setNewsArticle] = useState<NewsArticleRef | null>(null);
  const [kbPickerOpen, setKbPickerOpen] = useState(false);
  const [newsPickerOpen, setNewsPickerOpen] = useState(false);
  const [downloadPickerOpen, setDownloadPickerOpen] = useState(false);
  const [serviceReferencePickerOpen, setServiceReferencePickerOpen] = useState(false);
  const [serviceReferenceKind, setServiceReferenceKind] = useState<ServiceReference["kind"]>("alert");
  const [composerMode, setComposerMode] = useState<"reply" | "internal">("reply");
  const [qrPickerOpen, setQrPickerOpen] = useState(false);
  const [aiSuggestCollapsed, setAiSuggestCollapsed] = useState(false);
  const [openTokenKey, setOpenTokenKey] = useState<string | null>(null);

  const messageInputRef = useRef<HTMLTextAreaElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);
  const placeholderOverlayRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Set by the "Quick responses" menu item; consumed in the menu's
  // onCloseAutoFocus so the popover opens only after the menu has fully
  // closed (a bare setTimeout races the menu's focus restore).
  const pendingQrOpenRef = useRef(false);
  const pendingDownloadOpenRef = useRef(false);
  const pendingNewsOpenRef = useRef(false);
  const pendingServiceReferenceOpenRef = useRef(false);
  const pendingServiceReferenceKindRef = useRef<ServiceReference["kind"]>("alert");

  // Reset on ticket change
  useEffect(() => {
    setMessage("");
    setImageFile(null);
    setKbArticle(null);
    setNewsArticle(null);
    setKbPickerOpen(false);
    setNewsPickerOpen(false);
    setDownloadPickerOpen(false);
    setServiceReferencePickerOpen(false);
    pendingDownloadOpenRef.current = false;
    pendingServiceReferenceOpenRef.current = false;
    pendingServiceReferenceKindRef.current = "alert";
    setServiceReferenceKind("alert");
    setQrPickerOpen(false);
    setComposerMode("reply");
    setAiSuggestCollapsed(false);
    setOpenTokenKey(null);
  }, [ticketId]);

  useTicketComposerSize(containerRef, toolsRef, messageInputRef, message);

  // Keep the placeholder overlay scroll in sync with the textarea scroll.
  const syncPlaceholderOverlayScroll = useCallback(() => {
    const ta = messageInputRef.current;
    const overlay = placeholderOverlayRef.current;
    if (!ta || !overlay) return;
    overlay.scrollTop = ta.scrollTop;
    overlay.scrollLeft = ta.scrollLeft;
  }, []);

  useEffect(() => {
    syncPlaceholderOverlayScroll();
  }, [message, syncPlaceholderOverlayScroll]);

  useImperativeHandle(ref, () => ({
    clear: () => {
      setMessage("");
      setImageFile(null);
      setKbArticle(null);
      setNewsArticle(null);
      // The useLayoutEffect on [message] will shrink the textarea back next frame,
      // but also reset focus + height eagerly so the next send feels snappy.
      requestAnimationFrame(() => {
        const el = messageInputRef.current;
        if (el) {
          el.style.height = "auto";
          el.focus({ preventScroll: true });
        }
      });
    },
    focus: () => {
      messageInputRef.current?.focus();
    },
  }), []);

  const applySuggestion = useCallback((text: string): boolean => {
    if (message.trim() && !window.confirm("Replace your current draft with this response?")) return false;
    setMessage(text);
    requestAnimationFrame(() => {
      messageInputRef.current?.focus();
    });
    return true;
  }, [message]);

  const aiDraftMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/tickets/${ticketId}/ai-draft`, undefined, { timeoutMs: 60_000 });
      return (await res.json()) as { draft: string; remaining: number };
    },
    onSuccess: (data) => {
      applySuggestion(data.draft);
      toast({ title: "AI draft ready", description: "Edit before sending." });
    },
    onError: (err: any) => {
      toast({ title: "AI draft failed", description: err?.message || "Try again later.", variant: "destructive" });
    },
  });

  const replaceTokenRange = useCallback((start: number, end: number, replacement: string, caretAfter: "end" | "select") => {
    setMessage((prev) => prev.slice(0, start) + replacement + prev.slice(end));
    setOpenTokenKey(null);
    requestAnimationFrame(() => {
      const el = messageInputRef.current;
      if (!el) return;
      el.focus();
      if (caretAfter === "select") {
        el.setSelectionRange(start, start + replacement.length);
      } else {
        const pos = start + replacement.length;
        el.setSelectionRange(pos, pos);
      }
    });
  }, []);

  const jumpToToken = useCallback((start: number, end: number) => {
    setOpenTokenKey(null);
    requestAnimationFrame(() => {
      const el = messageInputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(start, end);
    });
  }, []);

  const showPlaceholderOverlay = isAdmin;

  const overlayParts = useMemo(() => {
    if (!showPlaceholderOverlay || !message) return [];
    return walkPlaceholderOverlay(message, placeholderContext);
  }, [showPlaceholderOverlay, message, placeholderContext]);

  const hasPlaceholderHighlights = useMemo(
    () => overlayParts.some((p) => p.kind === "missing-token" || p.kind === "unknown-token"),
    [overlayParts],
  );

  useEffect(() => {
    if (!hasPlaceholderHighlights) setOpenTokenKey(null);
  }, [hasPlaceholderHighlights]);

  const draftUnfilledPlaceholders = useMemo(() => {
    if (!isAdmin) return [];
    const trimmed = message.trim();
    if (!trimmed) return [];
    return Array.from(new Set(findUnfilledPlaceholders(trimmed, placeholderContext)));
  }, [isAdmin, message, placeholderContext]);

  const isInternal = isAdmin && composerMode === "internal" && canReply;

  const attachmentOversize = !!imageFile && imageFile.size > MAX_ATTACHMENT_BYTES;

  const handleSend = useCallback(() => {
    const msgText = message.trim();
    const imgFile = imageFile;
    const kb = kbArticle;
    const news = newsArticle;
    const internal = isAdmin && composerMode === "internal";
    if (internal) {
      if (!msgText) return;
      onRequestSend({ text: msgText, file: null, kb: null, news: null, internal: true });
      return;
    }
    if (imgFile && imgFile.size > MAX_ATTACHMENT_BYTES) return;
    if (!msgText && !imgFile && !kb && !news) return;
    onRequestSend({ text: msgText, file: imgFile, kb, news, internal: false });
  }, [message, imageFile, kbArticle, newsArticle, isAdmin, composerMode, onRequestSend]);

  return (
    <div
      ref={containerRef}
      className={`border-t flex flex-col min-h-0 max-h-full flex-shrink-0 overflow-hidden ${isInternal ? "bg-amber-50/40 dark:bg-amber-950/20" : "bg-card"}`}
      data-testid="composer-container"
      data-composer-mode={isInternal ? "internal" : "reply"}
    >
      <div ref={toolsRef} className="min-h-0 overflow-y-auto overscroll-contain" data-testid="composer-tools">
      {isAdmin && canReply && (
        <div className="flex items-center gap-1 px-2 sm:px-3 pt-2">
          <Button
            type="button"
            size="sm"
            variant={composerMode === "reply" ? "secondary" : "ghost"}
            className="h-7 px-2.5 text-xs"
            onClick={() => setComposerMode("reply")}
            data-testid="tab-composer-reply"
          >
            Reply
          </Button>
          <Button
            type="button"
            size="sm"
            variant={composerMode === "internal" ? "secondary" : "ghost"}
            className={`h-7 px-2.5 text-xs gap-1 ${composerMode === "internal" ? "border border-amber-400 dark:border-amber-700 text-amber-800 dark:text-amber-300 bg-amber-100/70 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-950/50" : "text-amber-800 dark:text-amber-300"}`}
            onClick={() => setComposerMode("internal")}
            data-testid="tab-composer-internal"
          >
            <Lock className="w-3 h-3" />
            Internal note{internalNotesCount > 0 ? ` (${internalNotesCount})` : ""}
          </Button>
          {composerMode === "internal" && internalNotesCount > 0 && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-[11px] text-muted-foreground ml-auto"
              onClick={onOpenInternalNotes}
              data-testid="button-open-internal-notes"
            >
              View all
            </Button>
          )}
        </div>
      )}
      {disabledReason && (
        <div className="px-3 pt-2 flex items-center justify-between gap-2" data-testid="text-composer-disabled-reason">
          <span className="text-xs text-muted-foreground">{disabledReason}</span>
          {adminUnclaimed && !ticketClaimedByOther && (
            <Button
              type="button"
              size="sm"
              className="h-7 px-3 text-xs"
              onClick={onClaimTicket}
              disabled={claimPending}
              data-testid="button-claim-ticket-inline"
            >
              <Lock className="w-3 h-3 mr-1" />
              {claimPending ? "Claiming..." : "Claim to reply"}
            </Button>
          )}
        </div>
      )}
      <div className="px-2 sm:px-3">
        {isAdmin && canReply && composerMode === "reply" && ((suggestions && suggestions.length > 0) || aiStatus?.enabled) && (
          <div className="mb-2" data-testid="row-suggestions">
            {aiSuggestCollapsed && suggestions && suggestions.length > 0 ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-6 px-2 text-[11px] rounded-full text-muted-foreground"
                onClick={() => setAiSuggestCollapsed(false)}
                data-testid="button-expand-suggestions"
              >
                <Sparkles className="w-3 h-3 mr-1" />
                {suggestions.length} suggestion{suggestions.length === 1 ? "" : "s"}
              </Button>
            ) : (
              <div className="flex items-center gap-1.5">
                <div className="flex items-center gap-1.5 overflow-x-auto flex-1 min-w-0 pb-0.5" style={{ scrollbarWidth: "thin" }}>
                  <TooltipProvider delayDuration={300}>
                    {suggestions?.map((s) => (
                      <Tooltip key={s.id}>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            className="h-6 px-2 text-[11px] rounded-full flex-shrink-0"
                            onClick={() => applySuggestion(s.message)}
                            data-testid={`chip-suggestion-${s.id}`}
                          >
                            {s.title}
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-xs whitespace-pre-wrap text-xs">
                          {s.message}
                        </TooltipContent>
                      </Tooltip>
                    ))}
                  </TooltipProvider>
                </div>
                {aiStatus?.enabled && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-[11px] rounded-full flex-shrink-0"
                    onClick={() => aiDraftMutation.mutate()}
                    disabled={aiDraftMutation.isPending}
                    data-testid="button-ai-suggest"
                  >
                    {aiDraftMutation.isPending ? (
                      <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                    ) : (
                      <Sparkles className="w-3 h-3 mr-1" />
                    )}
                    AI
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
        {imageFile && (
          <>
            <PendingTicketAttachment file={imageFile} />
            <div
              className={`flex items-center gap-2 mb-2 p-2 rounded-md ${attachmentOversize ? "border border-destructive/50 bg-destructive/10 text-destructive" : "bg-accent"}`}
              data-testid="chip-attachment"
            >
              {attachmentOversize ? <AlertTriangle className="w-4 h-4 flex-shrink-0" /> :
                imageFile.type.startsWith("video/") ? <Film className="w-4 h-4 flex-shrink-0" /> :
                  imageFile.type.startsWith("image/") ? <Paperclip className="w-4 h-4 flex-shrink-0" /> :
                    <FileText className="w-4 h-4 flex-shrink-0" />}
              <span className="text-xs truncate flex-1">{imageFile.name}</span>
              <span
                className={`text-xs flex-shrink-0 ${attachmentOversize ? "" : "text-muted-foreground"}`}
                data-testid="text-attachment-size"
              >
                ({formatFileSize(imageFile.size)})
              </span>
              <Button size="icon" variant="ghost" onClick={() => setImageFile(null)} data-testid="button-remove-image">
                <X className="w-3 h-3" />
              </Button>
            </div>
            {attachmentOversize && (
              <p
                className="flex items-center gap-1.5 mb-2 text-[11px] text-destructive"
                data-testid="text-attachment-oversize-warning"
              >
                <AlertTriangle className="w-3 h-3 flex-shrink-0" />
                This file must be {formatFileSize(MAX_ATTACHMENT_BYTES)} or smaller. Remove it to send.
              </p>
            )}
          </>
        )}
        {kbArticle && (
          <div className="flex items-center gap-2 mb-2 p-2 bg-accent rounded-md" data-testid="chip-selected-kb">
            <BookOpen className="w-4 h-4 flex-shrink-0 text-primary" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium truncate">{kbArticle.title}</p>
              {kbArticle.categoryName && (
                <p className="text-[10px] text-muted-foreground truncate">{kbArticle.categoryName}</p>
              )}
            </div>
            <Button size="icon" variant="ghost" onClick={() => setKbArticle(null)} data-testid="button-remove-kb">
              <X className="w-3 h-3" />
            </Button>
          </div>
        )}
        {newsArticle && (
          <div className="flex items-center gap-2 mb-2 p-2 bg-accent rounded-md" data-testid="chip-selected-news">
            <Newspaper className="w-4 h-4 flex-shrink-0 text-primary" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium truncate">{newsArticle.title}</p>
              <p className="text-[10px] text-muted-foreground">News article</p>
            </div>
            <Button type="button" size="icon" variant="ghost" aria-label="Remove news article" onClick={() => setNewsArticle(null)} data-testid="button-remove-news">
              <X className="w-3 h-3" />
            </Button>
          </div>
        )}
        {draftUnfilledPlaceholders.length > 0 && (
          <div
            className="flex items-start gap-1.5 mb-2 text-[11px] text-amber-700 dark:text-amber-400"
            data-testid="hint-unfilled-placeholders"
          >
            <AlertTriangle className="w-3 h-3 mt-0.5 flex-shrink-0" />
            <span>
              This draft still has unfilled placeholders:{" "}
              {draftUnfilledPlaceholders.map((token, i) => (
                <span key={`${token}-${i}`}>
                  {i > 0 && ", "}
                  <code className="px-1 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 font-mono">
                    {token}
                  </code>
                </span>
              ))}
            </span>
          </div>
        )}
      </div>
      </div>
      <div className="p-2 sm:p-3 shrink-0">
        <div className="relative flex items-end gap-1.5 sm:gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="*/*"
            className="hidden"
            onChange={(e) => setImageFile(e.target.files?.[0] || null)}
          />
          {!isInternal && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="flex-shrink-0 h-9 w-9 self-end"
                  disabled={!canReply}
                  title="Add an attachment"
                  data-testid="button-composer-attach-menu"
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                side="top"
                onCloseAutoFocus={(e) => {
                  if (pendingServiceReferenceOpenRef.current) {
                    pendingServiceReferenceOpenRef.current = false;
                    e.preventDefault();
                    setServiceReferenceKind(pendingServiceReferenceKindRef.current);
                    setServiceReferencePickerOpen(true);
                    return;
                  }
                  if (pendingNewsOpenRef.current) {
                    pendingNewsOpenRef.current = false;
                    e.preventDefault();
                    setNewsPickerOpen(true);
                    return;
                  }
                  if (pendingDownloadOpenRef.current) {
                    pendingDownloadOpenRef.current = false;
                    e.preventDefault();
                    setDownloadPickerOpen(true);
                    return;
                  }
                  if (pendingQrOpenRef.current) {
                    pendingQrOpenRef.current = false;
                    // Keep focus off the trigger so the popover isn't
                    // immediately dismissed by the focus restore.
                    e.preventDefault();
                    setQrPickerOpen(true);
                  }
                }}
              >
                <DropdownMenuItem
                  onSelect={() => {
                    // Defer past Radix's close/focus-restore so the programmatic
                    // click on the hidden file input isn't swallowed.
                    setTimeout(() => fileInputRef.current?.click(), 0);
                  }}
                  data-testid="button-attach-image"
                >
                  <Paperclip className="w-4 h-4 mr-2" />
                  Attach image or file
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => setKbPickerOpen(true)}
                  data-testid="button-attach-kb"
                >
                  <BookOpen className="w-4 h-4 mr-2" />
                  Link a KB article
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => { pendingNewsOpenRef.current = true; }} data-testid="button-attach-news">
                  <Newspaper className="w-4 h-4 mr-2" />
                  Share a news article
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => { pendingDownloadOpenRef.current = true; }}
                  data-testid="button-link-download"
                >
                  <Download className="w-4 h-4 mr-2" />
                  Link a download
                </DropdownMenuItem>
                {isAdmin && (
                  <>
                    <DropdownMenuItem
                      onSelect={() => {
                        pendingServiceReferenceKindRef.current = "alert";
                        pendingServiceReferenceOpenRef.current = true;
                      }}
                      data-testid="button-link-service-alert"
                    >
                      <Bell className="w-4 h-4 mr-2" />
                      Link a service alert
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => {
                        pendingServiceReferenceKindRef.current = "update";
                        pendingServiceReferenceOpenRef.current = true;
                      }}
                      data-testid="button-link-service-update"
                    >
                      <Activity className="w-4 h-4 mr-2" />
                      Link a service update
                    </DropdownMenuItem>
                  </>
                )}
                {isAdmin && userId && (
                  <DropdownMenuItem
                    onSelect={() => {
                      pendingQrOpenRef.current = true;
                    }}
                    data-testid="button-quick-responses"
                  >
                    <Zap className="w-4 h-4 mr-2" />
                    Quick responses
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {isAdmin && userId && !isInternal && canReply && (
            <QuickResponsePicker
              adminId={userId}
              context={{
                customer_name: placeholderContext.customer_name,
                ticket_subject: placeholderContext.ticket_subject,
                admin_name: placeholderContext.admin_name,
              }}
              onInsert={applySuggestion}
              open={qrPickerOpen}
              onOpenChange={setQrPickerOpen}
              hideTrigger
            />
          )}
          <div className="relative flex-1">
            {showPlaceholderOverlay && hasPlaceholderHighlights && (
              <div
                ref={placeholderOverlayRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden rounded-md border border-transparent px-3 py-2 text-sm leading-5 text-transparent whitespace-pre-wrap break-words"
                data-testid="overlay-placeholder-highlights"
              >
                {overlayParts.map((part, i) => {
                  if (part.kind === "text") {
                    return <span key={i}>{part.value}</span>;
                  }
                  if (part.kind === "filled-token") {
                    return <span key={i}>{part.raw}</span>;
                  }
                  const tokenKey = `${i}-${part.start}`;
                  const isMissing = part.kind === "missing-token";
                  const variable = isMissing ? part.variable : undefined;
                  const label = variable
                    ? PLACEHOLDER_VARIABLE_LABELS[variable] ?? variable
                    : null;
                  const reason = variable
                    ? PLACEHOLDER_EMPTY_REASONS[variable] ?? null
                    : null;
                  const liveValue = (() => {
                    if (!variable) return "";
                    const v = (placeholderContext as Record<string, unknown>)[variable];
                    return v == null ? "" : String(v).trim();
                  })();
                  const suggestion = !isMissing
                    ? suggestKnownVariable(part.raw)
                    : null;
                  return (
                    <Popover
                      key={tokenKey}
                      open={openTokenKey === tokenKey}
                      onOpenChange={(o) => setOpenTokenKey(o ? tokenKey : null)}
                    >
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className="pointer-events-auto rounded bg-amber-200/70 dark:bg-amber-900/50 underline decoration-amber-600 decoration-2 underline-offset-2 text-transparent cursor-pointer p-0 m-0 border-0 align-baseline focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                          data-testid={`overlay-placeholder-token-${i}`}
                          aria-label={
                            isMissing
                              ? `Fix unfilled placeholder ${part.raw}`
                              : `Fix unknown placeholder ${part.raw}`
                          }
                        >
                          {part.raw}
                        </button>
                      </PopoverTrigger>
                      <PopoverContent
                        align="start"
                        side="top"
                        className="w-64 p-0 pointer-events-auto"
                        data-testid={`popover-placeholder-${i}`}
                      >
                        <div className="p-3 space-y-1">
                          <div
                            className="text-xs font-mono break-all"
                            data-testid={`text-placeholder-token-${i}`}
                          >
                            {part.raw}
                          </div>
                          {isMissing ? (
                            <p
                              className="text-xs text-muted-foreground"
                              data-testid={`text-placeholder-explanation-${i}`}
                            >
                              {liveValue
                                ? `${label} is now available — insert it below.`
                                : `${label} is empty. ${reason ?? ""}`}
                            </p>
                          ) : (
                            <p
                              className="text-xs text-muted-foreground"
                              data-testid={`text-placeholder-explanation-${i}`}
                            >
                              {suggestion ? (
                                <>Did you mean <code className="px-1 py-0.5 rounded bg-accent font-mono">{`{{${suggestion}}}`}</code>?</>
                              ) : (
                                <>Unknown placeholder — replace it with a value or remove it.</>
                              )}
                            </p>
                          )}
                        </div>
                        <div className="border-t flex flex-col">
                          {isMissing && liveValue && (
                            <button
                              type="button"
                              className="px-3 py-2 text-left text-sm hover:bg-accent"
                              onClick={() =>
                                replaceTokenRange(part.start, part.end, liveValue, "end")
                              }
                              data-testid={`button-placeholder-insert-${i}`}
                            >
                              Insert "{liveValue}"
                            </button>
                          )}
                          {!isMissing && suggestion && (
                            <button
                              type="button"
                              className="px-3 py-2 text-left text-sm hover:bg-accent"
                              onClick={() =>
                                replaceTokenRange(
                                  part.start,
                                  part.end,
                                  `{{${suggestion}}}`,
                                  "select",
                                )
                              }
                              data-testid={`button-placeholder-replace-${i}`}
                            >
                              Use <code className="px-1 py-0.5 rounded bg-accent font-mono">{`{{${suggestion}}}`}</code>
                            </button>
                          )}
                          <button
                            type="button"
                            className="px-3 py-2 text-left text-sm hover:bg-accent text-destructive"
                            onClick={() =>
                              replaceTokenRange(part.start, part.end, "", "end")
                            }
                            data-testid={`button-placeholder-remove-${i}`}
                          >
                            Remove placeholder
                          </button>
                          <button
                            type="button"
                            className="px-3 py-2 text-left text-sm hover:bg-accent"
                            onClick={() => jumpToToken(part.start, part.end)}
                            data-testid={`button-placeholder-edit-${i}`}
                          >
                            Edit manually
                          </button>
                        </div>
                      </PopoverContent>
                    </Popover>
                  );
                })}
                {message.endsWith("\n") && "\u200b"}
              </div>
            )}
            <Textarea
              ref={messageInputRef}
              value={message}
              onChange={(e) => {
                const val = e.target.value;
                setMessage(val);
                if (val.trim()) onTyping();
                if (isAdmin) {
                  if (val.length === 0 && aiSuggestCollapsed) {
                    setAiSuggestCollapsed(false);
                  } else if (val.length > 0 && !aiSuggestCollapsed) {
                    setAiSuggestCollapsed(true);
                  }
                }
              }}
              onFocus={() => {
                if (isAdmin && !aiSuggestCollapsed) setAiSuggestCollapsed(true);
              }}
              onKeyDown={handleSendButtonOnlyComposerKeyDown}
              onScroll={syncPlaceholderOverlayScroll}
              placeholder={
                !canReply
                  ? (ticketClosed ? "Ticket is closed" : "Claim ticket to reply")
                  : isInternal
                    ? "Write a private note for other admins..."
                    : "Type a message..."
              }
              disabled={!canReply}
              className={`relative w-full min-h-[80px] resize-none text-base sm:text-sm py-2 leading-5 whitespace-pre-wrap break-words ${isInternal ? "bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700" : "bg-transparent"}`}
              style={{ overflowY: "auto", overscrollBehavior: "contain" }}
              rows={4}
              data-testid="input-message"
            />
          </div>
          <Button
            type="button"
            size="icon"
            className={`flex-shrink-0 h-9 w-9 self-end ${isInternal ? "bg-amber-500 hover:bg-amber-600 text-white" : ""}`}
            disabled={
              !canReply ||
              (isInternal
                ? !message.trim()
                : (attachmentOversize || (!message.trim() && !imageFile && !kbArticle && !newsArticle)))
            }
            onClick={handleSend}
            data-testid="button-send-message"
            onPointerDown={event => {
              if (document.activeElement === messageInputRef.current) event.preventDefault();
            }}
            onMouseDown={event => {
              if (document.activeElement === messageInputRef.current) event.preventDefault();
            }}
            title={isInternal ? "Save internal note" : "Send message"}
          >
            {isInternal ? <Lock className="w-4 h-4" /> : <Send className="w-4 h-4" />}
          </Button>
        </div>
      </div>
      <KbArticlePickerDialog
        open={kbPickerOpen}
        onOpenChange={setKbPickerOpen}
        onSelect={(article) => { setKbArticle(article); setKbPickerOpen(false); }}
      />
      <NewsArticlePickerDialog open={newsPickerOpen} onOpenChange={setNewsPickerOpen} onSelect={setNewsArticle} />
      <DownloadPickerDialog
        open={downloadPickerOpen}
        onOpenChange={setDownloadPickerOpen}
        onSelect={(download) => {
          setMessage(draft => appendDownloadLink(draft, download));
          setDownloadPickerOpen(false);
        }}
      />
      <ServiceReferencePickerDialog
        open={serviceReferencePickerOpen}
        kind={serviceReferenceKind}
        onOpenChange={(open) => {
          setServiceReferencePickerOpen(open);
        }}
        onCloseAutoFocus={() => requestAnimationFrame(() => messageInputRef.current?.focus({ preventScroll: true }))}
        onSelect={(reference) => {
          setMessage(draft => appendServiceReference(draft, reference));
          setServiceReferencePickerOpen(false);
        }}
      />
    </div>
  );
});
