import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  BookOpen,
  MessageCircle,
  Minus,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { useShop } from "../../Context/ShopState";
import { getChatHealth, sendChat, streamChat } from "../../lib/chat";

const STORAGE_KEY = "shopper-chat-history";
const MAX_STORED = 30;
const MAX_MESSAGE = 500;
const MAX_HISTORY = 8;

const SUGGESTIONS = [
  "What is your return policy?",
  "How long does shipping take?",
  "Do you have any discount coupons?",
  "How can I contact support?",
];

const uid = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const buildHistory = (list) =>
  list
    .filter(
      (m) =>
        (m.role === "user" || m.role === "assistant") &&
        m.status === "done" &&
        typeof m.content === "string" &&
        m.content.trim(),
    )
    .slice(-MAX_HISTORY)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 800) }));

const loadMessages = () => {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m) =>
          m &&
          (m.role === "user" || m.role === "assistant") &&
          typeof m.content === "string" &&
          (m.content.trim() || m.status === "error"),
      )
      .map((m) => ({
        id: typeof m.id === "string" ? m.id : uid(),
        role: m.role,
        content: m.content,
        sources: Array.isArray(m.sources) ? m.sources : [],
        status: m.status === "streaming" ? "done" : m.status || "done",
        error: m.error || "",
      }))
      .slice(-MAX_STORED);
  } catch {
    return [];
  }
};

const errorMessage = (error) => {
  if (error && typeof error.message === "string" && error.message.trim()) {
    return error.message;
  }
  return "Something went wrong. Please try again.";
};

const healthCopy = (health) => {
  if (!health) return { label: "Connecting…", online: false };
  if (health.configured && health.status === "ok") {
    return { label: "Online · replies instantly", online: true };
  }
  if (health.status === "model_unavailable" || health.status === "rate_limited") {
    return { label: "Temporarily busy", online: false };
  }
  return { label: "Assistant unavailable", online: false };
};

const TypingDots = () => (
  <span className="flex items-center gap-1 py-1" aria-hidden="true">
    {[0, 1, 2].map((i) => (
      <span
        key={i}
        className="h-1.5 w-1.5 animate-bounce rounded-full bg-faint"
        style={{ animationDelay: `${i * 120}ms`, animationDuration: "1s" }}
      />
    ))}
  </span>
);

