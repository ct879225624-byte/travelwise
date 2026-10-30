import { createHash } from "node:crypto";
import { cp, mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";

// Independent companion backup for .private-evidence. PostgreSQL dumps do not
// include these files. It copies immutable evidence plus a DB-reference
// manifest; strict mode fails on missing or size-mismatched referenced files.
const root = path.resolve(process.env.PRIVATE_EVIDENCE_DIR ?? ".private-evidence");
const destination = path.resolve(process.env.PRIVATE_EVIDENCE_BACKUP_DIR ?? "backups/private-evidence");
const strict = process.env.PRIVATE_EVIDENCE_BACKUP_STRICT === "1";
const maxFiles = Number(process.env.PRIVATE_EVIDENCE_MAX_FILES ?? 200);
const maxBytes = Number(process.env.PRIVATE_EVIDENCE_MAX_BYTES ?? 200 * 4 * 1024 * 1024);
const stamp = new Date().toISOString().replaceAll(":", "").replaceAll(".", "");
const target = path.join(destination, stamp);

function safeRelative(value) {
  const normalized = value.replaceAll("\\", "/");
  if (normalized.startsWith("/") || normalized.split("/").some((part) => part === ".." || part === "")) throw new Error("Evidence path escapes the private root");
  return normalized;
}
async function walk(current, relative = "") {
  const entries = await readdir(current, { withFileTypes: true }); const files = [];
  for (const entry of entries) {
    const childRelative = safeRelative(path.posix.join(relative.replaceAll("\\", "/"), entry.name)); const child = path.join(current, entry.name);
    if (entry.isDirectory()) files.push(...await walk(child, childRelative));
    else if (entry.isFile()) files.push({ relative: childRelative, absolute: child });
  }
  return files;
}
async function digest(file) { const bytes = await readFile(file.absolute); return { sha256: createHash("sha256").update(bytes).digest("hex"), size: bytes.byteLength }; }

if (root === destination || destination.startsWith(`${root}${path.sep}`)) throw new Error("Backup destination must be outside the source directory");
if (!(await stat(root).catch(() => null))) throw new Error("Private evidence directory does not exist");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required to verify database references");

const files = await walk(root); const entries = await Promise.all(files.map(async (file) => ({ ...file, ...(await digest(file)) })));
const totalBytes = entries.reduce((sum, entry) => sum + entry.size, 0);
if (entries.length > maxFiles || totalBytes > maxBytes) throw new Error(`Private evidence quota exceeded: ${entries.length} files / ${totalBytes} bytes`);

const sql = postgres(process.env.DATABASE_URL, { max: 1, connect_timeout: 5, connection: { timezone: "UTC" } });
let refs;
try { refs = await sql`select id, owner_id, evidence_path, evidence_mime, evidence_size from booking_quotes where evidence_path is not null order by id`; }
finally { await sql.end(); }
const byPath = new Map(entries.map((entry) => [entry.relative, entry]));
const missing = []; const mismatched = [];
for (const ref of refs) {
  const rawPath = ref.evidence_path.replaceAll("\\", "/"); const relative = safeRelative(rawPath.startsWith(".private-evidence/") ? rawPath.slice(".private-evidence/".length) : rawPath); const file = byPath.get(relative);
  if (!file) missing.push({ id: ref.id, path: relative });
  else if (Number(ref.evidence_size) !== file.size) mismatched.push({ id: ref.id, path: relative, dbSize: Number(ref.evidence_size), fileSize: file.size });
}
const referenced = new Set(refs.map((ref) => { const rawPath = ref.evidence_path.replaceAll("\\", "/"); return safeRelative(rawPath.startsWith(".private-evidence/") ? rawPath.slice(".private-evidence/".length) : rawPath); })); const orphaned = entries.filter((entry) => !referenced.has(entry.relative)).map((entry) => entry.relative);

await mkdir(target, { recursive: true });
for (const entry of entries) { const destinationFile = path.join(target, entry.relative); await mkdir(path.dirname(destinationFile), { recursive: true }); await cp(entry.absolute, destinationFile, { errorOnExist: true }); }
const manifest = { createdAt: new Date().toISOString(), sourceRoot: root, targetRoot: target, gitSha: process.env.GIT_SHA ?? null, fileCount: entries.length, totalBytes, databaseReferenceCount: refs.length, missing, mismatched, orphaned, files: entries.map(({ relative, size, sha256 }) => ({ relative, size, sha256 })) };
await writeFile(path.join(target, "MANIFEST.json"), `${JSON.stringify(manifest, null, 2)}\n`, { flag: "wx" });
console.log(JSON.stringify({ target, fileCount: entries.length, totalBytes, databaseReferenceCount: refs.length, missing: missing.length, mismatched: mismatched.length, orphaned: orphaned.length, strict }));
if (strict && (missing.length || mismatched.length)) process.exitCode = 1;
