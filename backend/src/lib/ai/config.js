/**
 * AI provider configuration. All values come from the backend environment —
 * nothing here is ever sent to the browser.
 *
 * Only GroqCloud is wired up today. Unknown providers are refused rather
 * than silently falling back, and there is no automatic model fallback, so a
 * quota error can never switch the store to a different (possibly paid) model.
 */

export const SUPPORTED_PROVIDERS = ["groq"];

export const GROQ_API_BASE = "https://api.groq.com/openai/v1";

const csv = (value) =>
  String(value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

/**
 * Reads the current configuration. Deliberately lazy so tests can change the
 * environment and deployments can rotate keys without a code change.
 *
 * @returns {{
 *   provider: string,
 *   model: string,
 *   key: string,
 *   allowedModels: string[],
 *   configured: boolean,
 *   problems: string[]
 * }}
 */
export const getAiConfig = () => {
  const provider = String(process.env.AI_PROVIDER || "groq")
    .trim()
    .toLowerCase();
  const model = String(process.env.GROQ_MODEL || "").trim();
  const apiKey = String(process.env.GROQ_API_KEY || "").trim();
  const allowedModels = csv(process.env.GROQ_ALLOWED_MODELS);

  const problems = [];
  if (!SUPPORTED_PROVIDERS.includes(provider)) {
    problems.push("unsupported-provider");
  }
  if (!apiKey) problems.push("missing-api-key");
  if (!model) problems.push("missing-model");
  if (allowedModels.length && model && !allowedModels.includes(model)) {
    problems.push("model-not-allowed");
  }

  return {
    provider,
    model,
    // Internal only — callers must never serialise the key.
    key: apiKey,
    allowedModels,
    configured: problems.length === 0,
    problems,
  };
};

/** Public-safe view: no key, no allow-list. */
export const getAiPublicStatus = () => {
  const config = getAiConfig();
  return {
    provider: config.provider,
    configured: config.configured,
    modelConfigured: Boolean(config.model),
  };
};

export const getGroqTimeoutMs = () => {
  const value = Number(process.env.GROQ_TIMEOUT_MS);
  if (!Number.isFinite(value) || value <= 0) return 20_000;
  return Math.min(Math.max(value, 2_000), 60_000);
};
