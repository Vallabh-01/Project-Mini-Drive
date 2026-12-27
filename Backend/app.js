import express from "express";
import multer from "multer";
import bcrypt from "bcryptjs";
import { randomUUID as uuid, randomBytes, createHash } from "node:crypto";
import { accountLimit, fileLimit, projectLimit } from "../limits.js";
import { rateLimit } from "./rate-limit.js";
import { seed } from "./sample.js";

const secret = () => randomBytes(32).toString("hex");
const digest = (s) => createHash("sha256").update(s).digest("hex");
const day = 86400000;
const check = (condition, message, status = 400) => {
  if (!condition) throw Object.assign(Error(message), { http: status });
};
function clean(str, max = 160) {
  check(
    typeof str === "string" &&
      str.trim().length &&
      str.trim().length <= max &&
      !/[\x00-\x1f/\\]/.test(str),
    "Enter a valid name",
  );
  return str.trim();
}
function emailOf(value) {
  const email = clean(value, 254).toLowerCase();
  check(
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
    "Enter a valid email address",
  );
  return email;
}
function validatePassword(p) {
  check(
    typeof p === "string" && p.length >= 8 && Buffer.byteLength(p) <= 72,
    "Use at least 8 characters and at most 72 bytes",
  );
}
function id(value) {
  check(
    typeof value === "string" &&
      /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value),
    "Invalid identifier",
  );
  return value.toLowerCase();
}
const upload = multer({
  // Busboy emits "limit" on equality. Accept exactly 5 MiB.
  limits: {
    files: 1,
    fileSize: fileLimit + 1,
    fieldSize: 512,
    fields: 1,
    parts: 3,
  },
}).single("file");
// Serialize admissions across owners. The SUM must run in a new statement
// after the lock so it sees the previous uploader's commit at READ COMMITTED.
async function checkSpace(tx, owner, quota, size) {
  await tx("SELECT pg_advisory_xact_lock(730051)");
  const [usage] = await tx(
    "SELECT COALESCE(SUM(bytes) FILTER (WHERE owner=$1),0) AS personal, COALESCE(SUM(bytes),0) AS total FROM drive.items",
    [owner],
  );
  check(
    Number(usage.personal) + size <= quota,
    "Storage limit reached. Empty the recycle bin to free space.",
    413,
  );
  check(
    Number(usage.total) + size <= projectLimit,
    "Project storage is full. Please contact the project owner.",
    413,
  );
}
async function parentExists(q, owner, parent, moving) {
  const seen = new Set([moving]);
  while (parent) {
    check(!seen.has(parent), "Choose a folder outside this one");
    seen.add(parent);
    const [row] = await q(
      "SELECT parent FROM drive.items WHERE owner=$1 AND id=$2 AND folder AND trashed IS NULL",
      [owner, id(parent)],
    );
    check(row, "Folder unavailable", 404);
    parent = row.parent;
  }
}
const fileFields = "i.id,i.name,i.bytes,i.mime,i.modified,i.created";
async function sendFile(res, blobs, item) {
  check(item && !item.folder, "File unavailable", 404);
  const bytes = await blobs.get(item.id);
  res.attachment(item.name).type("application/octet-stream").send(bytes);
}

