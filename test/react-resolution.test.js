import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

test("a legacy Frontend install cannot supply a second React runtime", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "mini-drive-resolution-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const frontend = join(root, "Frontend");
  // Simulate the two node_modules folders left by switching from v1.
  for (const dir of [root, frontend]) {
    for (const name of ["react", "react-dom"]) {
      const pkg = join(dir, "node_modules", name);
      await mkdir(pkg, { recursive: true });
      await writeFile(
        join(pkg, "package.json"),
        JSON.stringify({ name, type: "module", main: "index.js" }),
      );
      for (const entry of name === "react"
        ? ["index", "jsx-runtime"]
        : ["client"]) {
        await writeFile(
          join(pkg, entry + ".js"),
          'export default "' + (dir === root ? "root" : "nested") + '";',
        );
      }
    }
  }
  const input = join(frontend, "entry.js");
  await writeFile(
    input,
    `
    import react from "react";
    import jsx from "react/jsx-runtime";
    import dom from "react-dom/client";
    console.log(react, jsx, dom);
  `,
  );
  const { output } = await build({
    root,
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    logLevel: "silent",
    build: { write: false, minify: false, rollupOptions: { input } },
  });
  const entry = output.find((item) => item.isEntry);
  assert.match(entry.code, /"root"/);
  assert.doesNotMatch(entry.code, /"nested"/);
});
