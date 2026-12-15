import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Bot, Loader2, MessageSquare, RotateCcw, Send, X } from "lucide-react";
import { aiChatApi, type AiChatMessageDto } from "@/services/api/aiChatApi";
import { extractApiErrorMessage } from "@/services/api/axiosClient";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface ChatEntry extends AiChatMessageDto {
  id: string;
  isError?: boolean;
}

const GENERAL_STARTER_PROMPTS = [
  "Susunkan struktur divisi RAB renovasi ruangan kantor",
  "Hitung kebutuhan vinyl 30×30 cm untuk luas 100 m²",
  "Jelaskan beda input Upah OH dengan Jasa Borongan di RAB",
];

const PROJECT_STARTER_PROMPTS = [
  "Periksa apakah RAB proyek ini ada item kurang atau terhitung ganda",
  "Ringkaskan komposisi biaya tiap divisi pada RAB ini",
  "Bantu hitung kebutuhan cat tembok untuk luas 600 m²",
];

export function RabAiChatbot() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [modelName, setModelName] = useState("gpt-4o-mini");
  const [messages, setMessages] = useState<ChatEntry[]>([]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const activeProjectId = useMemo(() => {
    const match = pathname.match(/^\/projects\/([^/]+)/);
    return match?.[1];
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [open, messages, sending]);

  useEffect(() => {
    if (open) {
      textareaRef.current?.focus();
    }
  }, [open]);

  const sendPrompt = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || sending) return;

    const userEntry: ChatEntry = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text,
    };
    const nextMessages = [...messages, userEntry];
    setMessages(nextMessages);
    setInput("");
    setSending(true);

    try {
      const payloadMessages: AiChatMessageDto[] = nextMessages
        .filter((m) => !m.isError)
        .slice(-14)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await aiChatApi.sendMessage({
        messages: payloadMessages,
        projectId: activeProjectId,
      });

      setModelName(res.model);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: res.reply,
        },
      ]);
    } catch (err) {
      const msg = extractApiErrorMessage(err, "Gagal mendapatkan jawaban dari Asisten AI.");
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          content: msg,
          isError: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendPrompt(input);
    }
  };

  const starterPrompts = activeProjectId ? PROJECT_STARTER_PROMPTS : GENERAL_STARTER_PROMPTS;

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-3">
      {open && (
        <section
          role="dialog"
          aria-label="Asisten AI RAB"
          className="flex h-[520px] max-h-[calc(100dvh-6rem)] w-[calc(100vw-2rem)] sm:w-[400px] flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-border bg-white dark:bg-card shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2 bg-[#0f2b5c] px-4 py-3 text-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 border border-white/15 text-amber-400">
                <Bot className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0 leading-tight">
                <p className="text-sm font-semibold truncate">Asisten AI RAB</p>
                <p className="text-[11px] text-blue-100/85 truncate">
                  OpenAI ({modelName}){activeProjectId ? " • Konteks RAB Aktif" : ""}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Bersihkan riwayat percakapan"
                  title="Mulai percakapan baru"
                  className="h-8 w-8 text-blue-100 hover:bg-white/10 hover:text-white"
                  onClick={() => setMessages([])}
                  disabled={sending}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
              )}
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Tutup Asisten AI RAB"
                className="h-8 w-8 text-blue-100 hover:bg-white/10 hover:text-white"
                onClick={() => setOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto bg-[#F8FAFC] dark:bg-slate-950/60 p-4 space-y-3"
          >
            {messages.length === 0 ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200/90 dark:border-border bg-white dark:bg-card p-3.5 text-xs text-muted-foreground leading-relaxed">
                  <p className="font-semibold text-foreground mb-1">
                    Siap membantu perhitungan &amp; pengecekan RAB
                  </p>
                  <p>
                    Tanyakan konversi satuan, pembagian divisi pekerjaan, perhitungan upah{" "}
                    <span className="font-mono text-foreground">OH</span>, atau minta review atas RAB
                    yang sedang Anda buka.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground px-0.5">
                    Contoh Pertanyaan Cepat
                  </p>
                  <div className="space-y-1.5">
                    {starterPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendPrompt(prompt)}
                        className="w-full text-left rounded-lg border border-slate-200/90 dark:border-border bg-white dark:bg-card px-3 py-2 text-xs text-foreground hover:border-primary/50 hover:bg-blue-50/50 dark:hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    "flex",
                    msg.role === "user" ? "justify-end" : "justify-start",
                  )}
                >
                  <div
                    className={cn(
                      "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap break-words",
                      msg.role === "user"
                        ? "bg-primary text-primary-foreground rounded-br-sm"
                        : msg.isError
                          ? "bg-destructive/10 text-destructive border border-destructive/25 rounded-bl-sm"
                          : "bg-white dark:bg-card text-foreground border border-slate-200/90 dark:border-border rounded-bl-sm shadow-[0_1px_2px_rgba(15,23,42,0.04)]",
                    )}
                  >
                    {msg.content}
                  </div>
                </div>
              ))
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-slate-200/90 dark:border-border bg-white dark:bg-card px-3.5 py-2.5 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                  <span>Menyusun jawaban...</span>
                </div>
              </div>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="border-t border-slate-200/80 dark:border-border bg-white dark:bg-card p-3"
          >
            <div className="flex items-end gap-2">
              <textarea
                ref={textareaRef}
                rows={1}
                aria-label="Tulis pertanyaan untuk Asisten AI RAB"
                placeholder="Tanya perhitungan, konversi satuan, atau cek RAB..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={sending}
                className="flex-1 resize-none rounded-xl border border-input bg-background px-3 py-2 text-xs leading-relaxed placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-h-24"
              />
              <Button
                type="submit"
                size="icon"
                aria-label="Kirim pesan"
                disabled={sending || !input.trim()}
                className="h-9 w-9 shrink-0 rounded-xl"
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </form>
        </section>
      )}

      <Button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? "Tutup Asisten AI RAB" : "Buka Asisten AI RAB"}
        className="h-12 rounded-full bg-[#0f2b5c] hover:bg-[#173a7a] text-white shadow-lg px-4 gap-2 border border-white/10"
      >
        {open ? (
          <X className="h-5 w-5" />
        ) : (
          <>
            <MessageSquare className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <span className="text-xs font-semibold">Asisten AI</span>
          </>
        )}
      </Button>
    </div>
  );
}
