import { PrismaClient } from "./generated/prisma/client.js";

/**
 * Prisma opens a default pool sized from the machine's CPU count (roughly
 * `2 * cores + 1` connections). Against a small shared Postgres instance that
 * can exhaust the server's connection limit, which surfaces on heavier queries
 * such as the analytics `$queryRaw` as "Too many database connections opened".
 *
 * Cap the pool unless the connection string already specifies a limit. On
 * serverless hosts (one short-lived instance per request) a single connection
 * per instance is the safe choice; elsewhere a small pool keeps enough
 * concurrency for the API.
 *
 * Only `postgres://` / `postgresql://` URLs are touched — pooled protocols such
 * as `prisma+postgres://` manage their own connection settings.
 */
const MAX_LOCAL_CONNECTIONS = 3;
const MAX_SERVERLESS_CONNECTIONS = 1;

const withBoundedPool = (url) => {
  if (!url) return url;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
      return url;
    }
    if (parsed.searchParams.has("connection_limit")) return url;
    const limit = process.env.VERCEL
      ? MAX_SERVERLESS_CONNECTIONS
      : MAX_LOCAL_CONNECTIONS;
    parsed.searchParams.set("connection_limit", String(limit));
    return parsed.toString();
  } catch {
    return url;
  }
};

const datasourceUrl = withBoundedPool(process.env.DATABASE_URL);

const prisma = datasourceUrl
  ? new PrismaClient({ datasourceUrl })
  : new PrismaClient();

export default prisma;
