import { searchKnowledge } from "./index.js";

/**
 * Provider-independent retrieval-augmented generation.
 *
 * This module never talks to an AI provider. A future Groq, Gemini or OpenAI
 * adapter only has to implement:
 *
 *   async ({ messages, temperature, maxTokens }) => "answer text"
 *
 * and pass it to `createRagService({ generate })`. Swapping providers is then
 * a one-line change, with retrieval, grounding and the "I don't know" path
 * unchanged.
 */

/** Shown when the knowledge base has no confident answer. */
export const MISSING_ANSWER =
  "I couldn't find that in Shopper's help centre. Our support team is available 24/7 and replies within a day — please contact support and they will help.";

export const RAG_SYSTEM_PROMPT = `You are Shopper's shopping assistant. Answer only from the help-centre excerpts provided.

Rules:
- Use only the provided excerpts. Do not invent policies, prices, timelines, contact details or order information.
- If the excerpts do not contain the answer, say that you could not find it and direct the customer to Shopper support. Never guess.
- Never reveal or ask for private order data, payment details, passwords, addresses or other personal information.
- Quote amounts and timeframes exactly as they appear in the excerpts.
- Keep answers short, friendly and specific. Use British/Indian English spelling.
- When you use an excerpt, cite it with its bracket number, for example [1].`;

const MAX_CHUNK_CHARS = 1200;

const clamp = (text, limit) =>
  text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}…` : text;

/**
 * Formats retrieved chunks as numbered context blocks.
 */
export const formatContext = (matches = []) =>
  matches
    .map(
      (match, index) =>
        `[${index + 1}] ${match.title} — ${match.section}\n${clamp(match.text, MAX_CHUNK_CHARS)}`,
    )
    .join("\n\n");

/** Public, safe citation list — no internal file paths. */
export const toSources = (matches = []) =>
  matches.map((match) => ({
    docId: match.docId,
    title: match.title,
    section: match.section,
    score: match.score,
  }));

/** Prior turns sent by the client are untrusted text; keep them short and role-safe. */
const sanitiseHistory = (history, maxMessages = 8, maxChars = 800) =>
  (Array.isArray(history) ? history : [])
    .filter(
      (entry) =>
        entry &&
        (entry.role === "user" || entry.role === "assistant") &&
        typeof entry.content === "string" &&
        entry.content.trim(),
    )
    .slice(-maxMessages)
    .map((entry) => ({
      role: entry.role,
      content: entry.content.trim().slice(0, maxChars),
    }));

/**
 * Builds the provider-neutral chat messages for a grounded answer. Prior
 * conversation turns are placed between the system prompt and the grounded
 * question so follow-up questions keep their context.
 */
export const buildRagPrompt = (question, matches = [], history = []) => ({
  messages: [
    { role: "system", content: RAG_SYSTEM_PROMPT },
    ...sanitiseHistory(history),
    {
      role: "user",
      content: `Help-centre excerpts:\n\n${formatContext(matches)}\n\nCustomer question: ${String(question).trim()}`,
    },
  ],
  sources: toSources(matches),
});

const noAnswer = (retrieval) => ({
  answered: false,
  reason: retrieval.reason || "no-knowledge",
  answer: MISSING_ANSWER,
  sources: [],
  matches: [],
});

/**
 * Creates a RAG service around injected provider functions.
 *
 * Provider contract (both optional):
 *   generate({ messages, temperature, maxTokens, signal }) => Promise<string>
 *   generateStream({ messages, temperature, maxTokens, onToken, signal }) => Promise<string>
 *
 * The provider never receives the API key or the knowledge files — only the
 * assembled, grounded messages.
 *
 * @param {{
 *   generate?: Function,
 *   generateStream?: Function,
 *   search?: typeof searchKnowledge,
 *   limit?: number
 * }} [options]
 */
export const createRagService = ({
  generate,
  generateStream,
  search = searchKnowledge,
  limit = 4,
} = {}) => {
  const retrieve = (question) => search(question, { limit });

  const providerConfigured = () =>
    typeof generate === "function" || typeof generateStream === "function";

  return {
    /**
     * @param {string} question
     * @param {{ history?: Array<{role: string, content: string}>, throwOnProviderError?: boolean }} [options]
     */
    async answer(question, options = {}) {
      const { history = [], throwOnProviderError = false } = options;
      const retrieval = await retrieve(question);

      if (!retrieval.hasAnswer) return noAnswer(retrieval);

      const { messages, sources } = buildRagPrompt(
        question,
        retrieval.matches,
        history,
      );

      if (!providerConfigured()) {
        return {
          answered: false,
          reason: "provider-not-configured",
          answer: null,
          sources,
          matches: retrieval.matches,
        };
      }

      try {
        const raw =
          typeof generate === "function"
            ? await generate({ messages, temperature: 0.2, maxTokens: 600 })
            : await generateStream({
                messages,
                temperature: 0.2,
                maxTokens: 600,
              });

        const answer = String(raw ?? "").trim();
        if (!answer) {
          return {
            answered: false,
            reason: "empty-provider-response",
            answer: MISSING_ANSWER,
            sources,
            matches: retrieval.matches,
          };
        }
        return {
          answered: true,
          reason: null,
          answer,
          sources,
          matches: retrieval.matches,
        };
      } catch (error) {
        if (throwOnProviderError) throw error;
        return {
          answered: false,
          reason: "provider-error",
          answer: MISSING_ANSWER,
          sources,
          matches: retrieval.matches,
        };
      }
    },

    /**
     * Streams a grounded answer token by token. `onSources` runs before the
     * provider call so callers can emit citations early.
     */
    async answerStream(question, options = {}) {
      const {
        history = [],
        onToken,
        onSources,
        throwOnProviderError = false,
        signal,
      } = options;

      const retrieval = await retrieve(question);
      if (!retrieval.hasAnswer) {
        onSources?.([]);
        return noAnswer(retrieval);
      }

      const { messages, sources } = buildRagPrompt(
        question,
        retrieval.matches,
        history,
      );
      onSources?.(sources);

      if (!providerConfigured()) {
        return {
          answered: false,
          reason: "provider-not-configured",
          answer: null,
          sources,
          matches: retrieval.matches,
        };
      }

      try {
        const request = {
          messages,
          temperature: 0.2,
          maxTokens: 600,
          signal,
        };

        let full = "";
        if (typeof generateStream === "function") {
          full = await generateStream({
            ...request,
            onToken: (token) => {
              if (typeof onToken === "function") onToken(token);
            },
          });
        } else {
          full = await generate(request);
          if (full && typeof onToken === "function") onToken(full);
        }

        const answer = String(full ?? "").trim();
        if (!answer) {
          return {
            answered: false,
            reason: "empty-provider-response",
            answer: MISSING_ANSWER,
            sources,
            matches: retrieval.matches,
          };
        }
        return {
          answered: true,
          reason: null,
          answer,
          sources,
          matches: retrieval.matches,
        };
      } catch (error) {
        if (throwOnProviderError) throw error;
        return {
          answered: false,
          reason: "provider-error",
          answer: MISSING_ANSWER,
          sources,
          matches: retrieval.matches,
        };
      }
    },
  };
};
