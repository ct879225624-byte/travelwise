import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextRequest } from "next/server";
import { getBookingPlan } from "@/modules/booking/service";
import { requireOwner } from "@/modules/personal/auth";
import { apiError, ownerApi, privateJson } from "../../../_shared";

const allowed: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ownerApi(request, true); const owner = await requireOwner(); const { id } = await params; await getBookingPlan(id);
    const form = await request.formData(); const item = form.get("file");
    if (!(item instanceof File)) return privateJson({ error: "请选择截图文件" }, { status: 400 });
    const ext = allowed[item.type]; if (!ext) return privateJson({ error: "仅支持 PNG、JPEG、WEBP 或 GIF 截图" }, { status: 400 });
    if (item.size <= 0 || item.size > 4 * 1024 * 1024) return privateJson({ error: "截图大小必须在 1B 至 4MB 之间" }, { status: 400 });
    const bytes = new Uint8Array(await item.arrayBuffer());
    const magic = item.type === "image/png" ? bytes.slice(0, 8).every((v, i) => v === [137, 80, 78, 71, 13, 10, 26, 10][i]) : item.type === "image/jpeg" ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff : item.type === "image/gif" ? new TextDecoder().decode(bytes.slice(0, 6)) === "GIF89a" || new TextDecoder().decode(bytes.slice(0, 6)) === "GIF87a" : bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
    if (!magic) return privateJson({ error: "截图内容与声明格式不一致" }, { status: 400 });
    const relative = path.join(".private-evidence", owner.id, `${randomUUID()}.${ext}`); const absolute = path.join(process.cwd(), relative);
    await mkdir(path.dirname(absolute), { recursive: true }); await writeFile(absolute, bytes, { flag: "wx" });
    return privateJson({ path: relative.replaceAll("\\", "/"), mime: item.type, size: item.size });
  } catch (error) { return apiError(error); }
}
