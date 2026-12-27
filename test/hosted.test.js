import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { storage, hostedConnection } from "../Backend/services.js";
import { fileLimit } from "../limits.js";
import { spawnSync } from "node:child_process";

const settings = {
  SUPABASE_SECRET_KEY: "sb_secret_test_fixture",
  SUPABASE_URL: "https://example.invalid/",
  SUPABASE_BUCKET: "minidrive",
};

test("initialize a missing private bucket and round-trip bytes through the Storage SDK", async (t) => {
  let bucket, file;
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const path = new URL(url).pathname;
    const headers = new Headers(options.headers);
    assert.equal(headers.get("apikey"), settings.SUPABASE_SECRET_KEY);
    assert.equal(headers.has("authorization"), false);
    calls.push(options.method + " " + path);
    if (path.endsWith("/bucket/minidrive"))
      return bucket
        ? Response.json(bucket)
        : Response.json(
            { statusCode: "404", message: "Bucket not found" },
            { status: 404 },
          );
    if (path.endsWith("/bucket")) {
      bucket = JSON.parse(options.body);
      return Response.json({ name: bucket.name });
    }
    if (options.method === "POST") {
      file = Buffer.from(options.body);
      return Response.json({ Key: "minidrive/fixture" });
    }
    if (options.method === "GET") return new Response(file);
    if (options.method === "DELETE") {
      assert.deepEqual(JSON.parse(options.body).prefixes, ["fixture"]);
      file = null;
      return Response.json([]);
    }
    throw Error("Unexpected request");
  });
  const remote = await storage(settings);
  assert.equal(bucket.public, false);
  assert.equal(bucket.file_size_limit, fileLimit);
  const data = Buffer.from("Mini Drive");
  await remote.put("fixture", data);
  assert.deepEqual(await remote.get("fixture"), data);
  await remote.remove("fixture");
  assert.equal(file, null);
  assert.equal(calls.length, 6);
});

test("a public bucket stops startup without changing bucket permissions", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ public: true }),
  );
  await assert.rejects(storage(settings), /private storage bucket/i);
  assert.equal(fetch.mock.callCount(), 1);
});

test("missing production credentials cannot fall back to local files", () => {
  const child = spawnSync(process.execPath, ["Backend/start.js"], {
    env: { NODE_ENV: "production" },
    encoding: "utf8",
    timeout: 10000,
  });
  assert.equal(child.status, 1);
  assert.match(child.stderr, /Hosted mode requires/);
});

test("Supabase connections verify the hostname and trust the database CA only for Supabase", () => {
  const connectionString = hostedConnection(
    "postgresql://example.pooler.supabase.com/postgres?sslmode=disable",
  );
  const { ssl } = new pg.Client({ connectionString });
  assert.match(ssl.ca, /BEGIN CERTIFICATE/);
  assert.notEqual(ssl.rejectUnauthorized, false);
  assert.equal(
    new URL(connectionString).searchParams.get("sslmode"),
    "verify-full",
  );
  const other = hostedConnection("postgresql://db.example.org/postgres");
  assert.equal(new URL(other).searchParams.has("sslrootcert"), false);
});
