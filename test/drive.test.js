import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { createApp } from "../Backend/app.js";
import { database, storage } from "../Backend/services.js";

let db, app, dir, a, b;
const header = { "X-Mini-Drive": "1" };
const account = {
  email: "owner@example.com",
  name: "Owner",
  password: "example-test",
};
const register = (client, user) =>
  client.post("/api/auth/register").set(header).send(user).expect(204);
const state = async (client = a) =>
  (await client.get("/api/workspace").expect(200)).body;
const update = (key, action, value, client = a) =>
  client
    .patch("/api/items/" + key)
    .set(header)
    .send({ action, value });
const add = async (name) =>
  (
    await a
      .post("/api/items")
      .set(header)
      .attach("file", Buffer.from("hello"), name)
      .expect(201)
  ).body.id;
const create = async (name, parent) =>
  (await a.post("/api/items").set(header).send({ name, parent }).expect(201))
    .body.id;
// Test setup and maintenance run as the migration owner. API calls always
// use the same restricted login and row policies as the hosted service.
async function fixture(sql, params) {
  await db.query("RESET ROLE");
  try {
    return await db.query(sql, params);
  } finally {
    await db.query("SET ROLE minidrive_app");
  }
}
before(async () => {
  dir = await mkdtemp(join(tmpdir(), "drive-"));
  db = await database();
  await db.query("CREATE ROLE minidrive_app LOGIN");
  const permissions = await readFile(
    new URL("../Backend/runtime.sql", import.meta.url),
    "utf8",
  );
  for (const statement of permissions.split(";").filter((s) => s.trim()))
    await db.query(statement);
  await db.query("SET ROLE minidrive_app");
  app = createApp(db, await storage({}, dir), { demo: true });
  a = request.agent(app);
  b = request.agent(app);
  await register(a, account);
  await register(b, { ...account, email: "other@example.com" });
});
after(async () => {
  await db?.close();
  await rm(dir, { recursive: true, force: true });
});
test("session boundaries and profile persistence", async () => {
  await request(app).get("/api/workspace").expect(401);
  await a.patch("/api/profile").send({ name: "New" }).expect(403);
  await a.patch("/api/profile").set(header).send({ name: "New" }).expect(204);
  const { user } = await state();
  assert.equal(user.name, "New");
  assert.deepEqual(Object.keys(user).sort(), ["email", "id", "name", "quota"]);
  const c = request.agent(app);
  await c.post("/api/auth/login").set(header).send(account).expect(204);
  await c.post("/api/logout").set(header).expect(204);
  await c.get("/api/workspace").expect(401);
});
test("real upload, download, ownership, trash and recovery", async () => {
  const key = await add("Certificate.pdf"),
    url = "/api/items/" + key;
  assert.equal((await state()).items[0].name, "Certificate.pdf");
  assert.equal(
    (await a.get(url + "/download").expect(200)).body.toString(),
    "hello",
  );
  await b.get(url + "/download").expect(404);
  await update(key, "rename", "Not mine", b).expect(404);
  await a.delete(url).set(header).expect(409);
  await update(key, "favorite").expect(204);
  await update(key, "trash").expect(204);
  await a.get(url + "/download").expect(404);
  await update(key, "restore").expect(204);
  assert.equal((await state()).items[0].favorite, true);
  await update(key, "trash").expect(204);
  await a.delete(url).set(header).expect(204);
  assert.equal((await state()).items.length, 0);
});
test("nested folders prevent cycles and data loss", async () => {
  const root = await create("Root"),
    sub = await create("Sub", root);
  await update(root, "move", sub).expect(400);
  await update(root, "trash").expect(409);
  await update(sub, "move", null).expect(204);
  await update(root, "trash").expect(204);
  await update(sub, "move", root).expect(404);
});
test("share by account and link, revoke and expire", async () => {
  const key = await add("Shared.txt"),
    url = "/api/items/" + key;
  const share = async (email) =>
    (
      await a
        .post(url + "/share")
        .set(header)
        .send({ email, days: 1 })
        .expect(201)
    ).body.token;
  const link = "/api/link/" + (await share());
  await request(app).get(link).expect(200);
  const record = (await state()).shares[0];
  await b
    .delete("/api/shares/" + record.id)
    .set(header)
    .expect(404);
  await a
    .delete("/api/shares/" + record.id)
    .set(header)
    .expect(204);
  await request(app).get(link).expect(404);
  await share("other@example.com");
  assert.equal((await state(b)).inbox.length, 1);
  await b.get(url + "/download").expect(200);
  await fixture("UPDATE drive.shares SET expires=now()");
  await b.get(url + "/download").expect(404);
  await share("other@example.com");
  await update(key, "trash").expect(204);
  await update(key, "restore").expect(204);
  await b.get(url + "/download").expect(404);
});
test("upload type and quota limits", async () => {
  await a
    .post("/api/items")
    .set(header)
    .attach("file", Buffer.from("123"), "file.exe")
    .expect(400);
  await fixture("UPDATE drive.accounts SET quota=6 WHERE email=$1", [
    account.email,
  ]);
  await a
    .post("/api/items")
    .set(header)
    .attach("file", Buffer.from("123"), "file.txt")
    .expect(413);
});
test("demo starts with real data", async () => {
  const guest = request.agent(app);
  await guest.post("/api/auth/demo").set(header).expect(204);
  const { items } = await state(guest);
  assert.equal(items.length, 14);
  await guest
    .get("/api/items/" + items.find((x) => !x.folder).id + "/download")
    .expect(200);
});

