import { NextRequest } from "next/server";
import { deleteQuoteImport } from "@/modules/booking/service";
import { apiError, jsonSafe, ownerApi, privateJson } from "../../../_shared";

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ importId: string }> }) { try { await ownerApi(request, true, { allowGuest: true }); return privateJson(jsonSafe(await deleteQuoteImport((await params).importId))); } catch (error) { return apiError(error); } }
