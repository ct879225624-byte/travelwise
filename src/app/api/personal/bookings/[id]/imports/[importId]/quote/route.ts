import { NextRequest } from "next/server";
import { saveImportedQuote } from "@/modules/booking/service";
import { trackForRequest } from "@/modules/analytics/service";
import { apiError, jsonSafe, ownerApi, privateJson, readJson } from "../../../../../_shared";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; importId: string }> }) { try { const actor = await ownerApi(request, true, { allowGuest: true }); const value = await readJson(request); const result = await saveImportedQuote((await params).id, (await params).importId, value); await trackForRequest(request, "quote_added", actor); return privateJson(jsonSafe(result), { status: 201 }); } catch (error) { return apiError(error); } }
