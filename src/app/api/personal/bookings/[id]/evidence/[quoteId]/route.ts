import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextRequest } from "next/server";
import { bookingEvidence } from "@/modules/booking/service";
import { apiError, ownerApi, privateJson } from "../../../../_shared";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string; quoteId: string }> }) {
  try {
    await ownerApi(request); const { id, quoteId } = await params; const quote = await bookingEvidence(id, quoteId);
    const normalized = quote.evidencePath.replaceAll("\\", "/"); const prefix = `.private-evidence/${quote.ownerId}/`; const filename = normalized.startsWith(prefix) ? normalized.slice(prefix.length) : "";
    if (!/^[0-9a-f-]{36}\.(png|jpg|webp|gif)$/i.test(filename)) return privateJson({ error: "截图证据路径无效" }, { status: 404 });
    const absolute = path.join(process.cwd(), ".private-evidence", quote.ownerId, filename);
    const body = await readFile(absolute);
    return new Response(body, { headers: { "Content-Type": quote.evidenceMime, "Content-Length": String(body.byteLength), "Content-Disposition": "inline", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } });
  } catch (error) { return apiError(error); }
}
