import { database, storage } from "./services.js";
import { createApp } from "./app.js";
import { mkdir } from "node:fs/promises";
const env = process.env,
  hosted = env.NODE_ENV === "production";
if (hosted) {
  if (
    !env.DATABASE_URL ||
    !env.SUPABASE_BUCKET ||
    !env.SUPABASE_URL ||
    !(env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY)
  )
    throw Error("Hosted mode requires PostgreSQL and private storage");
  if (!env.SUPABASE_URL.startsWith("https://"))
    throw Error("Storage requires HTTPS");
  if (!URL.canParse(env.DATABASE_URL))
    throw Error("Invalid database connection string");
  const connection = new URL(env.DATABASE_URL);
  if (!["postgresql:", "postgres:"].includes(connection.protocol))
    throw Error("Expected a PostgreSQL connection string");
  connection.searchParams.set("sslmode", "verify-full");
  env.DATABASE_URL = connection.href;
} else await mkdir(".data", { recursive: true });
const blobs = await storage(env, ".data/uploads");
const db = await database(env.DATABASE_URL, ".data/postgres");
const app = createApp(db, blobs, {
  hosted,
  demo: !hosted && !env.DATABASE_URL && !env.SUPABASE_BUCKET,
});
const port = Number(env.PORT || 5000);
app.listen(port, hosted ? "0.0.0.0" : "127.0.0.1", () =>
  console.log("Mini Drive listening on port " + port),
);
