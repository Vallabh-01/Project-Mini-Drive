import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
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
before(async () => {
  dir = await mkdtemp(join(tmpdir(), "drive-"));
  db = await database();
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
  await db.query("UPDATE drive.shares SET expires=now()");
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
  await db.query("UPDATE drive.accounts SET quota=6 WHERE email=$1", [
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
