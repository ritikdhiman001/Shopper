import { API_BASE, authHeader } from "./api";

/**
 * Chat API client for the Shopper shopping assistant.
 *
 * The browser only ever talks to Shopper's backend. Provider credentials stay
 * on the server, and streaming is read with the Fetch API — no EventSource
 * (which cannot POST) and no extra dependency.
 */

export class ChatError extends Error {
  constructor(message, { status = 0, retryAfter = 0 } = {}) {
    super(message);
    this.name = "ChatError";
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

const friendlyFor = (status) => {
  if (status === 429) {
    return "I'm getting a lot of questions right now. Please try again in a moment.";
  }
  if (status === 503) {
    return "The assistant is taking a short break. Please try again soon.";
  }
  if (status === 504) {
    return "That took a little too long. Please try again.";
  }
  if (!status) {
    return "I couldn't reach the assistant. Check your connection and try again.";
  }
  return "Something went wrong on our side. Please try again.";
};

const errorFromResponse = async (response) => {
  let message = friendlyFor(response.status);
  try {
    const payload = await response.json();
    if (typeof payload?.message === "string" && payload.message.trim()) {
      message = payload.message;
    }
  } catch {
    // Non-JSON error body — keep the friendly default.
  }
  const retryAfter = Number(response.headers.get("retry-after")) || 0;
  return new ChatError(message, { status: response.status, retryAfter });
};

/** Provider health used to show an honest online/offline state. */
export const getChatHealth = async () => {
  try {
    const res = await fetch(`${API_BASE}/chat/health`, {
      headers: { ...authHeader() },
    });
    if (!res.ok) return { configured: false, status: "unavailable" };
    const payload = await res.json();
    return payload?.data || { configured: false, status: "unavailable" };
  } catch {
    return { configured: false, status: "unreachable" };
  }
};

const postChat = async (path, body, signal, timeoutMs) => {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", onAbort, { once: true });
  }

  // Kept until the caller has consumed the body — streaming responses can
  // take longer than the header round-trip.
  const cleanup = () => {
    clearTimeout(timer);
    signal?.removeEventListener?.("abort", onAbort);
  };

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    return { res, cleanup, timedOut: () => timedOut };
  } catch (error) {
    cleanup();
    if (error?.name === "AbortError") {
      if (timedOut) {
        throw new ChatError(friendlyFor(504), { status: 504 });
      }
      throw new ChatError("The request was cancelled.", { status: 0 });
    }
    throw new ChatError(friendlyFor(0), { status: 0 });
  }
};

/** Non-streaming answer. Used as the retry path when streaming fails. */
export const sendChat = async (message, history = [], signal) => {
  const { res, cleanup } = await postChat(
    "/chat",
    { message, history },
    signal,
    40_000,
  );
  try {
    if (!res.ok) throw await errorFromResponse(res);

    let payload;
    try {
      payload = await res.json();
    } catch {
      throw new ChatError(friendlyFor(502), { status: 502 });
    }
    if (!payload?.data) {
      throw new ChatError(friendlyFor(502), { status: 502 });
    }
    return payload.data;
  } finally {
    cleanup();
  }
};

const parseBlock = (block) => {
  let event = "message";
  const data = [];

  for (const line of block.split(/\r?\n/)) {
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) data.push(line.slice(5).trim());
  }

  if (!data.length) return null;
  try {
    return { event, data: JSON.parse(data.join("\n")) };
  } catch {
    return null;
  }
};

/**
 * Streams an answer via Server-Sent Events.
 *
 * Calls `onEvent(event, data)` for `sources`, `token` and `done`. Throws a
 * ChatError on an `error` event or a non-2xx response.
 */
export const streamChat = async (
  { message, history = [], signal, onEvent } = {},
) => {
  const { res, cleanup, timedOut } = await postChat(
    "/chat/stream",
    { message, history },
    signal,
    60_000,
  );
  if (!res.ok) {
    const error = await errorFromResponse(res);
    cleanup();
    throw error;
  }
  if (!res.body) {
    cleanup();
    throw new ChatError("The assistant returned an empty stream.", {
      status: 502,
    });
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const separator = /\r?\n\r?\n/;
  let buffer = "";

  const handleBlock = (block) => {
    const parsed = parseBlock(block);
    if (!parsed) return;
    if (parsed.event === "error") {
      throw new ChatError(
        parsed.data?.message || friendlyFor(502),
        { status: 502, retryAfter: parsed.data?.retryAfter || 0 },
      );
    }
    onEvent?.(parsed.event, parsed.data);
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let match;
      while ((match = separator.exec(buffer))) {
        const block = buffer.slice(0, match.index);
        buffer = buffer.slice(match.index + match[0].length);
        handleBlock(block);
      }
    }
    if (buffer.trim()) handleBlock(buffer);
  } catch (error) {
    if (error instanceof ChatError) throw error;
    if (error?.name === "AbortError") {
      if (timedOut()) {
        throw new ChatError(friendlyFor(504), { status: 504 });
      }
      throw new ChatError("The request was cancelled.", { status: 0 });
    }
    throw new ChatError(friendlyFor(0), { status: 0 });
  } finally {
    cleanup();
    try {
      await reader.cancel();
    } catch {
      // The stream is already closed.
    }
  }
};
