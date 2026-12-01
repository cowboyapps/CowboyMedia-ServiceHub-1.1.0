import "./_group.css";
import { ArrowLeft, Check, CheckCheck, ChevronDown, Copy, Download, ExternalLink, FileText, MoreVertical, Paperclip, Plus, Send } from "lucide-react";
import { format } from "date-fns";
import { CurrentChrome } from "./_CurrentChrome";
import { useState } from "react";

// Sample data annotation: fictional ticket and conversation fixtures in the source message shape.
const ticket = { id: "T-2048", subject: "Can't connect after account migration", status: "open", priority: "medium", createdAt: new Date("2025-06-17T10:14:00"), description: "After moving our account to the new portal, the desktop app no longer connects. I can sign in on the website, but the app keeps timing out." };
const messages = [
  { id: "msg-1", senderId: "customer-17", senderName: "Jordan Lee", senderRole: "customer", createdAt: new Date("2025-06-17T10:14:00"), message: "After moving our account to the new portal, the desktop app no longer connects. I can sign in on the website, but the app keeps timing out.", read: false },
  { id: "msg-2", senderId: "support-4", senderName: "Alex Morgan", senderRole: "admin", createdAt: new Date("2025-06-17T10:38:00"), message: "Automated Message: Thanks for reaching out, Jordan. I’ve refreshed the connection profile on your account. Please restart the desktop app and try again. If it still times out, reply here and we’ll keep looking. See the connection checklist at https://support.cowboymedia.example/connection-checklist.", read: true },
  { id: "msg-3", senderId: "customer-17", senderName: "Jordan Lee", senderRole: "customer", createdAt: new Date("2025-06-17T11:02:00"), message: "That fixed the sign-in. I’ve attached the connection log in case it helps you investigate the timeout.", read: true, imageUrl: "https://files.cowboymedia.example/attachments/connection-log.txt" },
];

