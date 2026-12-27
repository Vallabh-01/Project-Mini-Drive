import { readFile, writeFile, mkdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { fileLimit } from "../limits.js";
import { StorageClient } from "@supabase/storage-js";

export function hostedConnection(value) {
  if (!URL.canParse(value)) throw Error("Invalid database connection string");
  const connection = new URL(value);
  if (!["postgresql:", "postgres:"].includes(connection.protocol))
    throw Error("Expected a PostgreSQL connection string");
  connection.searchParams.set("sslmode", "verify-full");
  if (
    connection.hostname.endsWith(".pooler.supabase.com") ||
    /^db\.[a-z0-9]+\.supabase\.co$/.test(connection.hostname)
  ) {
    connection.searchParams.set(
      "sslrootcert",
      fileURLToPath(new URL("./supabase-root-2021.crt", import.meta.url)),
    );
  }
  return connection.href;
}

export async function database(url, dir) {
  const db = url
    ? new pg.Pool({
        connectionString: url,
        max: 4,
        connectionTimeoutMillis: 10000,
      })
    : new PGlite(dir);
  if (url) db.on("error", () => console.error("Idle database connection lost"));
  if (url) {
    // Hosted schema changes run separately from the limited application login.
    await db.query(`SELECT a.quota, i.checksum, s.expires, h.item, e.request_id, r.owner
      FROM drive.accounts a, drive.items i, drive.sessions s,
           drive.shares h, drive.events e, drive.recovery r LIMIT 0`);
  } else {
    await db.exec(
      await readFile(new URL("./schema.sql", import.meta.url), "utf8"),
    );
  }
  // Expose one parameterized query interface for local Postgres and pooled Postgres.
  const bind =
    (client) =>
    async (sql, args = []) =>
      (await client.query(sql, args)).rows;
  return {
    query: bind(db),
    close: () => (url ? db.end() : db.close()),
    async transaction(fn) {
      if (!url) return db.transaction((tx) => fn(bind(tx)));
      const client = await db.connect();
      try {
        await client.query("BEGIN");
        const result = await fn(bind(client));
        await client.query("COMMIT");
        return result;
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    },
  };
}
export async function storage(env, dir) {
  const {
    SUPABASE_URL: url,
    SUPABASE_SECRET_KEY: key = env.SUPABASE_SERVICE_ROLE_KEY,
    SUPABASE_BUCKET: bucket,
  } = env;
  if (url || key || bucket) {
    if (!url || !key || !bucket)
      throw Error("Incomplete storage configuration");
    const api = new StorageClient(url.replace(/\/$/, "") + "/storage/v1", {
      apikey: key,
      ...(key.startsWith("sb_secret_")
        ? {}
        : { Authorization: "Bearer " + key }),
    });
    let info = await api.getBucket(bucket);
    if (
      info.error &&
      (String(info.error.statusCode) === "404" ||
        info.error.code === "NoSuchBucket" ||
        info.error.message === "Bucket not found")
    ) {
      await api.createBucket(bucket, {
        public: false,
        fileSizeLimit: fileLimit,
      });
      info = await api.getBucket(bucket);
    }
    if (info.error || info.data?.public !== false)
      throw Error("A private storage bucket is required");
    const remote = api.from(bucket);
    async function value(promise) {
      const { error, data } = await promise;
      if (error) throw error;
      return data;
    }
    return {
      put: (id, bytes) =>
        value(
          remote.upload(id, bytes, { contentType: "application/octet-stream" }),
        ),
      get: async (id) =>
        Buffer.from(await (await value(remote.download(id))).arrayBuffer()),
      remove: (id) => value(remote.remove([id])),
    };
  }
  await mkdir(dir, { recursive: true });
  return {
    put: (id, bytes) => writeFile(join(dir, id), bytes, { flag: "wx" }),
    get: (id) => readFile(join(dir, id)),
    remove: (id) => rm(join(dir, id), { force: true }),
  };
}
