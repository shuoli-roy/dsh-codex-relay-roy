import assert from "node:assert/strict";
import { link, mkdir, mkdtemp, realpath, rm, symlink, truncate, utimes, writeFile } from "node:fs/promises";
import { basename, dirname, join, parse } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { resolveMediaFile, saveMediaImage } from "../media-path.mjs";

const windows = process.platform === "win32";
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const bytes = Buffer.from(png, "base64");
const view = path => ({ type: "imageView", path });
const generation = (savedPath, result = png) => ({ type: "imageGeneration", id: "g1", savedPath, result });
const inline = (data = png, mimeType = "image/png") => ({ type: "mcpImage", id: "tool", contentIndex: 1, data, mimeType });
const store = {
  async saveImage({ data, name, mediaType }) {
    assert.deepEqual(data, bytes);
    return { attachmentId: "example-ref", name, mediaType, width: 1, height: 1, bytes: data.length };
  },
};

async function fixture(t) {
  // Keep every temporary workspace, link, and simulated home in the offline copy.
  const parent = await realpath(dirname(fileURLToPath(import.meta.url)));
  const root = await mkdtemp(join(parent, "media-path-fixture-"));
  t.after(async () => {
    assert.equal(dirname(root), parent);
    assert.match(basename(root), /^media-path-fixture-[a-zA-Z0-9]{6}$/);
    assert.equal(await realpath(root), root);
    await rm(root, { recursive: true, force: true });
  });
  const cwd = join(root, "工作 目录");
  const codexHome = join(root, ".codex");
  const context = { cwd, codexHome, threadId: "thread1", turnId: "turn2", startedAt: Date.now() - 1000 };
  const write = async (path, content = bytes) => {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content);
    return path;
  };
  const image = await write(join(cwd, "图.png"));
  return { root, context, cwd, codexHome, image, write };
}

test("native workspace files and images: relative, absolute, metadata and callback", async t => {
  const { context, image, cwd, write } = await fixture(t);
  const expected = { path: image, name: "图.png", bytes: bytes.length };
  assert.deepEqual(await resolveMediaFile("./图.png", context), expected);
  assert.deepEqual(await resolveMediaFile(image, context, { image: true }), expected);
  const resolved = [];
  const ref = await saveMediaImage(view("图.png"), { ...context, onResolved: file => resolved.push(file) }, store);
  assert.deepEqual(resolved, [expected]);
  assert.equal(ref.name, expected.name);
  assert.equal(ref.mediaType, "image/png");
  const doc = await write(join(cwd, "report.csv"), "xyz");
  assert.deepEqual(await resolveMediaFile("report.csv", context), { path: doc, name: "report.csv", bytes: 3 });
  await assert.rejects(saveMediaImage(view(doc), context, store), { code: "UNSUPPORTED" });
  await assert.rejects(resolveMediaFile("missing.png", context), { code: "MISSING" });
});

test("Electron regression: selected WSL /mnt/d, either UNC alias and drive all read the native file", { skip: !windows }, async t => {
  const { context, image, cwd } = await fixture(t);
  const mount = path => `/mnt/${path[0].toLowerCase()}${path.slice(2).replaceAll("\\", "/")}`;
  const unc = path => `\\\\wsl.localhost\\Fixture Linux${mount(path).replaceAll("/", "\\")}`;
  const variants = path => [path, path[0].toLowerCase() + path.slice(1), mount(path), unc(path), unc(path).replace("wsl.localhost", "wsl$")];
  for (const base of variants(cwd)) {
    const ctx = { ...context, cwd: base, distribution: "Fixture Linux" };
    for (const target of [...variants(image), "图.png"]) {
      assert.equal((await resolveMediaFile(target, ctx)).path, image);
    }
    assert.equal((await saveMediaImage(view(mount(image)), ctx, store)).attachmentId, "example-ref");
    await assert.rejects(resolveMediaFile(unc(image).replace("Fixture Linux", "Other"), ctx), { code: "OUTSIDE" });
    await assert.rejects(resolveMediaFile("/home/someone/private.txt", ctx), { code: "OUTSIDE" });
  }
});

