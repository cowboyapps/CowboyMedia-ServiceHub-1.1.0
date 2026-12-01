import "./_group.css";
import "./_v11.css";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { ArrowLeft, Check, CheckCheck, ChevronDown, Clock3, Copy, FileText, Image, MoreHorizontal, Paperclip, Play, Plus, Send, Smile, Video, X } from "lucide-react";
import { format } from "date-fns";
import { V11Chrome } from "./_V11Chrome";

type Attachment = { name: string; kind: "image" | "video" | "file"; size: string };
type Message = {
  id: string; sender: string; own: boolean;
  createdAt: Date; text: string; edited?: boolean; read?: boolean; attachment?: Attachment[];
};
const initialMessages: Message[] = [
  { id: "msg-1", sender: "Jordan Lee", own: true, createdAt: new Date("2025-06-18T13:52:00"), text: "The CowboyMedia app on my Fire TV keeps going back to the home screen when I choose a movie. Live TV still opens. I’ve restarted the app and the TV, but it’s still happening." },
  { id: "msg-2", sender: "Alex Morgan", own: false, createdAt: new Date("2025-06-18T14:05:00"), text: "Thanks for the details, Jordan. We’re sorry the VOD app is closing on your Fire TV. I’ve added the device details to our investigation so the team can compare them with the playback reports. Live TV being available is useful context. We’ll follow up here when we have something specific to try." },
  { id: "msg-3", sender: "Jordan Lee", own: true, createdAt: new Date("2025-06-18T14:22:00"), text: "Here’s a photo of the screen just before it returns home, plus a short clip and the app log. I haven’t changed any account settings.", read: true, attachment: [
    { name: "fire-tv-playback-screen.jpg", kind: "image", size: "842 KB" },
    { name: "playback-return-home.mp4", kind: "video", size: "4.8 MB" },
    { name: "app-session-log.txt", kind: "file", size: "18 KB" },
  ] },
];
const checklistUrl = "https://support.cowboymedia.example/fire-tv-playback";

