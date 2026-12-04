import { NextRequest } from "next/server";
import { saveImportedQuote } from "@/modules/booking/service";
import { apiError, jsonSafe, ownerApi, privateJson, readJson } from "../../../../../_shared";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; importId: string }> }) { try { await ownerApi(request, true, { allowGuest: true }); const value = await readJson(request); return privateJson(jsonSafe(await saveImportedQuote((await params).id, (await params).importId, value)), { status: 201 }); } catch (error) { return apiError(error); } }
