import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextRequest } from "next/server";
import { getBookingPlan } from "@/modules/booking/service";
import { requireOwner } from "@/modules/personal/auth";
import { apiError, ownerApi, privateJson } from "../../../_shared";

const allowed: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
function u32(bytes: Uint8Array, offset: number) { return bytes[offset] * 0x1000000 + bytes[offset + 1] * 0x10000 + bytes[offset + 2] * 0x100 + bytes[offset + 3]; }
function contentMatches(type: string, bytes: Uint8Array) {
  if (type === "image/png") return bytes.length >= 24 && pngSignature.every((value, index) => bytes[index] === value) && new TextDecoder().decode(bytes.slice(12, 16)) === "IHDR" && u32(bytes, 16) > 0 && u32(bytes, 20) > 0;
  if (type === "image/jpeg") return bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff && bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9;
  if (type === "image/gif") return bytes.length >= 10 && (new TextDecoder().decode(bytes.slice(0, 6)) === "GIF89a" || new TextDecoder().decode(bytes.slice(0, 6)) === "GIF87a") && bytes[6] + bytes[7] * 256 > 0 && bytes[8] + bytes[9] * 256 > 0;
  return bytes.length >= 16 && new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" && new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP" && ["VP8 ", "VP8L", "VP8X"].includes(new TextDecoder().decode(bytes.slice(12, 16)));
}
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ownerApi(request, true); const owner = await requireOwner(); const { id } = await params; await getBookingPlan(id);
    const form = await request.formData(); const item = form.get("file");
    if (!(item instanceof File)) return privateJson({ error: "请选择截图文件" }, { status: 400 });
    const ext = allowed[item.type]; if (!ext) return privateJson({ error: "仅支持 PNG、JPEG、WEBP 或 GIF 截图" }, { status: 400 });
    if (item.size <= 0 || item.size > 4 * 1024 * 1024) return privateJson({ error: "截图大小必须在 1B 至 4MB 之间" }, { status: 400 });
    const bytes = new Uint8Array(await item.arrayBuffer());
    if (!contentMatches(item.type, bytes)) return privateJson({ error: "截图内容与声明格式不一致或图片结构无效" }, { status: 400 });
    const relative = path.join(".private-evidence", owner.id, `${randomUUID()}.${ext}`); const absolute = path.join(process.cwd(), relative);
    await mkdir(path.dirname(absolute), { recursive: true }); await writeFile(absolute, bytes, { flag: "wx" });
    return privateJson({ path: relative.replaceAll("\\", "/"), mime: item.type, size: item.size });
  } catch (error) { return apiError(error); }
}
