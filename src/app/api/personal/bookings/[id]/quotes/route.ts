import { NextRequest } from "next/server";
import { addBookingQuote, getBookingPlan } from "@/modules/booking/service";
import { apiError, jsonSafe, ownerApi, privateJson, readJson } from "../../../_shared";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) { try { await ownerApi(request, false, { allowGuest: true }); return privateJson(jsonSafe((await getBookingPlan((await params).id)).quotes)); } catch (error) { return apiError(error); } }
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) { try { await ownerApi(request, true, { allowGuest: true }); return privateJson(jsonSafe(await addBookingQuote((await params).id, await readJson(request))), { status: 201 }); } catch (error) { return apiError(error); } }
