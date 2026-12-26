/**
 * Security regression checks for the browser API client.
 *
 * These run in Node with a small `window`/`localStorage` stub, so they can
 * assert what the client does with a failed request without a browser.
 */
import { API_BASE, handleAdminAuthFailure } from "../../src/lib/api";

const fail = (message) => {
  console.error(`  FAIL ${message}`);
  process.exit(1);
};

const ok = (message) => console.log(`  ok   ${message}`);

// 1. The API origin comes from the deployment configuration only. A build
//    without `VITE_API_URL` must not silently talk to a remote host.
const configuredOrigin = import.meta.env.VITE_API_URL;

if (!configuredOrigin) {
  if (API_BASE !== "/api") {
    fail(`the API base must fall back to this origin, got ${API_BASE}`);
  }
  ok("no built-in remote API origin");
} else {
  if (!API_BASE.startsWith(configuredOrigin)) {
    fail(`the configured API origin is not used, got ${API_BASE}`);
  }
  ok(`the configured API origin is used (${API_BASE})`);
}

// 2. A permission error must not destroy a working session.
const store = new Map();

globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
};

globalThis.window = {
  location: { href: "" },
  dispatchEvent: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
};

store.set("token", "a-stored-token");
store.set("user", "{}");

const handled = handleAdminAuthFailure({ status: 403 });
if (handled !== false) {
  fail("a 403 must be reported to the caller, not handled as a dead session");
}
if (!store.has("token")) {
  fail("a 403 must not clear the stored session");
}
ok("a 403 keeps the session and is reported to the caller");

const redirected = handleAdminAuthFailure({ status: 401 });
if (redirected !== true) {
  fail("a 401 must end the session");
}
if (store.has("token")) {
  fail("a 401 must clear the stored session");
}
ok("a 401 clears the session");

const networkFailure = handleAdminAuthFailure({ status: 0 });
if (networkFailure !== false) {
  fail("a network failure must not end the session");
}
if (!store.has("token") && store.has("user")) {
  fail("a network failure must not clear the session");
}
ok("a network failure keeps the session");
