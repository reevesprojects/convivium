import path from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

const defaultDbPath = path.resolve(process.cwd(), "..", "data", "convivium.db").replace(/\\/g, "/");
const url = process.env.DATABASE_URL || `file:${defaultDbPath}`;

const client = createClient({
  url,
  authToken: process.env.DATABASE_AUTH_TOKEN
});

export const db = drizzle(client, { schema });
