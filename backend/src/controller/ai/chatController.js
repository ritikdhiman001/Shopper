import { getAiConfig } from "../../lib/ai/config.js";
import { AiProviderError } from "../../lib/ai/groq.js";
import {
  createChatService,
  getAiHealth,
} from "../../lib/ai/service.js";
import { MISSING_ANSWER } from "../../knowledge/rag.js";

/**
 * Customer-facing chat endpoints.
 *
 * Guests and signed-in shoppers can both ask questions. Requests are rate
 * limited per IP, answers are grounded in the knowledge base, and provider
 * errors are mapped to safe messages. Questions, prompts and API keys are
 * never logged.
 */

const MAX_MESSAGE = 500;
const MAX_HISTORY = 8;
const MAX_HISTORY_CHARS = 800;

const UNAVAILABLE = "The shopping assistant is not available right now.";

const cleanText = (value) =>
  typeof value === "string"
    ? value
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
        .trim()
    : "";

/**
 * Validates and normalises the chat body. History is untrusted client input,
 * so roles are restricted and every turn is length-capped.
 *
 * @returns {{ error: string } | { message: string, history: Array<{ role: string, content: string }> }}
 */
export const parseChatRequest = (body = {}) => {
  const message = cleanText(body?.message);
  if (!message) return { error: "Message is required" };
  if (message.length > MAX_MESSAGE) {
    return { error: `Message must be at most ${MAX_MESSAGE} characters` };
  }

  const history = [];
  if (body?.history !== undefined) {
    if (!Array.isArray(body.history)) {
      return { error: "History must be an array" };
    }
    if (body.history.length > MAX_HISTORY) {
      return { error: `History must contain at most ${MAX_HISTORY} messages` };
    }
    for (const entry of body.history) {
      if (!entry || (entry.role !== "user" && entry.role !== "assistant")) {
        return { error: "History entries must be user or assistant messages" };
      }
      if (typeof entry.content !== "string") {
        return { error: "History content must be text" };
      }
      const content = cleanText(entry.content);
      if (!content) continue;
      if (content.length > MAX_HISTORY_CHARS) {
        return {
          error: `History messages must be at most ${MAX_HISTORY_CHARS} characters`,
        };
      }
      history.push({ role: entry.role, content });
    }
  }

  return { message, history };
};

/** Maps provider failures to a client-safe response. Never leaks upstream text. */
const mapProviderError = (error) => {
  if (error instanceof AiProviderError) {
    if (error.status === 429) {
      const retryAfter = Math.max(
        1,
        Math.ceil((error.retryAfterMs || 30_000) / 1000),
      );
      return {
        status: 429,
        retryAfter,
        message:
          "The assistant is busy right now. Please try again in a moment.",
      };
    }
    if (error.status === 401 || error.status === 403) {
      return { status: 503, message: UNAVAILABLE };
    }
    if (error.status === 504) {
      return {
        status: 504,
        message: "The assistant took too long to respond. Please try again.",
      };
    }
    if (error.status === 503) {
      return { status: 503, message: UNAVAILABLE };
    }
  }
  return {
    status: 502,
    message: "The assistant could not answer right now. Please try again.",
  };
};

const respondWithError = (res, error) => {
  // Log the mapped code only — never the prompt, question or API key.
  console.error(
    `[ai] chat failed: ${error?.code || error?.name || "provider-error"}`,
  );
  const mapped = mapProviderError(error);
  if (mapped.retryAfter) {
    res.setHeader("Retry-After", String(mapped.retryAfter));
  }
  return res.status(mapped.status).json({
    success: false,
    message: mapped.message,
  });
};

/** POST /api/chat — single JSON answer with sources. */
export const chat = async (req, res) => {
  const parsed = parseChatRequest(req.body);
  if (parsed.error) {
    return res.status(400).json({ success: false, message: parsed.error });
  }

  if (!getAiConfig().configured) {
    return res.status(503).json({ success: false, message: UNAVAILABLE });
  }

  try {
    const result = await createChatService().answer(parsed.message, {
      history: parsed.history,
      user: req.user || null,
      throwOnProviderError: true,
    });

    return res.status(200).json({
      success: true,
      data: {
        answered: result.answered,
        answer: result.answer ?? MISSING_ANSWER,
        reason: result.reason,
        sources: result.sources,
        live: result.live || null,
      },
    });
  } catch (error) {
    return respondWithError(res, error);
  }
};

/**
 * POST /api/chat/stream — Server-Sent Events.
 *
 * Events: `sources` (before tokens), `token` (repeated), `done`, `error`.
 */
export const chatStream = async (req, res) => {
  const parsed = parseChatRequest(req.body);
  if (parsed.error) {
    return res.status(400).json({ success: false, message: parsed.error });
  }

  if (!getAiConfig().configured) {
    return res.status(503).json({ success: false, message: UNAVAILABLE });
  }

  res.status(200);
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  const send = (event, data) => {
    if (res.writableEnded || res.destroyed) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const abort = new AbortController();
  // `req` can emit "close" once the body has been read; `res` only closes
  // when the client actually disconnects or the response finishes.
  res.on("close", () => {
    if (!res.writableEnded) abort.abort();
  });

  try {
    const result = await createChatService().answerStream(parsed.message, {
      history: parsed.history,
      user: req.user || null,
      signal: abort.signal,
      throwOnProviderError: true,
      onSources: (sources) => send("sources", { sources }),
      onToken: (token) => send("token", { token }),
    });

    if (!result.answered) {
      if (result.reason === "provider-not-configured") {
        send("error", { message: UNAVAILABLE });
      } else {
        send("token", { token: result.answer || MISSING_ANSWER });
        send("done", {
          answered: false,
          reason: result.reason,
          answer: result.answer || MISSING_ANSWER,
        });
      }
    } else {
      send("done", {
        answered: true,
        reason: null,
        answer: result.answer,
        sources: result.sources,
        live: result.live || null,
      });
    }
  } catch (error) {
    if (!abort.signal.aborted) {
      console.error(
        `[ai] stream failed: ${error?.code || error?.name || "provider-error"}`,
      );
      const mapped = mapProviderError(error);
      send("error", {
        message: mapped.message,
        ...(mapped.retryAfter ? { retryAfter: mapped.retryAfter } : {}),
      });
    }
  } finally {
    if (!res.writableEnded) res.end();
  }
};

/** GET /api/chat/health — safe provider status (no model, key or prompts). */
export const chatHealth = async (req, res) => {
  const health = await getAiHealth();
  return res.status(200).json({
    success: true,
    data: {
      provider: "groq",
      configured: Boolean(health.configured),
      status: health.status,
    },
  });
};