function MessageItem({ message, onCopy, onReact, onEdit, onOpenAttachment }: {
  message: Message; onCopy: (text: string) => void; onReact: (id: string) => void;
  onEdit: (message: Message) => void; onOpenAttachment: (attachment: Attachment) => void;
}) {
  const [reacted, setReacted] = useState(false);
  const isJordan = message.own;
  return (
    <article className={`v11-message ${isJordan ? "mine" : ""}`} data-testid={`message-${message.id}`}>
      <div className={`v11-avatar ${isJordan ? "" : "agent"}`} aria-hidden="true">{isJordan ? "JL" : "AM"}</div>
      <div className="v11-message-body">
        <div className="v11-sender"><span>{isJordan ? "You" : message.sender}</span>{!isJordan && <small>CowboyMedia Support</small>}</div>
        <div className="v11-bubble" data-testid={`message-body-${message.id}`}>
          {message.text}
          {message.id === "msg-2" && <> <a href={checklistUrl} target="_blank" rel="noreferrer" className="v11-link-wrap" title={checklistUrl}>{checklistUrl}</a></>}
          {message.attachment && <div className="v11-attachments">
            {message.attachment.map((attachment) => (
              <button type="button" key={attachment.name} className="v11-attachment" aria-label={`Preview ${attachment.name}`} onClick={() => onOpenAttachment(attachment)}>
                {attachment.kind === "image" && <img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='76' viewBox='0 0 96 76'%3E%3Crect width='96' height='76' fill='%232b4548'/%3E%3Crect x='9' y='9' width='78' height='58' rx='5' fill='%23131e28'/%3E%3Cpath d='M17 49h61' stroke='%2363b6a6' stroke-width='4'/%3E%3Ccircle cx='49' cy='31' r='10' fill='%23d29a61'/%3E%3C/svg%3E" alt="" />}
                {attachment.kind === "video" && <span className="v11-video-thumb"><Play size={15} fill="currentColor" /></span>}
                {attachment.kind === "file" && <FileText size={22} style={{ color: "hsl(var(--primary))", flex: "0 0 auto" }} />}
                <span className="v11-attachment-copy"><strong>{attachment.name}</strong><small>{attachment.kind.toUpperCase()} · {attachment.size}</small></span>
              </button>
            ))}
          </div>}
        </div>
        <div className="v11-message-meta">
          <time>{format(message.createdAt, "h:mm a")}</time>
          {message.edited && <span>· edited</span>}
          {isJordan && <span aria-label={message.read ? "Read by support" : "Sent"} style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>{message.read ? <CheckCheck size={12} /> : <Check size={12} />}{message.read ? "Read" : "Sent"}</span>}
          {!isJordan && <details className="v11-message-menu">
            <summary aria-label="Message actions"><MoreHorizontal size={17} /></summary>
            <div className="v11-menu-pop" role="group" aria-label="Support message actions">
              <button type="button" onClick={() => onCopy(message.text)}><Copy size={13} />Copy message</button>
              <button type="button" onClick={() => { setReacted((value) => !value); onReact(message.id); }}><Smile size={13} />{reacted ? "Remove thanks" : "Send thanks"}</button>
            </div>
          </details>}
          {isJordan && <details className="v11-message-menu">
            <summary aria-label="Your message actions"><MoreHorizontal size={17} /></summary>
            <div className="v11-menu-pop" role="group" aria-label="Your message actions">
              <button type="button" onClick={() => onCopy(message.text)}><Copy size={13} />Copy message</button>
              <button type="button" onClick={() => onEdit(message)}><FileText size={13} />Edit your message</button>
            </div>
          </details>}
        </div>
      </div>
    </article>
  );
}

function TicketContent() {
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [earlierOpen, setEarlierOpen] = useState(false);
  const [viewer, setViewer] = useState<Attachment | null>(null);
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const history = scrollRef.current;
    if (history) history.scrollTop = history.scrollHeight;
  }, []);

  const toast = (text: string) => {
    setNotice(text);
    window.setTimeout(() => setNotice(""), 2600);
  };
  const copyText = async (text: string) => {
    try {
      if (!navigator.clipboard) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(text);
      toast("Copied to clipboard");
    } catch {
      toast("Copy is unavailable in this preview");
    }
  };
  const addFile = (event: ChangeEvent<HTMLInputElement>) => setFile(event.target.files?.[0] ?? null);
  const sendMessage = (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text && !file) return;
    const attachment: Attachment[] = file ? [{ name: file.name, kind: file.type.startsWith("image/") ? "image" : file.type.startsWith("video/") ? "video" : "file", size: `${Math.max(1, Math.round(file.size / 1024))} KB` }] : [];
    setMessages((items) => [...items, { id: `msg-local-${Date.now()}`, sender: "Jordan Lee", own: true, createdAt: new Date(), text: text || "Attachment added.", attachment, read: false }]);
    setDraft(""); setFile(null);
    if (fileRef.current) fileRef.current.value = "";
    toast("Demo message added locally — nothing was sent to support.");
    window.setTimeout(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }), 30);
  };
  const editMessage = (message: Message) => { setEditingId(message.id); setEditText(message.text); };
  const saveEdit = (event: FormEvent) => {
    event.preventDefault();
    if (!editingId || !editText.trim()) return;
    setMessages((items) => items.map((message) => message.id === editingId ? { ...message, text: editText.trim(), edited: true } : message));
    setEditingId(null); toast("Your message was edited in this local preview.");
  };

  const renderMessage = (message: Message) => editingId === message.id
    ? <form key={message.id} onSubmit={saveEdit} className="v11-ticket-opened" aria-label="Edit your message">
        <label htmlFor="edit-message" className="v11-eyebrow">Edit your message</label>
        <textarea id="edit-message" value={editText} onChange={(event) => setEditText(event.target.value)} style={{ display: "block", width: "100%", minHeight: 70, marginTop: 7, padding: 9, border: "1px solid hsl(var(--input))", borderRadius: 9, color: "hsl(var(--foreground))", background: "hsl(var(--card))", font: "inherit", fontSize: 11 }} />
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 7 }}>
          <button type="button" onClick={() => setEditingId(null)} style={{ minHeight: 36, padding: "0 11px", border: "1px solid hsl(var(--border))", borderRadius: 9, background: "transparent", fontSize: 10 }}>Cancel</button>
          <button type="submit" style={{ minHeight: 36, padding: "0 11px", border: 0, borderRadius: 9, color: "hsl(var(--primary-foreground))", background: "hsl(var(--primary))", fontSize: 10, fontWeight: 800 }}>Save edit</button>
        </div>
      </form>
    : <MessageItem key={message.id} message={message} onCopy={copyText} onReact={() => toast("Thanks added in this preview.")} onEdit={editMessage} onOpenAttachment={setViewer} />;

  return (
    <div className="v11-page" data-testid="ticket-detail-view" data-ticket-phone="true">
      <div className="v11-ticket-head">
        <a className="v11-back" href="/__mockup/preview/servicehub-v11/Dashboard" aria-label="Back to ServiceHub"><ArrowLeft size={17} /></a>
        <div className="v11-ticket-subject" data-testid="text-ticket-subject">Fire TV returns to home screen</div>
        <span className="v11-chip live">Open</span>
      </div>
      <div className="v11-ticket-info"><span className="v11-chip warn">Playback</span><span className="v11-subtle v11-mono" style={{ fontSize: 9 }}>T-2056</span><span style={{ marginLeft: "auto", color: "hsl(var(--muted-foreground))", fontSize: 9 }}><Clock3 size={11} style={{ verticalAlign: "middle" }} /> &nbsp;Updated 2:22 PM</span></div>
      <section className="v11-ticket-shell" aria-label="Ticket conversation">
        <div className="v11-history" ref={scrollRef} tabIndex={0} aria-label="Ticket messages">
          <details className="v11-disclosure" open>
            <summary>Original request <span>Opened Jun 18 <ChevronDown size={14} /></span></summary>
            <div className="v11-ticket-opened" data-testid="text-ticket-description">
              <p>The CowboyMedia app on my Fire TV keeps going back to the home screen when I choose a movie. Live TV still opens. I’ve restarted the app and the TV, but it’s still happening.</p>
              <time>JORDAN LEE · JUN 18, 2025 AT 1:52 PM</time>
            </div>
          </details>
          <div className="v11-disclosure">
            <button type="button" onClick={() => setEarlierOpen((value) => !value)} aria-expanded={earlierOpen} className="v11-link" style={{ display: "flex", minHeight: 44, alignItems: "center", justifyContent: "space-between", width: "100%", border: 0, background: "transparent", cursor: "pointer" }}>
              {earlierOpen ? "Hide earlier messages" : "Show earlier messages"} <span style={{ display: "flex", alignItems: "center", gap: 5, color: "hsl(var(--muted-foreground))", fontWeight: 500 }}>{Math.max(0, messages.length - 2)} earlier <ChevronDown size={14} /></span>
            </button>
            {earlierOpen && <p style={{ margin: "0 0 8px", color: "hsl(var(--muted-foreground))", fontSize: 9 }}>Messages are shown oldest to newest. You can edit only your own posts.</p>}
          </div>
          <div>
            {messages.map((message, index) => (earlierOpen || index >= messages.length - 2) && renderMessage(message))}
          </div>
        </div>
        {notice && <div className="v11-ticket-toast" role="status">{notice}</div>}
        <form className="v11-composer" onSubmit={sendMessage}>
          <textarea value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Write a reply to support…" aria-label="Write a reply" data-testid="input-message" />
          <div className="v11-composer-actions">
            <label htmlFor="ticket-file" aria-label="Attach a file" title="Add a file"><Plus size={17} /><input ref={fileRef} id="ticket-file" type="file" accept="image/*,video/*,.txt,.log,.pdf" onChange={addFile} style={{ position: "absolute", width: 1, height: 1, opacity: 0 }} /></label>
            {file && <span className="v11-draft-file"><Paperclip size={11} style={{ verticalAlign: "middle" }} /> {file.name}</span>}
            {!file && <span className="v11-draft-file">Demo preview · not sent to support</span>}
            <button className="v11-send" type="submit" disabled={!draft.trim() && !file} data-testid="button-send-message"><Send size={14} />Send</button>
          </div>
        </form>
      </section>

      {viewer && <div className="v11-viewer-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setViewer(null); }}>
        <section className="v11-viewer" role="dialog" aria-modal="true" aria-labelledby="viewer-title">
          <button type="button" className="v11-viewer-close" aria-label="Close attachment preview" onClick={() => setViewer(null)}><X size={17} /></button>
          <div className="v11-viewer-art">
            {viewer.kind === "image" ? <Image size={36} /> : viewer.kind === "video" ? <Video size={36} /> : <FileText size={36} />}
          </div>
          <h2 id="viewer-title">{viewer.name}</h2>
          <p>{viewer.kind === "video" ? "Video attachment preview · playback is not available in this local prototype." : viewer.kind === "image" ? "Image attachment preview · represented locally for this prototype." : "File attachment · downloads are not available in this local prototype."}</p>
        </section>
      </div>}
    </div>
  );
}

export function Ticket() {
  return <V11Chrome page="Ticket"><TicketContent /></V11Chrome>;
}
