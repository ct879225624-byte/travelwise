import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";

// Prepare only an isolated standalone copy, before starting that server.
// Usage: node scripts/verify-security-images.mjs prepare|verify /absolute/release http://127.0.0.1:3311
const [mode, release, baseURL] = process.argv.slice(2);
if (!["prepare", "verify"].includes(mode) || !release || !isAbsolute(release) || !existsSync(join(release, "server.js"))) throw new Error("An absolute isolated standalone directory is required.");
const target = new URL(baseURL);
if (!["http:", "https:"].includes(target.protocol) || !["127.0.0.1", "localhost", "[::1]"].includes(target.hostname)) throw new Error("Only a local acceptance server is allowed.");
const require = createRequire(join(release, "server.js"));
const sharp = require("sharp");
const formats = ["png", "jpeg", "webp", "avif"];
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="green"/></svg>';
const filename = format => `travelwise-security-fixture.${format}`;
const files = [...formats, "svg"].map(format => join(release, "public", filename(format)));

if (mode === "prepare") {
  if (files.some(existsSync)) throw new Error("Security fixtures already exist; inspect the isolated copy before reusing.");
  mkdirSync(join(release, "public"), { recursive: true });
  for (const format of formats) await sharp(Buffer.from(svg)).toFormat(format).toFile(join(release, "public", filename(format)));
  writeFileSync(files.at(-1), svg);
  console.log("Security image fixtures prepared. Start the isolated standalone server, then run verify.");
} else {
  if (!files.every(existsSync)) throw new Error("Prepare security fixtures before starting the acceptance server.");
  const results = [];
  const optimize = async source => {
    const url = new URL("/_next/image", target);
    url.search = new URLSearchParams({ url: source, w: "64", q: "75" }).toString();
    return fetch(url, { signal: AbortSignal.timeout(10000) });
  };
  try {
    for (const format of formats) {
      const metadata = await sharp(join(release, "public", filename(format))).metadata();
      assert.equal(metadata.format, format === "avif" ? "heif" : format);
      if (format === "avif") assert.equal(metadata.compression, "av1");
      const response = await optimize(`/${filename(format)}`);
      assert.equal(response.status, 200);
      assert.match(response.headers.get("content-type"), /^image\//);
      assert.equal(response.headers.get("x-content-type-options"), "nosniff");
      assert.ok((await response.arrayBuffer()).byteLength > 0);
      results.push({ format, nativeCodec: "PASS", optimizer: "PASS" });
    }
    assert.equal((await optimize(`/${filename("svg")}`)).status, 400);
    assert.equal((await optimize("http://127.0.0.1:5558/")).status, 400);
    console.log(JSON.stringify({ platform: process.platform, arch: process.arch, node: process.version, sharp: sharp.versions.sharp, nativeVersions: sharp.versions, results, svgOptimizationDenied: true, unapprovedRemoteImageDenied: true }, null, 2));
  } finally { for (const file of files) unlinkSync(file); }
}
