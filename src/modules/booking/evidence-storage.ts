import "server-only";
import { constants } from "node:fs";
import { chmod, lstat, mkdir, open, realpath, rename, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import postgres from "postgres";
import { requireDatabaseUrl } from "@/shared/env";

export const PRIVATE_EVIDENCE_LOGICAL_ROOT = ".private-evidence";
export const PRIVATE_EVIDENCE_LOCK_NAME = "travelwise.private_evidence_backup";
const ownerPattern = /^[0-9a-f-]{36}$/i;
const filenamePattern = /^[0-9a-f-]{36}\.(png|jpg|webp|gif)$/i;

function inside(parent: string, child: string) {
  const relative = path.relative(parent, child);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
}

export function privateEvidenceDirectory(input: NodeJS.ProcessEnv = process.env) {
  const configured = input.TRAVELWISE_PRIVATE_EVIDENCE_DIR?.trim();
  if (!configured && input.NODE_ENV === "production") throw new Error("TRAVELWISE_PRIVATE_EVIDENCE_DIR is required in production.");
  if (configured && !path.isAbsolute(configured)) throw new Error("TRAVELWISE_PRIVATE_EVIDENCE_DIR must be an absolute path.");
  const root = path.resolve(/* turbopackIgnore: true */ configured ?? path.join(process.cwd(), PRIVATE_EVIDENCE_LOGICAL_ROOT));
  const cwd = path.resolve(/* turbopackIgnore: true */ process.cwd());
  if (input.NODE_ENV === "production" && inside(cwd, root)) throw new Error("Private evidence storage must be outside the application release directory.");
  return root;
}

async function secureDirectory(root: string, label: string) {
  await mkdir(root, { recursive: true, mode: 0o700 });
  const metadata = await lstat(root);
  if (!metadata.isDirectory() || metadata.isSymbolicLink()) throw new Error(`${label} must be a real directory.`);
  await chmod(root, 0o700);
  const canonical = await realpath(root);
  if (canonical !== path.resolve(root)) throw new Error(`${label} cannot resolve through a symbolic link.`);
  return canonical;
}

async function ownerDirectory(ownerId: string) {
  if (!ownerPattern.test(ownerId)) throw new Error("Invalid private evidence owner.");
  const root = await secureDirectory(privateEvidenceDirectory(), "Private evidence root");
  const ownerPath = path.join(root, ownerId);
  await mkdir(ownerPath, { recursive: true, mode: 0o700 });
  const canonical = await secureDirectory(ownerPath, "Private evidence owner directory");
  if (canonical !== path.join(root, ownerId) || !inside(root, canonical)) throw new Error("Private evidence owner path escaped its root.");
  return { root, ownerPath: canonical };
}

export function normalizeEvidencePath(ownerId: string, value: string) {
  if (!ownerPattern.test(ownerId)) throw new Error("Invalid private evidence owner.");
  const normalized = value.replaceAll("\\", "/");
  const prefix = `${PRIVATE_EVIDENCE_LOGICAL_ROOT}/${ownerId}/`;
  const filename = normalized.startsWith(prefix) ? normalized.slice(prefix.length) : "";
  if (!filenamePattern.test(filename)) throw new Error("私有截图证据路径无效");
  return { logicalPath: `${prefix}${filename}`, filename };
}

export async function writeEvidenceFile(ownerId: string, logicalPath: string, bytes: Uint8Array) {
  const { ownerPath } = await ownerDirectory(ownerId);
  const { logicalPath: normalized, filename } = normalizeEvidencePath(ownerId, logicalPath);
  const finalPath = path.join(ownerPath, filename);
  if (!inside(ownerPath, finalPath)) throw new Error("Private evidence path escaped its owner directory.");
  const temporaryPath = path.join(ownerPath, `.${filename}.${randomUUID()}.uploading`);
  let handle: Awaited<ReturnType<typeof open>> | undefined;
  try {
    const noFollow = (constants as typeof constants & { O_NOFOLLOW?: number }).O_NOFOLLOW ?? 0;
    handle = await open(temporaryPath, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | noFollow, 0o600);
    await handle.writeFile(bytes);
    await handle.sync();
    await handle.close();
    handle = undefined;
    await rename(temporaryPath, finalPath);
    await chmod(finalPath, 0o600);
    return { path: normalized, size: bytes.byteLength };
  } finally {
    if (handle) await handle.close().catch(() => undefined);
    await unlink(temporaryPath).catch(() => undefined);
  }
}

export async function readEvidenceFile(ownerId: string, logicalPath: string) {
  const { ownerPath } = await ownerDirectory(ownerId);
  const { filename } = normalizeEvidencePath(ownerId, logicalPath);
  const filePath = path.join(ownerPath, filename);
  if (!inside(ownerPath, filePath)) throw new Error("Private evidence path escaped its owner directory.");
  const metadata = await lstat(filePath);
  if (!metadata.isFile() || metadata.isSymbolicLink()) throw new Error("Private evidence file is invalid.");
  const noFollow = (constants as typeof constants & { O_NOFOLLOW?: number }).O_NOFOLLOW ?? 0;
  const handle = await open(filePath, constants.O_RDONLY | noFollow);
  try { return await handle.readFile(); } finally { await handle.close(); }
}

export async function statEvidenceFile(ownerId: string, logicalPath: string) {
  const { ownerPath } = await ownerDirectory(ownerId);
  const { filename } = normalizeEvidencePath(ownerId, logicalPath);
  const filePath = path.join(ownerPath, filename);
  if (!inside(ownerPath, filePath)) throw new Error("Private evidence path escaped its owner directory.");
  const metadata = await lstat(filePath);
  if (!metadata.isFile() || metadata.isSymbolicLink()) throw new Error("Private evidence file is invalid.");
  return metadata;
}

export async function removeEvidenceFile(ownerId: string, logicalPath: string) {
  const { ownerPath } = await ownerDirectory(ownerId);
  const { filename } = normalizeEvidencePath(ownerId, logicalPath);
  const filePath = path.join(ownerPath, filename);
  if (!inside(ownerPath, filePath)) throw new Error("Private evidence path escaped its owner directory.");
  const metadata = await lstat(filePath).catch((error) => {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  });
  if (!metadata) return;
  if (!metadata.isFile() || metadata.isSymbolicLink()) throw new Error("Private evidence file is invalid.");
  await unlink(filePath);
}

export async function withEvidenceBackupLock<T>(callback: () => Promise<T>) {
  const client = postgres(requireDatabaseUrl(), { max: 1, connect_timeout: 5, connection: { timezone: "UTC" } });
  try {
    await client`select pg_advisory_lock(hashtext(${PRIVATE_EVIDENCE_LOCK_NAME}))`;
    return await callback();
  } finally {
    await client`select pg_advisory_unlock(hashtext(${PRIVATE_EVIDENCE_LOCK_NAME}))`.catch(() => undefined);
    await client.end();
  }
}
