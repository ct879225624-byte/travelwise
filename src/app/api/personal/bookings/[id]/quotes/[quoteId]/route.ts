import { NextRequest } from "next/server";
import { deleteBookingQuote } from "@/modules/booking/service";
import { apiError, jsonSafe, ownerApi, privateJson } from "../../../../_shared";

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string; quoteId: string }> }) { try { await ownerApi(request, true, { allowGuest: true }); const value = await params; return privateJson(jsonSafe(await deleteBookingQuote(value.id, value.quoteId))); } catch (error) { return apiError(error); } }