export function createApp(db, blobs, { hosted = false, demo = false } = {}) {
  const app = express(),
    api = express.Router(),
    q = db.query;
  app.disable("x-powered-by");
  if (hosted && process.env.RENDER === "true") app.set("trust proxy", 1);
  app.get("/healthz", (req, res) => res.sendStatus(200));
  app.use("/api", api);
  api.use((req, res, next) => {
    req.key = uuid();
    res.set({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Request-Id": req.key,
      "Referrer-Policy": "no-referrer",
    });
    if (req.method !== "GET")
      check(req.get("X-Mini-Drive") === "1", "Invalid request", 403);
    next();
  });
  api.use(express.json({ limit: "16kb" }));
  api.get("/config", (req, res) => res.json({ demo }));
  const downloads = rateLimit(60, 60000);
  api.get("/link/:token", downloads, async (req, res) => {
    const [file] = await q(
      "SELECT " +
        fileFields +
        " FROM drive.shares s JOIN drive.items i ON i.id=s.item WHERE s.digest=$1 AND s.expires>now() AND i.trashed IS NULL",
      [digest(req.params.token)],
    );
    await sendFile(res, blobs, file);
  });
  api.post("/auth/register", rateLimit(5, 15 * 60000));
  api.post("/auth/demo", rateLimit(5, 60000));
  api.post("/auth/:action", rateLimit(30, 60000));
  const attempts = new Map();
  api.post("/auth/:action", async (req, res) => {
    const action = req.params.action,
      body = req.body || {};
    check(
      ["login", "register", "recover"].includes(action) ||
        (demo && action === "demo"),
      "Unknown action",
      404,
    );
    const isDemo = action === "demo";
    const email = isDemo ? uuid() + "@demo.invalid" : emailOf(body.email);
    const now = Date.now();
    for (const [key, slot] of attempts)
      if (slot.end < now) attempts.delete(key);
    const slot = attempts.get(email) || { count: 0, end: now + 60000 };
    attempts.set(email, slot);
    check(++slot.count <= 10, "Try again in one minute", 429);
    let owner;
    if (action === "recover") {
      validatePassword(body.password);
      check(
        typeof body.code === "string" && body.code.length === 64,
        "Enter your saved recovery code",
      );
      await db.transaction(async (tx) => {
        const [record] = await tx(
          "DELETE FROM drive.recovery r USING drive.accounts a WHERE a.id=r.owner AND a.email=$1 AND r.digest=$2 RETURNING r.owner",
          [email, digest(body.code)],
        );
        check(record, "Recovery code or account is invalid");
        const hash = await bcrypt.hash(body.password, 11);
        await tx("UPDATE drive.accounts SET password_hash=$1 WHERE id=$2", [
          hash,
          record.owner,
        ]);
        await tx("DELETE FROM drive.sessions WHERE owner=$1", [record.owner]);
        await tx(
          "INSERT INTO drive.events(owner,action,label,request_id) VALUES ($1,'Recovered','Account',$2)",
          [record.owner, req.key],
        );
      });
      return res.sendStatus(204);
    }
    if (action === "login") {
      const [user] = await q(
        "SELECT id,password_hash FROM drive.accounts WHERE email=$1",
        [email],
      );
      check(
        typeof body.password === "string" &&
          Buffer.byteLength(body.password) <= 72 &&
          user &&
          (await bcrypt.compare(body.password, user.password_hash)),
        "Incorrect email or password",
        401,
      );
      owner = user.id;
    } else {
      const password = isDemo ? secret() : body.password;
      validatePassword(password);
      owner = uuid();
      const hash = await bcrypt.hash(password, 11);
      await db.transaction(async (tx) => {
        await tx(
          "INSERT INTO drive.accounts(id,email,name,password_hash) VALUES ($1,$2,$3,$4)",
          [
            owner,
            email,
            isDemo ? "Vallabh Pandav" : clean(body.name, 60),
            hash,
          ],
        );
        if (isDemo) {
          await seed(tx, blobs, owner, req.key, (size) =>
            checkSpace(tx, owner, accountLimit, size),
          );
        }
      });
    }
    const token = secret(),
      ttl = body.remember ? 7 * day : day;
    await q("DELETE FROM drive.sessions WHERE expires<=now()");
    await q("INSERT INTO drive.sessions VALUES ($1,$2,$3)", [
      digest(token),
      owner,
      new Date(now + ttl),
    ]);
    res
      .cookie("drive_sid", token, {
        httpOnly: true,
        sameSite: "lax",
        secure: hosted,
        maxAge: ttl,
        path: "/api",
      })
      .sendStatus(204);
  });
  api.use(async (req, res, next) => {
    req.session = digest(
      req.get("cookie")?.match(/(?:^|;\s*)drive_sid=([a-f0-9]{64})/)?.[1] || "",
    );
    const [user] = await q(
      "SELECT a.id,a.name,a.email,a.quota FROM drive.sessions s JOIN drive.accounts a ON a.id=s.owner WHERE s.digest=$1 AND s.expires>now()",
      [req.session],
    );
    check(user, "Sign in to continue", 401);
    req.user = user;
    req.log = (tx, action, label) =>
      tx(
        "INSERT INTO drive.events(owner,action,label,request_id) VALUES ($1,$2,$3,$4)",
        [user.id, action, label, req.key],
      );
    next();
  });
  api.post("/logout", async (req, res) => {
    await q("DELETE FROM drive.sessions WHERE digest=$1", [req.session]);
    res.clearCookie("drive_sid", { path: "/api" }).sendStatus(204);
  });
  api.post("/recovery-code", async (req, res) => {
    const [account] = await q(
      "SELECT password_hash FROM drive.accounts WHERE id=$1",
      [req.user.id],
    );
    const current = req.body?.current;
    check(
      typeof current === "string" &&
        Buffer.byteLength(current) <= 72 &&
        (await bcrypt.compare(current, account.password_hash)),
      "Enter your current password first",
    );
    const code = secret();
    await q(
      "INSERT INTO drive.recovery VALUES ($1,$2) ON CONFLICT(owner) DO UPDATE SET digest=EXCLUDED.digest",
      [req.user.id, digest(code)],
    );
    res.json({ code });
  });
  api.patch("/profile", async (req, res) => {
    const { name, password, current } = req.body;
    let hash;
    if (password) {
      validatePassword(password);
      const [user] = await q(
        "SELECT password_hash FROM drive.accounts WHERE id=$1",
        [req.user.id],
      );
      check(
        typeof current === "string" &&
          (await bcrypt.compare(current, user.password_hash)),
        "Current password is incorrect",
      );
      hash = await bcrypt.hash(password, 11);
    }
    await db.transaction(async (tx) => {
      await tx(
        "UPDATE drive.accounts SET name=$1,password_hash=COALESCE($2,password_hash) WHERE id=$3",
        [clean(name, 60), hash || null, req.user.id],
      );
      if (hash)
        await tx("DELETE FROM drive.recovery WHERE owner=$1", [req.user.id]);
      if (hash)
        await tx("DELETE FROM drive.sessions WHERE owner=$1 AND digest<>$2", [
          req.user.id,
          req.session,
        ]);
      await req.log(tx, "Updated", "Account settings");
    });
    res.sendStatus(204);
  });
  api.get("/workspace", async (req, res) => {
    const args = [req.user.id];
    const items = await q(
      "SELECT id,name,bytes,mime,folder,favorite,parent,modified,created,trashed, (checksum IS NOT NULL AND COUNT(*) OVER (PARTITION BY checksum)>1) AS duplicate FROM drive.items WHERE owner=$1 ORDER BY modified DESC",
      args,
    );
    const events = await q(
      "SELECT action,label,request_id,at FROM drive.events WHERE owner=$1 ORDER BY id DESC LIMIT 100",
      args,
    );
    const shares = await q(
      "SELECT s.id,s.item,s.expires,a.email FROM drive.shares s JOIN drive.items i ON i.id=s.item LEFT JOIN drive.accounts a ON a.id=s.recipient WHERE i.owner=$1 AND s.expires>now()",
      args,
    );
    const inbox = await q(
      "SELECT DISTINCT " +
        fileFields +
        ",a.name AS sender FROM drive.shares s JOIN drive.items i ON i.id=s.item JOIN drive.accounts a ON a.id=i.owner WHERE s.recipient=$1 AND s.expires>now() AND i.trashed IS NULL",
      args,
    );
    res.json({ user: req.user, items, events, shares, inbox });
  });
  api.get("/items/:id/download", downloads, async (req, res) => {
    const [item] = await q(
      "SELECT " +
        fileFields +
        " FROM drive.items i WHERE i.id=$1 AND i.trashed IS NULL AND (i.owner=$2 OR EXISTS (SELECT 1 FROM drive.shares s WHERE s.item=i.id AND s.recipient=$2 AND s.expires>now()))",
      [id(req.params.id), req.user.id],
    );
    await sendFile(res, blobs, item);
  });

  // Serialize quota and folder changes per owner, including checks and activity records.
  const edit = (req, fn) =>
    db.transaction(async (tx) => {
      const owner = req.user.id;
      const [account] = await tx(
        "SELECT quota FROM drive.accounts WHERE id=$1 FOR UPDATE",
        [owner],
      );
      let item;
      if (req.params.id) {
        [item] = await tx(
          "SELECT * FROM drive.items WHERE id=$1 AND owner=$2",
          [id(req.params.id), owner],
        );
        check(item, "Item unavailable", 404);
      }
      return fn(tx, owner, item, account.quota);
    });
  api.post(
    "/items",
    rateLimit(30, 60000, (req) => req.user.id),
    upload,
    async (req, res) => {
      const file = req.file,
        parent = req.body?.parent || null,
        item = uuid();
      const name = clean(
        file
          ? Buffer.from(file.originalname, "latin1").toString("utf8")
          : req.body?.name,
      );
      if (file)
        check(
          !/\.(exe|bat|cmd|sh|php|js|msi|scr|ps1|vbs|html?|svg)$/i.test(name),
          "This file type is not supported",
        );
      let saved = false;
      try {
        await edit(req, async (tx, owner, _, quota) => {
          await parentExists(tx, owner, parent);
          if (file) {
            check(file.size <= fileLimit, "Maximum file size is 5 MB", 413);
            await checkSpace(tx, owner, quota, file.size);
            await blobs.put(item, file.buffer);
            saved = true;
          }
          await tx(
            "INSERT INTO drive.items(id,owner,parent,name,folder,bytes,mime,checksum) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
            [
              item,
              owner,
              parent,
              name,
              !file,
              file?.size || 0,
              file?.mimetype || null,
              file ? digest(file.buffer) : null,
            ],
          );
          await req.log(tx, file ? "Uploaded" : "Created folder", name);
        });
      } catch (err) {
        if (saved) await blobs.remove(item);
        throw err;
      }
      res.status(201).json({ id: item });
    },
  );
  api.patch("/items/:id", async (req, res) => {
    const { action, value } = req.body;
    await edit(req, async (tx, owner, item) => {
      check(
        item.trashed ? action === "restore" : action !== "restore",
        "Action unavailable",
      );
      const update = (assignment, values = []) =>
        tx(
          "UPDATE drive.items SET " +
            assignment +
            ", modified=now() WHERE id=$1",
          [item.id, ...values],
        );
      switch (action) {
        case "rename":
          await update("name=$2", [clean(value)]);
          break;
        case "move":
          check(value === null || typeof value === "string", "Invalid folder");
          await parentExists(
            tx,
            owner,
            value === null ? null : id(value),
            item.id,
          );
          await update("parent=$2", [value]);
          break;
        case "favorite":
          await update("favorite=NOT favorite");
          break;
        case "trash":
          if (item.folder)
            check(
              !(
                await tx("SELECT 1 FROM drive.items WHERE parent=$1 LIMIT 1", [
                  item.id,
                ])
              ).length,
              "Move the contents and clear any deleted children first",
              409,
            );
          await tx("DELETE FROM drive.shares WHERE item=$1", [item.id]);
          await update("trashed=now()");
          break;
        case "restore":
          await update("trashed=NULL");
          break;
        default:
          check(false, "Unsupported action");
      }
      await req.log(
        tx,
        {
          rename: "Renamed",
          move: "Moved",
          favorite: item.favorite ? "Unstarred" : "Starred",
          trash: "Moved to bin",
          restore: "Restored",
        }[action],
        action === "rename" ? clean(value) : item.name,
      );
    });
    res.sendStatus(204);
  });
  api.delete("/items/:id", async (req, res) => {
    await edit(req, async (tx, owner, item) => {
      check(item.trashed, "Move to bin before deleting", 409);
      await tx("DELETE FROM drive.items WHERE id=$1", [item.id]);
      await req.log(tx, "Deleted permanently", item.name);
      if (!item.folder) await blobs.remove(item.id);
    });
    res.sendStatus(204);
  });
  api.post("/items/:id/share", async (req, res) => {
    const result = await edit(req, async (tx, owner, item) => {
      check(!item.folder && !item.trashed, "Only active files can be shared");
      const { email, days } = req.body;
      check([1, 7, 30].includes(days), "Invalid expiration");
      let recipient = null,
        token = null;
      if (email) {
        const [person] = await tx(
          "SELECT id FROM drive.accounts WHERE email=$1",
          [emailOf(email)],
        );
        check(
          person && person.id !== owner,
          "Enter another registered account",
        );
        recipient = person.id;
      } else token = secret();
      await tx("INSERT INTO drive.shares VALUES ($1,$2,$3,$4,$5)", [
        uuid(),
        item.id,
        recipient,
        token ? digest(token) : null,
        new Date(Date.now() + days * day),
      ]);
      await req.log(tx, "Shared", item.name);
      return { token };
    });
    res.status(201).json(result);
  });
  api.delete("/shares/:share", async (req, res) => {
    const [row] = await q(
      "DELETE FROM drive.shares s USING drive.items i WHERE s.id=$1 AND s.item=i.id AND i.owner=$2 RETURNING i.name",
      [id(req.params.share), req.user.id],
    );
    check(row, "Share unavailable", 404);
    await req.log(q, "Revoked sharing", row.name);
    res.sendStatus(204);
  });
  api.use((req, res) => res.sendStatus(404));
  app.use(express.static("dist"));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const code =
      error.http ||
      (error.code === "23505"
        ? 409
        : error instanceof multer.MulterError
          ? 413
          : error.status === 400
            ? 400
            : 500);
    if (code === 500) console.error(req.key, error.name, error.code);
    const message = error.http
      ? error.message
      : code === 409
        ? "Email already registered"
        : code === 413
          ? "Upload one file up to 5 MB"
          : code === 400
            ? "Check your input"
            : "Something went wrong. Reference " + req.key;
    res.status(code).json({ message });
  });
  return app;
}