const SourceChips = ({ sources }) => {
  if (!Array.isArray(sources) || !sources.length) return null;
  const seen = new Set();
  const items = sources.filter((s) => {
    const key = `${s.docId || s.title}-${s.section}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {items.map((source, i) => (
        <span
          key={`${source.docId || source.title || i}-${source.section || i}`}
          title={source.section ? `${source.title} — ${source.section}` : source.title}
          className="inline-flex max-w-full items-center gap-1 rounded-full border border-line bg-surface px-2 py-1 text-[10px] font-medium text-muted"
        >
          <BookOpen size={11} className="shrink-0 text-brand-text" />
          <span className="truncate">{source.title || source.section || "Store info"}</span>
        </span>
      ))}
    </div>
  );
};

const MessageBubble = ({ message, onRetry }) => {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-sm text-on-ink">
          {message.content}
        </div>
      </div>
    );
  }

  if (message.status === "error") {
    return (
      <div className="flex flex-col items-start">
        <div className="max-w-[92%] rounded-2xl rounded-bl-md bg-red-500/10 px-4 py-2.5 text-sm text-red-600 dark:text-red-400">
          {message.error || "I couldn't answer that. Please try again."}
        </div>
        <button
          type="button"
          onClick={() => onRetry(message.id)}
          className="mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-semibold text-brand-text transition-colors hover:bg-mist"
        >
          <RotateCcw size={12} /> Try again
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start">
      <div className="max-w-[92%] whitespace-pre-wrap break-words rounded-2xl rounded-bl-md bg-mist px-4 py-2.5 text-sm text-ink">
        {message.content ? (
          <>
            {message.content}
            {message.status === "streaming" ? (
              <span className="ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-brand align-text-bottom" />
            ) : null}
          </>
        ) : (
          <TypingDots />
        )}
      </div>
      {message.status !== "streaming" ? (
        <SourceChips sources={message.sources} />
      ) : null}
    </div>
  );
};

const ChatWidget = () => {
  const { compare } = useShop();
  const { pathname } = useLocation();

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState(loadMessages);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [health, setHealth] = useState(null);

  const messagesRef = useRef(messages);
  const busyRef = useRef(false);
  const abortRef = useRef(null);
  const inputRef = useRef(null);
  const scrollRef = useRef(null);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  const compareActive = compare.length > 0 && pathname !== "/compare";

  const scrollToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, open, scrollToBottom]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 80);
    return () => {
      window.removeEventListener("keydown", onKey);
      clearTimeout(focusTimer);
    };
  }, [open]);

  useEffect(() => {
    let active = true;
    getChatHealth().then((result) => {
      if (active) setHealth(result);
    });
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    if (busy) return;
    try {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(messages.slice(-MAX_STORED)),
      );
    } catch {
      // Storage may be unavailable (private mode) — history stays in memory.
    }
  }, [messages, busy]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  const patchMessage = useCallback((id, patch) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    );
  }, []);

  const ask = useCallback(
    async (rawText, options = {}) => {
      const text = String(rawText ?? "").trim().slice(0, MAX_MESSAGE);
      if (!text || busyRef.current) return;

      const history =
        options.history ?? buildHistory(messagesRef.current);
      const userId = uid();
      const assistantId = uid();

      setMessages((prev) => [
        ...prev,
        { id: userId, role: "user", content: text, sources: [], status: "done" },
        {
          id: assistantId,
          role: "assistant",
          content: "",
          sources: [],
          status: "streaming",
        },
      ]);
      setInput("");
      busyRef.current = true;
      setBusy(true);

      const controller = new AbortController();
      abortRef.current = controller;
      const patch = (update) => patchMessage(assistantId, update);

      let received = "";
      let streamedSources = [];

      try {
        try {
          await streamChat({
            message: text,
            history,
            signal: controller.signal,
            onEvent: (event, data) => {
              if (event === "sources") {
                streamedSources = Array.isArray(data?.sources) ? data.sources : [];
                patch({ sources: streamedSources });
              } else if (event === "token") {
                received += typeof data?.token === "string" ? data.token : "";
                patch({ content: received });
              } else if (event === "done" && data) {
                const doneSources =
                  Array.isArray(data.sources) && data.sources.length
                    ? data.sources
                    : streamedSources;
                patch({
                  content: received || data.answer || "",
                  sources: doneSources,
                  status: "done",
                });
              }
            },
          });
          patch({
            content: received,
            sources: streamedSources,
            status: "done",
          });
        } catch (error) {
          if (controller.signal.aborted) {
            patch({ content: received, status: received ? "done" : "error" });
            return;
          }
          if (received) {
            patch({ content: received, status: "error", error: errorMessage(error) });
            return;
          }
          // Only the stream failed — retry once over plain JSON.
          try {
            const data = await sendChat(text, history, controller.signal);
            patch({
              content: data?.answer ?? "",
              sources: Array.isArray(data?.sources) ? data.sources : [],
              status: "done",
            });
          } catch (fallbackError) {
            patch({
              content: "",
              status: "error",
              error: errorMessage(fallbackError),
            });
          }
        }
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        busyRef.current = false;
        setBusy(false);
      }
    },
    [patchMessage],
  );

  const stop = () => {
    abortRef.current?.abort();
  };

  const retryTurn = (assistantId) => {
    if (busyRef.current) return;
    const index = messages.findIndex((m) => m.id === assistantId);
    if (index < 0) return;
    let userIndex = index - 1;
    while (userIndex >= 0 && messages[userIndex].role !== "user") userIndex -= 1;
    if (userIndex < 0) return;
    const text = messages[userIndex].content;
    const history = buildHistory(messages.slice(0, userIndex));
    setMessages(messages.slice(0, userIndex));
    ask(text, { history });
  };

  const submit = (event) => {
    event?.preventDefault();
    if (busy) return;
    ask(input);
  };

  const onKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!busy) ask(input);
    }
  };

  const status = healthCopy(health);

  return (
    <>
      {!open ? (
        <button
          type="button"
          aria-label="Open shopping assistant"
          aria-expanded={false}
          onClick={() => setOpen(true)}
          className={`fixed right-4 z-[45] grid h-14 w-14 place-items-center rounded-full bg-brand-solid text-white shadow-[0_18px_36px_-14px_rgba(204,58,8,0.65)] transition-all duration-200 hover:bg-brand-deep hover:shadow-[0_22px_44px_-14px_rgba(204,58,8,0.7)] active:scale-95 sm:bottom-6 sm:right-6 ${
            compareActive
              ? "bottom-[calc(8.5rem+env(safe-area-inset-bottom))] sm:bottom-28"
              : "bottom-[calc(5rem+env(safe-area-inset-bottom))] sm:bottom-6"
          }`}
        >
          <MessageCircle size={24} />
          <span className="absolute -right-0.5 -top-0.5 grid h-4 w-4 place-items-center rounded-full border-2 border-surface bg-emerald-500" />
        </button>
      ) : (
        <section
          role="dialog"
          aria-modal="false"
          aria-label="Shopping assistant"
          className="fixed inset-x-0 bottom-0 z-[75] flex h-[82dvh] max-h-[calc(100dvh-1rem)] animate-rise flex-col overflow-hidden rounded-t-3xl border border-line bg-surface shadow-2xl sm:inset-x-auto sm:bottom-6 sm:right-6 sm:h-[min(620px,calc(100dvh-3rem))] sm:w-[400px] sm:max-w-[calc(100vw-3rem)] sm:rounded-3xl"
        >
          <header className="flex items-center gap-3 border-b border-line bg-surface px-4 py-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-solid text-white">
              <Sparkles size={17} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-sm font-semibold text-ink">
                Shopper Assistant
              </p>
              <p className="flex items-center gap-1.5 truncate text-[11px] text-muted">
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    status.online ? "bg-emerald-500" : "bg-faint"
                  }`}
                />
                {status.label}
              </p>
            </div>
            <button
              type="button"
              aria-label="Minimize assistant"
              onClick={() => setOpen(false)}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-mist hover:text-ink"
            >
              <Minus size={17} />
            </button>
            <button
              type="button"
              aria-label="Close assistant"
              onClick={() => setOpen(false)}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-mist hover:text-ink"
            >
              <X size={17} />
            </button>
          </header>

          <div
            ref={scrollRef}
            aria-live="polite"
            className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
          >
            {messages.length === 0 ? (
              <div className="flex h-full flex-col justify-center gap-5 py-4">
                <div className="text-center">
                  <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-mist text-brand-text">
                    <Sparkles size={22} />
                  </span>
                  <p className="font-display text-base font-semibold text-ink">
                    Hi, I&apos;m your shopping assistant
                  </p>
                  <p className="mx-auto mt-1 max-w-[17rem] text-sm text-muted">
                    Ask me about shipping, returns, payments, coupons or finding
                    the right fit.
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  {SUGGESTIONS.map((question) => (
                    <button
                      key={question}
                      type="button"
                      onClick={() => ask(question)}
                      className="w-full rounded-2xl border border-line bg-surface px-3.5 py-2.5 text-left text-sm font-medium text-ink transition-colors hover:border-ink hover:bg-mist"
                    >
                      {question}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message) => (
                <MessageBubble
                  key={message.id}
                  message={message}
                  onRetry={retryTurn}
                />
              ))
            )}
          </div>

          <form
            onSubmit={submit}
            className="border-t border-line bg-surface px-3 pb-3 pt-2.5"
          >
            <div className="flex items-end gap-2 rounded-2xl border border-line bg-surface px-3 py-1.5 transition-shadow duration-200 ease-out focus-within:ring-2 focus-within:ring-brand/60 motion-reduce:transition-none">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={onKeyDown}
                rows={1}
                maxLength={MAX_MESSAGE}
                placeholder="Ask about products, orders, returns…"
                aria-label="Message the shopping assistant"
                className="max-h-24 min-h-9 flex-1 resize-none bg-transparent py-1.5 text-sm text-ink outline-none placeholder:text-faint"
              />
              {busy ? (
                <button
                  type="button"
                  onClick={stop}
                  aria-label="Stop response"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-on-ink transition-transform active:scale-95"
                >
                  <Square size={13} />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  aria-label="Send message"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-solid text-white transition-transform hover:bg-brand-deep active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Send size={16} />
                </button>
              )}
            </div>
            <p className="mt-1.5 px-1 text-center text-[10px] text-faint">
              Answers come from our store information. Double-check important
              details.
            </p>
          </form>
        </section>
      )}
    </>
  );
};

export default ChatWidget;
