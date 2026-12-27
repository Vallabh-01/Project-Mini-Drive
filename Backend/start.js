import { database, storage } from "./services.js";
import { createApp } from "./app.js";
import { mkdir } from "node:fs/promises";
const env = process.env,
  hosted = env.NODE_ENV === "production";
if (hosted && (!env.DATABASE_URL || !env.SUPABASE_BUCKET))
  throw Error("Hosted mode requires PostgreSQL and private storage");
await mkdir(".data", { recursive: true });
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