test("reject network/device aliases, ADS, control bytes, sensitive files and drive-wide grants before probing", async t => {
  const { context, cwd, image, write, root } = await fixture(t);
  const sibling = await write(join(root, "工作 目录2", "outside.png"));
  for (const target of [sibling, "../outside", "C:relative", "\\rooted", "C:/Windows/system32/config/SAM", "CON.txt", "LPT1", "file:stream", "file:///tmp/photo.png", "https://example.invalid/p", "//remote/share/x", "\\\\.\\pipe\\test", "\\\\?\\C:\\test", "\\\\wsl$\\Ubuntu\\file", "a. ", "\0", "\r", "a\u202epng", ".env", ".env.local", ".git/config", ".ssh/id_rsa", "auth.json", "credentials.json", "secret.pem", "app.asar/file"]) {
    await assert.rejects(resolveMediaFile(target, context), error => ["OUTSIDE", "INVALID_PATH"].includes(error.code), target);
  }
  await assert.rejects(resolveMediaFile(image, { ...context, cwd: parse(cwd).root }), { code: "OUTSIDE" });
  await assert.rejects(resolveMediaFile(cwd, context), { code: "OUTSIDE" });
  await assert.rejects(resolveMediaFile(image, { ...context, distribution: "Bad/Dist" }), { code: "INVALID_PATH" });
});

test("reject symlink/junction ancestors, symlink workspace roots and hardlinks", async t => {
  const { root, cwd, context, write } = await fixture(t);
  const outside = await write(join(root, "outside", "image.png"));
  const alias = join(cwd, "alias");
  await symlink(dirname(outside), alias, windows ? "junction" : "dir");
  await assert.rejects(resolveMediaFile("alias/image.png", context), { code: "OUTSIDE" });
  await assert.rejects(saveMediaImage(view("image.png"), { ...context, cwd: alias }, store), { code: "OUTSIDE" });
  await link(outside, join(cwd, "linked.png"));
  await assert.rejects(resolveMediaFile("linked.png", context), { code: "OUTSIDE" });
});

test("only generated images and this thread's dated visualizations may escape the workspace", async t => {
  const { context, root, codexHome, write } = await fixture(t);
  const generated = await write(join(codexHome, "generated_images", "thread1", "gen.png"));
  const chart = await write(join(codexHome, "visualizations", "2026", "12", "21", "thread1", "chart.png"));
  const flat = await write(join(codexHome, "generated_images", "legacy.png"));
  const dated = await write(join(codexHome, "generated_images", "2026-12-21", "thread1", "recent.png"));
  for (const path of [generated, flat, dated, chart]) {
    const ref = await saveMediaImage(view(path), { ...context, historical: true }, store);
    assert.equal(ref.name, basename(path));
    await assert.rejects(resolveMediaFile(path, context), { code: "OUTSIDE" });
    await assert.rejects(resolveMediaFile(path, { ...context, cwd: root }), { code: "OUTSIDE" });
  }
  for (const path of [generated.replace("thread1", "thread2"), dated.replace("thread1", "thread10"),
    chart.replace("thread1", "thread10"), chart.replace("12", "13"), chart.replace("thread1", "guest/thread1"),
    join(codexHome, "sessions", "a.png"), join(root, "generated_images", "gen.png")]) {
    await assert.rejects(resolveMediaFile(path, context, { image: true }), { code: "OUTSIDE" });
  }
  await assert.rejects(saveMediaImage(view(chart), { ...context, threadId: "thread2", cwd: root }, store), { code: "OUTSIDE" });
});

