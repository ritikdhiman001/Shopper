import { createRagService } from "../../knowledge/rag.js";
import { checkGroqHealth, createGroqProvider } from "./groq.js";

/**
 * Wires the Groq adapter into the existing RAG service. The service is built
 * per request so configuration changes (and test overrides) are picked up
 * without a restart.
 */
export const createChatService = () =>
  createRagService(createGroqProvider());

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
