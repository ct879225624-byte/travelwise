import { NextRequest } from "next/server";
import { createQuoteImport } from "@/modules/booking/service";
import { apiError, jsonSafe, ownerApi, privateJson, readJson } from "../../_shared";

export async function POST(request: NextRequest) { try { await ownerApi(request, true, { allowGuest: true }); return privateJson(jsonSafe(await createQuoteImport(await readJson(request))), { status: 201 }); } catch (error) { return apiError(error); } }
