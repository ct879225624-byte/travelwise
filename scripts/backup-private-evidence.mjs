import { createHash } from "node:crypto";
import { chmod, cp, lstat, mkdir, readdir, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import postgres from "postgres";

const LOGICAL_ROOT = ".private-evidence";
const LOCK_NAME = "travelwise.private_evidence_backup";
const production = process.env.NODE_ENV === "production";
const consistent = production || process.env.PRIVATE_EVIDENCE_CONSISTENT_BACKUP === "1";
const strict = production || process.env.PRIVATE_EVIDENCE_BACKUP_STRICT === "1";
const maxFiles = Number(process.env.PRIVATE_EVIDENCE_MAX_FILES ?? 200);
const maxBytes = Number(process.env.PRIVATE_EVIDENCE_MAX_BYTES ?? 200 * 4 * 1024 * 1024);
const keep = Number(process.env.PRIVATE_EVIDENCE_BACKUP_KEEP ?? 14);
const stamp = new Date().toISOString().replaceAll(":", "").replaceAll(".", "");

function inside(parent, child) {
  const relative = path.relative(parent, child);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
}

function evidenceRoot() {
  const configured = process.env.TRAVELWISE_PRIVATE_EVIDENCE_DIR?.trim();
  if (!configured && production) throw new Error("TRAVELWISE_PRIVATE_EVIDENCE_DIR is required in production.");
  if (configured && !path.isAbsolute(configured)) throw new Error("TRAVELWISE_PRIVATE_EVIDENCE_DIR must be absolute.");
  const root = path.resolve(configured ?? path.join(process.cwd(), LOGICAL_ROOT));
  if (production && inside(path.resolve(process.cwd()), root)) throw new Error("Private evidence root must be outside the release directory.");
  return root;
}

async function secureRoot(root) {
  await mkdir(root, { recursive: true, mode: 0o700 });
  const metadata = await lstat(root);
  if (!metadata.isDirectory() || metadata.isSymbolicLink()) throw new Error("Private evidence root must be a real directory.");
  await chmod(root, 0o700);
  const canonical = await realpath(root);
  if (canonical !== path.resolve(root)) throw new Error("Private evidence root cannot resolve through a symbolic link.");
  return canonical;
}

function safeRelative(value) {
  const normalized = value.replaceAll("\\", "/");
  if (normalized.startsWith("/") || normalized.split("/").some((part) => part === ".." || part === "")) throw new Error("Evidence path escapes the private root.");
  return normalized;
}

async function walk(current, relative = "") {
  const entries = await readdir(current, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const childRelative = safeRelative(path.posix.join(relative.replaceAll("\\", "/"), entry.name));
    if (entry.isSymbolicLink()) throw new Error("Private evidence contains a symbolic link.");
    const child = path.join(current, entry.name);
    if (entry.isDirectory()) files.push(...await walk(child, childRelative));
    else if (entry.isFile()) {
      if (entry.name.endsWith(".uploading")) throw new Error("An incomplete evidence upload is present.");
      const metadata = await lstat(child);
      if (metadata.isSymbolicLink() || !metadata.isFile()) throw new Error("Private evidence file is invalid.");
      files.push({ relative: childRelative, absolute: child });
    }
  }
  return files;
}

async function digest(file) {
  const bytes = await readFile(file.absolute);
  return { sha256: createHash("sha256").update(bytes).digest("hex"), size: bytes.byteLength };
}

function databaseEnv(value) {
  const url = new URL(value);
  if (!["postgres:", "postgresql:"].includes(url.protocol)) throw new Error("DATABASE_URL must be PostgreSQL.");
  const env = {
    ...process.env,
    PGHOST: url.hostname,
    PGPORT: url.port || "5432",
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
  };
  const sslMode = url.searchParams.get("sslmode");
  if (sslMode) env.PGSSLMODE = sslMode;
  return env;
}

function pgTool(name) {
  const executable = process.platform === "win32" ? `${name}.exe` : name;
  return process.env.PG_BIN ? path.join(process.env.PG_BIN, executable) : executable;
}

function createDatabaseDump(file, databaseUrl) {
  try {
    execFileSync(pgTool("pg_dump"), ["--format=custom", "--no-acl", "--file", file], { env: databaseEnv(databaseUrl), stdio: ["ignore", "ignore", "pipe"] });
  } catch {
    throw new Error("PostgreSQL dump failed; no consistent backup was recorded.");
  }
}

function createDatabaseList(dumpFile, listFile, databaseUrl) {
  try {
    const listing = execFileSync(pgTool("pg_restore"), ["--list", dumpFile], { env: databaseEnv(databaseUrl), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    return writeFile(listFile, listing, { flag: "wx", mode: 0o600 });
  } catch {
    throw new Error("PostgreSQL archive listing failed; no consistent backup was recorded.");
  }
}

async function prune(destination) {
  if (!Number.isInteger(keep) || keep < 1) throw new Error("PRIVATE_EVIDENCE_BACKUP_KEEP must be a positive integer.");
  const entries = await readdir(destination, { withFileTypes: true }).catch(() => []);
  const backups = entries.filter((entry) => entry.isDirectory() && /^\d{4}-\d{2}-\d{2}T/.test(entry.name)).sort((a, b) => b.name.localeCompare(a.name));
  for (const entry of backups.slice(keep)) await rm(path.join(destination, entry.name), { recursive: true, force: true });
}

async function run() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required to verify database references.");
  if (!Number.isInteger(maxFiles) || maxFiles < 1 || !Number.isInteger(maxBytes) || maxBytes < 1) throw new Error("Private evidence quota is invalid.");
  const root = await secureRoot(evidenceRoot());
  const destination = path.resolve(process.env.PRIVATE_EVIDENCE_BACKUP_DIR ?? "backups/private-evidence");
  if (root === destination || inside(root, destination)) throw new Error("Backup destination must be outside the source directory.");
  await mkdir(destination, { recursive: true, mode: 0o700 });
  const target = path.join(destination, stamp);
  await mkdir(target, { recursive: true, mode: 0o700 });
  const sql = postgres(process.env.DATABASE_URL, { max: 1, connect_timeout: 5, connection: { timezone: "UTC" } });
  try {
    await sql`select pg_advisory_lock(hashtext(${LOCK_NAME}))`;
    const files = await walk(root);
    const entries = await Promise.all(files.map(async (file) => ({ ...file, ...(await digest(file)) })));
    const totalBytes = entries.reduce((sum, entry) => sum + entry.size, 0);
    if (entries.length > maxFiles || totalBytes > maxBytes) throw new Error(`Private evidence quota exceeded: ${entries.length} files / ${totalBytes} bytes.`);
    const refs = await sql`select id, owner_id, evidence_path, evidence_mime, evidence_size from booking_quotes where evidence_path is not null order by id`;
    const byPath = new Map(entries.map((entry) => [entry.relative, entry]));
    const missing = [];
    const mismatched = [];
    for (const ref of refs) {
      const rawPath = ref.evidence_path.replaceAll("\\", "/");
      const relative = safeRelative(rawPath.startsWith(`${LOGICAL_ROOT}/`) ? rawPath.slice(`${LOGICAL_ROOT}/`.length) : rawPath);
      const file = byPath.get(relative);
      if (!file) missing.push({ id: ref.id, path: relative });
      else if (Number(ref.evidence_size) !== file.size) mismatched.push({ id: ref.id, path: relative, dbSize: Number(ref.evidence_size), fileSize: file.size });
    }
    if (strict && (missing.length || mismatched.length)) throw new Error(`Evidence references failed: missing=${missing.length} mismatched=${mismatched.length}.`);
    const referenced = new Set(refs.map((ref) => {
      const rawPath = ref.evidence_path.replaceAll("\\", "/");
      return safeRelative(rawPath.startsWith(`${LOGICAL_ROOT}/`) ? rawPath.slice(`${LOGICAL_ROOT}/`.length) : rawPath);
    }));
    const orphaned = entries.filter((entry) => !referenced.has(entry.relative)).map((entry) => entry.relative);
    const database = consistent ? { file: `travelwise-${stamp}.dump`, path: path.join(target, `travelwise-${stamp}.dump`), listFile: `travelwise-${stamp}.dump.list`, listPath: path.join(target, `travelwise-${stamp}.dump.list`) } : null;
    if (database) {
      createDatabaseDump(database.path, process.env.DATABASE_URL);
      await createDatabaseList(database.path, database.listPath, process.env.DATABASE_URL);
    }
    for (const entry of entries) {
      const destinationFile = path.join(target, entry.relative);
      await mkdir(path.dirname(destinationFile), { recursive: true, mode: 0o700 });
      await cp(entry.absolute, destinationFile, { errorOnExist: true });
      await chmod(destinationFile, 0o600);
    }
    const databaseWithDigest = database ? { file: database.file, listFile: database.listFile, size: (await stat(database.path)).size, sha256: createHash("sha256").update(await readFile(database.path)).digest("hex") } : null;
    const manifest = {
      status: "PASS",
      backupId: stamp,
      createdAt: new Date().toISOString(),
      consistency: consistent ? "postgres-advisory-lock+pg_dump+file-snapshot" : "file-snapshot-only",
      sourceRoot: root,
      targetRoot: target,
      gitSha: process.env.GIT_SHA ?? null,
      fileCount: entries.length,
      totalBytes,
      databaseReferenceCount: refs.length,
      missing,
      mismatched,
      orphaned,
      database: databaseWithDigest,
      files: entries.map(({ relative, size, sha256 }) => ({ relative, size, sha256 })),
    };
    await writeFile(path.join(target, "MANIFEST.json"), `${JSON.stringify(manifest, null, 2)}\n`, { flag: "wx", mode: 0o600 });
    await prune(destination);
    console.log(JSON.stringify({ status: "PASS", target, backupId: stamp, consistent, fileCount: entries.length, totalBytes, databaseReferenceCount: refs.length, databaseSha256: databaseWithDigest?.sha256 ?? null, missing: missing.length, mismatched: mismatched.length, orphaned: orphaned.length }));
  } catch (error) {
    await rm(target, { recursive: true, force: true });
    throw error;
  } finally {
    await sql`select pg_advisory_unlock(hashtext(${LOCK_NAME}))`.catch(() => undefined);
    await sql.end();
  }
}

try { await run(); }
catch (error) {
  console.error(error instanceof Error ? error.message : "Consistent private evidence backup failed.");
  process.exitCode = 1;
}
