import { NextRequest } from "next/server";
import { createQuoteImport } from "@/modules/booking/service";
import { trackForRequest } from "@/modules/analytics/service";
import { apiError, jsonSafe, ownerApi, privateJson, readJson } from "../../_shared";

export async function POST(request: NextRequest) { try { const actor = await ownerApi(request, true, { allowGuest: true }); const result = await createQuoteImport(await readJson(request)); await trackForRequest(request, "quote_import_used", actor); return privateJson(jsonSafe(result), { status: 201 }); } catch (error) { return apiError(error); } }
