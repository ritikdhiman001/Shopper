import { createRagService } from "../../knowledge/rag.js";
import { checkGroqHealth, createGroqProvider } from "./groq.js";
import {
  buildLiveContext,
  defaultLiveDeps,
} from "./liveContext.js";

/**
 * Wires the Groq adapter into the RAG service and adds fresh, server-built
 * live site data (products, coupons, shipping, the signed-in customer's own
 * orders). The service is built per request so configuration changes (and test
 * overrides) are picked up without a restart.
 */
export const createChatService = ({
  provider = createGroqProvider(),
  liveDeps = defaultLiveDeps,
  buildContext = buildLiveContext,
} = {}) => {
  const rag = createRagService(provider);

  const composeLive = async (question, user) => {
    try {
      return await buildContext({ message: question, user, deps: liveDeps });
    } catch {
      return { text: "", hasData: false, notes: [], data: {} };
    }
  };

  return {
    async answer(question, options = {}) {
      const live = await composeLive(question, options.user);
      const result = await rag.answer(question, {
        ...options,
        liveContext: live.text,
        liveData: live.hasData,
      });
      return { ...result, live: live.data };
    },

    async answerStream(question, options = {}) {
      const live = await composeLive(question, options.user);
      const result = await rag.answerStream(question, {
        ...options,
        liveContext: live.text,
        liveData: live.hasData,
      });
      return { ...result, live: live.data };
    },
  };
};

const HEALTH_TTL_MS = 30_000;
let healthCache = { at: 0, value: null };

/** Provider health, cached briefly so the public endpoint cannot be abused. */
export const getAiHealth = async ({ force = false } = {}) => {
  const now = Date.now();
  if (!force && healthCache.value && now - healthCache.at < HEALTH_TTL_MS) {
    return healthCache.value;
  }
  const value = await checkGroqHealth();
  healthCache = { at: now, value };
  return value;
};

export const resetAiHealthCache = () => {
  healthCache = { at: 0, value: null };
};