test("recovery codes are single-use and invalidate sessions", async () => {
  const u = request.agent(app),
    credentials = { ...account, email: "recover@example.com" };
  await register(u, credentials);
  const { body } = await u
    .post("/api/recovery-code")
    .set(header)
    .send({ current: account.password })
    .expect(200);
  const reset = {
    email: credentials.email,
    password: "new-example",
    code: body.code,
  };
  await request(app)
    .post("/api/auth/recover")
    .set(header)
    .send(reset)
    .expect(204);
  await u.get("/api/workspace").expect(401);
  await request(app)
    .post("/api/auth/recover")
    .set(header)
    .send(reset)
    .expect(400);
  await u
    .post("/api/auth/login")
    .set(header)
    .send({ email: reset.email, password: reset.password })
    .expect(204);
});
test("duplicate detection compares content within the owning account", async () => {
  const createFile = (name) =>
    b
      .post("/api/items")
      .set(header)
      .attach("file", Buffer.from("hello"), name)
      .expect(201);
  await createFile("one.txt");
  assert.equal((await state(b)).items[0].duplicate, false);
  await createFile("copy.txt");
  assert.equal((await state(b)).items.filter((i) => i.duplicate).length, 2);
});

test("academic quotas include the bin and accept exactly 5 MiB", async () => {
  const { accountLimit, fileLimit } = await import("../limits.js");
  const account = (await state(b)).user;
  assert.equal(account.quota, accountLimit);
  assert.equal(accountLimit, 25 * 1024 ** 2);
  assert.equal(fileLimit, 5 * 1024 ** 2);
  const push = (size) =>
    b
      .post("/api/items")
      .set(header)
      .attach("file", Buffer.alloc(size), "report.txt");
  await push(fileLimit + 1).expect(413);
  const {
    body: { id },
  } = await push(fileLimit).expect(201);
  const { items } = await state(b);
  assert.equal(items.find((i) => i.id === id).bytes, fileLimit);
  const used = items.reduce((n, i) => n + i.bytes, 0);
  await fixture("UPDATE drive.accounts SET quota=$1 WHERE id=$2", [
    used,
    account.id,
  ]);
  await update(id, "trash", null, b).expect(204);
  await push(1).expect(413);
  await b
    .delete("/api/items/" + id)
    .set(header)
    .expect(204);
  await push(1).expect(201);
  await fixture("UPDATE drive.accounts SET quota=DEFAULT WHERE id=$1", [
    account.id,
  ]);
});

test("the final byte is allocated once across simultaneous owners", async () => {
  const { projectLimit } = await import("../limits.js");
  assert.equal(projectLimit, 800 * 1024 ** 2);
  const owner = (await state()).user.id;
  await fixture("UPDATE drive.accounts SET quota=DEFAULT WHERE id=$1", [owner]);
  // Simulate other stored bytes without generating an 800 MiB fixture.
  const { randomUUID } = await import("node:crypto");
  const marker = randomUUID();
  await db.query(
    "INSERT INTO drive.items(id,owner,name,bytes,trashed) SELECT $1,(SELECT id FROM drive.accounts WHERE id<>$2 AND id<>$3 LIMIT 1),'reserved', $4::int - 1 - SUM(bytes), now() FROM drive.items",
    [marker, owner, (await state(b)).user.id, projectLimit],
  );
  try {
    const results = await Promise.all(
      [a, b].map((client) =>
        client
          .post("/api/items")
          .set(header)
          .attach("file", Buffer.from("x"), "final.txt"),
      ),
    );
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 413]);
    assert.match(
      results.find((r) => r.status === 413).body.message,
      /Project storage/,
    );
    assert.equal(
      Number(
        (await db.query("SELECT SUM(bytes) AS total FROM drive.items"))[0]
          .total,
      ),
      projectLimit,
    );
  } finally {
    await db.query("DELETE FROM drive.items WHERE id=$1", [marker]);
  }
});

test("registration throttles by address and creation by signed-in account", async () => {
  const limited = createApp(db, await storage({}, dir));
  const agent = request.agent(limited);
  for (let i = 0; i < 5; i++)
    await agent
      .post("/api/auth/register")
      .set(header)
      .send({ email: "invalid" })
      .expect(400);
  await agent
    .post("/api/auth/register")
    .set(header)
    .send(account)
    .expect(429)
    .expect("Retry-After", /^\d+$/);
  await agent.post("/api/auth/login").set(header).send(account).expect(204);
  for (let i = 0; i < 30; i++)
    await agent.post("/api/items").set(header).send({ name: "" }).expect(400);
  await agent
    .post("/api/items")
    .set(header)
    .attach("file", Buffer.from("x"), "test.txt")
    .expect(429)
    .expect("Retry-After", /^\d+$/);
  await agent.get("/api/workspace").expect(200);
});

test("hosted mode has a health check, secure sessions and no local demo", async () => {
  const hosted = request(
    createApp(db, await storage({}, dir), { hosted: true }),
  );
  await hosted.get("/healthz").expect(200);
  await hosted.get("/api/config").expect(200, { demo: false });
  await hosted.post("/api/auth/demo").set(header).expect(404);
  await hosted
    .post("/api/auth/login")
    .set(header)
    .send(account)
    .expect(204)
    .expect("set-cookie", /HttpOnly; Secure; SameSite=Lax/);
});

test("runtime login can use the app without schema ownership or quota overrides", async () => {
  const [row] = await db.query(`SELECT current_user AS role,
    has_schema_privilege('drive','CREATE') AS ddl,
    has_column_privilege('drive.accounts','quota','UPDATE') AS change_quota,
    has_table_privilege('drive.events','DELETE') AS erase_history`);
  assert.deepEqual(row, {
    role: "minidrive_app",
    ddl: false,
    change_quota: false,
    erase_history: false,
  });
});