test("real user-owned temp raster: live only, fresh, no document grant, no impersonation or nested scans", async t => {
  const { root, context, write } = await fixture(t);
  const temp = join(root, "tmp");
  const key = windows ? "TEMP" : "TMPDIR";
  const original = process.env[key];
  process.env[key] = temp;
  t.after(() => { if (original === undefined) delete process.env[key]; else process.env[key] = original; });
  const path = await write(join(temp, "chart.png"));
  const callbacks = [];
  context.onResolved = file => callbacks.push(file.path);
  assert.equal((await saveMediaImage(view(path), context, store)).name, "chart.png");
  await assert.rejects(saveMediaImage({ ...view(path), fromLink: true }, context, store), { code: "OUTSIDE" });
  const privatePath = await write(join(temp, "dsh-thread1-turn2", "private.png"));
  assert.equal((await saveMediaImage({ ...view(privatePath), fromLink: true }, context, store)).name, "private.png");
  assert.deepEqual(callbacks, []);
  await assert.rejects(resolveMediaFile(path, context), { code: "OUTSIDE" });
  for (const extra of [{ historical: true }, { startedAt: 0 }, { startedAt: undefined }, { startedAt: Date.now() + 5000 }]) {
    await assert.rejects(saveMediaImage(view(path), { ...context, ...extra }, store), { code: "OUTSIDE" });
  }
  for (const bad of ["other/a.png", "dsh-thread10-turn2/a.png", "dsh-thread1-turn20-shot.png", "plain.txt", ".hidden.png"]) {
    await assert.rejects(resolveMediaFile(join(temp, bad), context, { image: true }), { code: "OUTSIDE" });
  }
  await utimes(path, new Date(1000), new Date(1000));
  await assert.rejects(saveMediaImage(view(path), context, store), { code: "OUTSIDE" });
});

test("generated savedPath takes priority; missing, refused and invalid files fall back to verified inline data", async t => {
  const { context, image, write, cwd } = await fixture(t);
  const resolved = [];
  context.onResolved = file => resolved.push(file.path);
  assert.equal((await saveMediaImage(generation(image, "invalid"), context, store)).name, basename(image));
  const broken = await write(join(cwd, "bad.png"), "not an image");
  for (const path of ["missing.png", "../outside.png", "https://example.invalid/image.png", broken, undefined]) {
    assert.equal((await saveMediaImage(generation(path), context, store)).name, "codex-g1.png");
  }
  assert.deepEqual(resolved, [image]);
  assert.equal((await saveMediaImage(generation(null, `data:image/png;base64,${png}`), context, store)).mediaType, "image/png");
  await assert.rejects(saveMediaImage(generation(null, `data:image/gif;base64,${png}`), context, store), { code: "INVALID_DATA" });
});

test("strict size and MIME checks before admission; no provider detail leaks", async t => {
  const { context, image } = await fixture(t);
  const tiny = { ...store, imageLimits: { maxImageBytes: bytes.length - 1 } };
  for (const item of [inline(), generation(null), view(image)]) {
    await assert.rejects(saveMediaImage(item, context, tiny), { code: "TOO_LARGE" });
  }
  await truncate(image, 25 * 1024 * 1024 + 1);
  await assert.rejects(resolveMediaFile(image, context, { image: true }), { code: "TOO_LARGE" });
  await assert.rejects(saveMediaImage(view(image), context, store), { code: "TOO_LARGE" });
  for (const data of ["", "A", "AA==;", "AA===", "AB==", "==", "\r\n", `${png}!`, "https://example.invalid"]) {
    await assert.rejects(saveMediaImage(inline(data), context, store), { code: "INVALID_DATA" });
  }
  await assert.rejects(saveMediaImage(inline(png, "image/jpeg"), context, store), { code: "INVALID_DATA" });
  await assert.rejects(saveMediaImage(inline(png, "image/svg+xml"), context, store), { code: "UNSUPPORTED" });
  await assert.rejects(saveMediaImage(inline(), context, { async saveImage() { throw new Error("sensitive provider text"); } }),
    error => error.code === "REJECTED" && !error.message.includes("sensitive"));
  assert.equal((await saveMediaImage(inline(), context, store)).name, "codex-mcp-tool-2.png");
});

test("parallel imports are bounded, independent and release slots on storage rejection", async () => {
  let active = 0, peak = 0;
  const slowStore = {
    async saveImage(input) {
      peak = Math.max(peak, ++active);
      await new Promise(resolve => setImmediate(resolve));
      active--;
      if (input.name.includes("fail")) throw Error("refused");
      return store.saveImage(input);
    },
  };
  const batch = Array.from({ length: 16 }, (_, i) => saveMediaImage({ ...inline(), id: i % 2 ? "fail" : `entry${i}` }, {}, slowStore));
  const results = await Promise.allSettled(batch);
  assert.equal(peak, 3);
  for (const [i, result] of results.entries()) {
    if (i % 2) assert.equal(result.reason.code, "REJECTED");
    else assert.equal(result.value.name, `codex-mcp-entry${i}-2.png`);
  }
});
