import {
  GROQ_API_BASE,
  getAiConfig,
  getGroqTimeoutMs,
} from "./config.js";

/**
 * GroqCloud adapter using the official OpenAI-compatible Chat Completions
 * API. All requests are made server-side; the API key never reaches the
 * browser and is never included in an error message or log line.
 *
 * There is intentionally no model fallback: the configured `GROQ_MODEL` is
 * the only model ever called, so a 429 never silently moves traffic to a
 * different (possibly paid) model.
 */

/** A safe, mapped provider failure. Upstream bodies are never surfaced. */
export class AiProviderError extends Error {
  constructor(message, { status = 502, retryAfterMs = 0, code = "provider-error" } = {}) {
    super(message);
    this.name = "AiProviderError";
    this.status = status;
    this.retryAfterMs = retryAfterMs;
    this.code = code;
  }
}

let fetchOverride = null;

/** Test hook — routes Groq traffic through a mocked fetch. */
export const setGroqFetchForTests = (impl) => {
  fetchOverride = impl;
};

export const resetGroqFetch = () => {
  fetchOverride = null;
};

const doFetch = (...args) => (fetchOverride || globalThis.fetch)(...args);

const retryAfterMsFrom = (response) => {
  const header = response?.headers?.get?.("retry-after");
  if (!header) return 0;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(header);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : 0;
};

const assertConfigured = () => {
  const config = getAiConfig();
  if (!config.configured) {
    throw new AiProviderError("AI provider is not configured", {
      status: 503,
      code: "not-configured",
    });
  }
  return config;
};

const upstreamError = (response) =>
  new AiProviderError("Groq request failed", {
    status: response.status === 429 ? 429 : response.status,
    retryAfterMs: retryAfterMsFrom(response),
    code: response.status === 429 ? "rate_limited" : "upstream_error",
  });

/**
 * Performs an authenticated request with a timeout and caller cancellation.
 * Returns the response plus a cleanup function that must run after the body
 * has been consumed (streaming keeps the timeout alive while reading).
 */
const request = async (path, init, outerSignal) => {
  const config = assertConfigured();
  const controller = new AbortController();
  // Abort without a custom reason: the platform then rejects the request
  // with the standard `AbortError`, which both callers below recognise.
  // Passing an `Error` here would make the rejection look like a network
  // failure and a timeout would be reported as a 502 instead of a 504.
  const timeout = setTimeout(() => controller.abort(), getGroqTimeoutMs());

  const onAbort = () => controller.abort();
  if (outerSignal) {
    if (outerSignal.aborted) controller.abort();
    else outerSignal.addEventListener("abort", onAbort, { once: true });
  }

  const cleanup = () => {
    clearTimeout(timeout);
    outerSignal?.removeEventListener?.("abort", onAbort);
  };

  try {
    const response = await doFetch(`${GROQ_API_BASE}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${config.key}`,
        "Content-Type": "application/json",
        ...init?.headers,
      },
      signal: controller.signal,
    });
    return { response, cleanup };
  } catch (error) {
    cleanup();
    if (error?.name === "AbortError") {
      throw new AiProviderError("AI request timed out", {
        status: 504,
        code: "timeout",
      });
    }
    throw new AiProviderError("Could not reach the AI provider", {
      status: 502,
      code: "network-error",
    });
  }
};

const readCompletion = async (response) => {
  let data;
  try {
    data = await response.json();
  } catch {
    throw new AiProviderError("Invalid AI provider response", {
      status: 502,
      code: "invalid-response",
    });
  }
  const text = data?.choices?.[0]?.message?.content;
  if (typeof text !== "string" || !text.trim()) {
    throw new AiProviderError("Empty AI provider response", {
      status: 502,
      code: "empty-response",
    });
  }
  return text.trim();
};

