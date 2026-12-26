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

/**
 * Builds the provider-neutral chat messages for a grounded answer.
 */
export const buildRagPrompt = (question, matches = []) => ({
  messages: [
    { role: "system", content: RAG_SYSTEM_PROMPT },
    {
      role: "user",
      content: `Help-centre excerpts:\n\n${formatContext(matches)}\n\nCustomer question: ${String(question).trim()}`,
    },
  ],
  sources: toSources(matches),
});

/**
 * Creates a RAG service around an injected provider function.
 *
 * @param {{
 *   generate?: (request: {
 *     messages: Array<{ role: string, content: string }>,
 *     temperature: number,
 *     maxTokens: number
 *   }) => Promise<string>,
 *   search?: typeof searchKnowledge,
 *   limit?: number
 * }} [options]
 */
export const createRagService = ({
  generate,
  search = searchKnowledge,
  limit = 4,
} = {}) => {
  return {
    /**
     * @param {string} question
     * @returns {Promise<{
     *   answered: boolean,
     *   reason: string|null,
     *   answer: string|null,
     *   sources: Array<{ docId: string, title: string, section: string, score: number }>,
     *   matches: Array<object>
     * }>}
     */
    async answer(question) {
      const retrieval = await search(question, { limit });

      if (!retrieval.hasAnswer) {
        return {
          answered: false,
          reason: retrieval.reason || "no-knowledge",
          answer: MISSING_ANSWER,
          sources: [],
          matches: [],
        };
      }

      const { messages, sources } = buildRagPrompt(question, retrieval.matches);

      if (typeof generate !== "function") {
        return {
          answered: false,
          reason: "provider-not-configured",
          answer: null,
          sources,
          matches: retrieval.matches,
        };
      }

      try {
        const raw = await generate({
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
      } catch {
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