function TicketMessage({ message }: { message: typeof messages[number] }) {
  const isMe = message.senderId === "customer-17";
  const link = "https://support.cowboymedia.example/connection-checklist";
  const messageBeforeLink = message.message.split(link)[0];
  return (
    <div className={isMe ? "flex flex-row-reverse gap-2 mt-3" : "flex gap-2 mt-3"} data-testid={`message-${message.id}`}>
      <button type="button" disabled={isMe} className="flex-shrink-0 mt-0.5 rounded-full" data-testid={`button-avatar-msg-${message.id}`}>
        <span className={`flex h-8 w-8 items-center justify-center rounded-full border border-border text-[13px] font-medium ${isMe ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>{message.senderName[0]}</span>
      </button>
      <div className={`max-w-[80%] sm:max-w-[70%] min-w-0 space-y-0.5 ${isMe ? "items-end" : ""}`}>
        <div className={isMe ? "text-right" : ""} data-testid={`text-chat-sender-${message.id}`}>
          {isMe ? <p className="text-xs font-medium">You</p> : <button type="button" className="text-xs font-medium">{message.senderName}</button>}
          {!isMe && <p className="text-[10px] text-muted-foreground">CowboyMedia Support</p>}
        </div>
        <div className={`rounded-2xl p-3 sm:p-4 text-[15px] leading-relaxed whitespace-pre-wrap overflow-hidden shadow-sm border ${isMe ? "bg-primary border-transparent text-primary-foreground" : "bg-card border-card-border text-card-foreground"}`} style={{ overflowWrap: "anywhere", wordBreak: "break-word" }}>
          <div data-testid={`message-body-${message.id}`}>
            {message.id === "msg-2"
              ? <><strong>Automated Message:</strong>{messageBeforeLink.slice("Automated Message:".length)}<span className="inline-flex max-w-full align-baseline items-center gap-1 rounded-md bg-black/5 dark:bg-white/10 px-1.5 py-0.5 mx-0.5 text-[0.92em]">
                <a href={link} target="_blank" rel="noopener noreferrer" title={link} className="min-w-0 max-w-[min(24rem,70vw)] truncate underline underline-offset-2">{link.replace("https://", "")}</a>
                <a href={link} target="_blank" rel="noopener noreferrer" aria-label="Open connection checklist" className="shrink-0"><ExternalLink className="w-3 h-3" /></a>
                <button type="button" aria-label="Copy full connection checklist link" className="shrink-0 rounded p-0.5 hover:bg-black/10 dark:hover:bg-white/10"><Copy className="w-3 h-3" /></button>
              </span>.</>
              : message.message}
          </div>
          {message.imageUrl && <a href={message.imageUrl} target="_blank" rel="noopener noreferrer" download className="mt-2 flex items-center gap-2 p-2 bg-background/50 rounded-md hover:bg-background/80 transition-colors" data-testid="file-attachment">
            <FileText className="w-4 h-4 flex-shrink-0" /><span className="text-xs underline break-all">{message.imageUrl.split("/").pop()}</span><Download className="w-3 h-3 flex-shrink-0 ml-auto" />
          </a>}
        </div>
        <div className={`flex items-center gap-1.5 ${isMe ? "justify-end" : ""}`}>
          <p className="text-[10px] sm:text-xs text-muted-foreground">{format(message.createdAt, "h:mm a")}{isMe && <span className={`ml-1.5 inline-flex items-center gap-0.5 ${message.read ? "text-primary" : ""}`} aria-label={message.read ? "Read by recipient" : "Sent to server"}>{message.read ? <CheckCheck className="h-3 w-3" aria-hidden /> : <Check className="h-3 w-3" aria-hidden />}{message.read ? "Read" : "Sent"}</span>}</p>
        </div>
      </div>
    </div>
  );
}

function TicketContent() {
  const [draft, setDraft] = useState("");
  const [attachmentName, setAttachmentName] = useState("");
  return (
    <div className="flex flex-1 flex-col min-h-0 overflow-hidden px-3 pt-2 sm:px-6 sm:pt-3" data-testid="ticket-detail-view" data-ticket-phone="false">
      <div className="ticket-conversation-header flex items-center gap-2 pb-3 flex-shrink-0 min-w-0 border-b border-border mb-3" style={{ minHeight: "48px" }}>
        <button type="button" className="h-8 w-8 flex-shrink-0 inline-flex items-center justify-center rounded-md hover:bg-accent" data-testid="button-back-tickets"><ArrowLeft className="w-4 h-4" /></button>
        <div className="flex-1 min-w-0 flex items-center gap-2">
          <h2 className="font-semibold text-base truncate" title={ticket.subject} data-testid="text-ticket-subject">{ticket.subject}</h2>
          <span className="rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">{ticket.status}</span>
          <span className="rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize bg-primary/10 dark:bg-primary/20 text-primary">{ticket.priority}</span>
        </div>
        <button type="button" className="h-8 w-8 flex-shrink-0 inline-flex items-center justify-center rounded-md hover:bg-accent" aria-label="Ticket actions"><MoreVertical className="w-4 h-4" /></button>
      </div>
      <section className="sh-panel flex-1 flex flex-col min-h-0 relative rounded-xl border border-card-border bg-card overflow-hidden">
        <div className="flex-1 flex flex-col min-h-0 relative">
          <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden" data-testid="ticket-history-region">
            <div data-testid="ticket-message-scroll" tabIndex={0} aria-label="Ticket conversation" className="flex-1 min-h-0 overflow-y-auto overscroll-contain" style={{ WebkitOverflowScrolling: "touch", touchAction: "pan-y" }}>
              <div>
                <div className="px-5 py-4 border-b border-border bg-card">
                  <p className="text-[15px] whitespace-pre-wrap text-card-foreground leading-relaxed" style={{ overflowWrap: "anywhere", wordBreak: "break-word" }} data-testid="text-ticket-description">{ticket.description}</p>
                  <p className="text-[11px] font-medium text-muted-foreground mt-4 uppercase tracking-wider">Opened {ticket.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} at 10:14 AM</p>
                </div>
                <div className="p-4 sm:p-5">
                  <div className="flex items-center gap-3 my-3 sm:my-4" data-testid={`date-separator-${messages[0].id}`}>
                    <div className="flex-1 h-px bg-border" /><span className="text-xs text-muted-foreground font-medium px-2">June 17, 2025</span><div className="flex-1 h-px bg-border" />
                  </div>
                  {messages.map((message) => <TicketMessage key={message.id} message={message} />)}
                </div>
              </div>
            </div>
          </div>
          <div className="border-t flex flex-col min-h-0 max-h-full flex-shrink-0 overflow-hidden bg-card" data-testid="composer-container">
            <div className="p-2 sm:p-3 shrink-0">
              {attachmentName && <div className="flex items-center gap-2 mb-2 p-2 rounded-md bg-accent" data-testid="chip-attachment"><Paperclip className="w-4 h-4 flex-shrink-0" /><span className="text-xs truncate flex-1">{attachmentName}</span></div>}
              <div className="relative flex items-end gap-1.5 sm:gap-2">
                <label className="flex-shrink-0 h-9 w-9 self-end inline-flex items-center justify-center rounded-md hover:bg-accent cursor-pointer" title="Add an attachment" data-testid="button-composer-attach-menu">
                  <Plus className="w-4 h-4" /><input type="file" className="hidden" onChange={(event) => setAttachmentName(event.target.files?.[0]?.name ?? "")} />
                </label>
                <div className="relative flex-1">
                  <textarea value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Type a message..." className="relative w-full min-h-[80px] resize-none text-base sm:text-sm py-2 leading-5 whitespace-pre-wrap break-words rounded-md border border-input bg-transparent px-3 shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring" rows={4} data-testid="input-message" />
                </div>
                <button type="button" className="flex-shrink-0 h-9 w-9 self-end inline-flex items-center justify-center rounded-md bg-primary text-primary-foreground hover:opacity-90" data-testid="button-send-message" aria-label="Send message" onClick={() => setDraft("")}><Send className="w-4 h-4" /></button>
              </div>
            </div>
          </div>
        </div>
      </section>
      <button type="button" className="sr-only" aria-label="Latest messages"><ChevronDown /></button>
    </div>
  );
}

export function CurrentTicket() {
  return <CurrentChrome page="Current ticket conversation"><TicketContent /></CurrentChrome>;
}