/** Non-streaming completion. */
export const generateGroq = async ({
  messages,
  temperature = 0.2,
  maxTokens = 600,
  signal,
}) => {
  const config = assertConfigured();
  const { response, cleanup } = await request(
    "/chat/completions",
    {
      method: "POST",
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature,
        max_tokens: maxTokens,
        stream: false,
      }),
    },
    signal,
  );

  try {
    if (!response.ok) throw upstreamError(response);
    return await readCompletion(response);
  } finally {
    cleanup();
  }
};

const emitSseData = (line, state) => {
  const trimmed = line.trim();
  if (!trimmed.startsWith("data:")) return false;
  const payload = trimmed.slice(5).trim();
  if (!payload) return false;
  if (payload === "[DONE]") return true;

  let parsed;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return false;
  }

  const token = parsed?.choices?.[0]?.delta?.content;
  if (typeof token === "string" && token) {
    state.full += token;
    state.onToken?.(token);
  }
  return false;
};

/**
 * Streaming completion. Accepts OpenAI-style SSE chunks and calls `onToken`
 * for every delta. Returns the full answer so citations/fallbacks behave the
 * same as the non-streaming path.
 */
export const generateGroqStream = async ({
  messages,
  temperature = 0.2,
  maxTokens = 600,
  onToken,
  signal,
}) => {
  const config = assertConfigured();
  const { response, cleanup } = await request(
    "/chat/completions",
    {
      method: "POST",
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature,
        max_tokens: maxTokens,
        stream: true,
      }),
    },
    signal,
  );

  try {
    if (!response.ok) throw upstreamError(response);
    if (!response.body) {
      throw new AiProviderError("AI provider returned no stream", {
        status: 502,
        code: "empty-stream",
      });
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    const state = { full: "", onToken };
    let buffer = "";
    let finished = false;

    while (!finished) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let newline;
      while (!finished && (newline = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, newline).replace(/\r$/, "");
        buffer = buffer.slice(newline + 1);
        finished = emitSseData(line, state);
      }
    }

    if (!finished && buffer.trim()) emitSseData(buffer, state);

    if (!state.full.trim()) {
      throw new AiProviderError("Empty AI provider response", {
        status: 502,
        code: "empty-response",
      });
    }
    return state.full.trim();
  } catch (error) {
    if (error instanceof AiProviderError) throw error;
    if (error?.name === "AbortError") {
      throw new AiProviderError("AI request timed out", {
        status: 504,
        code: "timeout",
      });
    }
    throw new AiProviderError("Could not read the AI response", {
      status: 502,
      code: "stream-error",
    });
  } finally {
    cleanup();
  }
};

/** Provider health, including whether the configured model is available. */
export const checkGroqHealth = async () => {
  const config = getAiConfig();
  if (!config.configured) {
    return { configured: false, status: "not_configured" };
  }

  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    Math.min(getGroqTimeoutMs(), 8_000),
  );

  let result;
  try {
    const response = await doFetch(`${GROQ_API_BASE}/models`, {
      headers: { Authorization: `Bearer ${config.key}` },
      signal: controller.signal,
    });

    if (response.status === 401 || response.status === 403) {
      result = { configured: true, status: "unauthorized" };
    } else if (response.status === 429) {
      result = { configured: true, status: "rate_limited" };
    } else if (!response.ok) {
      result = { configured: true, status: "unavailable" };
    } else {
      let modelAvailable = true;
      try {
        const data = await response.json();
        if (Array.isArray(data?.data)) {
          modelAvailable = data.data.some((entry) => entry?.id === config.model);
        }
      } catch {
        // A reachable endpoint with an unreadable body is still usable.
      }
      result = {
        configured: true,
        status: modelAvailable ? "ok" : "model_unavailable",
      };
    }
  } catch {
    result = { configured: true, status: "unreachable" };
  } finally {
    clearTimeout(timer);
  }

  return result;
};

/** Builds the injectable provider used by the RAG service. */
export const createGroqProvider = () => ({
  generate: generateGroq,
  generateStream: generateGroqStream,
});
