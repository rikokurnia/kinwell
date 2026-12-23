import { neonConfig, Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

// Enable WebSocket in Node.js environments when native WebSocket is present (Node 22+)
if (typeof WebSocket !== "undefined") {
  neonConfig.webSocketConstructor = WebSocket;
}

const globalForDb = globalThis as unknown as {
  kinwellPool?: Pool;
};

function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Configure your Neon PostgreSQL connection string in .env.local."
    );
  }
  return url;
}

export function getPool(): Pool {
  if (!globalForDb.kinwellPool) {
    globalForDb.kinwellPool = new Pool({
      connectionString: getDatabaseUrl(),
    });
  }
  return globalForDb.kinwellPool;
}

export function getDb() {
  return drizzle(getPool(), { schema });
}

export type KinwellDb = ReturnType<typeof getDb>;
export { schema };
