import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * Database client for server-side operations.
 *
 * Uses Supabase's connection pooler (port 6543) for serverless compatibility.
 * The connection string should use the "Transaction" pooler mode for Vercel.
 *
 * IMPORTANT: Only import this in server components or API routes.
 */

function createDb() {
  const connectionString = process.env.DATABASE_URL || process.env.NEXT_DATABASE_URL;
  if (!connectionString) throw new Error("Database connection is not configured");

  return drizzle(postgres(connectionString, { prepare: false, max: 1 }), { schema });
}

let database: ReturnType<typeof createDb> | undefined;

// Only database-backed requests need credentials. Static pages can build without them.
export function getDb() {
  return database ??= createDb();
}

export * from "./schema";
