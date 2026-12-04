import { NextRequest } from "next/server";
import { apiError, jsonSafe, ownerApi, privateJson, readJson } from "../../_shared";
import { deleteBookingPlan, getBookingPlan, updateBookingPlan } from "@/modules/booking/service";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) { try { await ownerApi(request, false, { allowGuest: true }); return privateJson(jsonSafe(await getBookingPlan((await params).id))); } catch (error) { return apiError(error); } }
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) { try { await ownerApi(request, true, { allowGuest: true }); return privateJson(jsonSafe(await updateBookingPlan((await params).id, await readJson(request)))); } catch (error) { return apiError(error); } }
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) { try { await ownerApi(request, true, { allowGuest: true }); return privateJson(jsonSafe(await deleteBookingPlan((await params).id))); } catch (error) { return apiError(error); } }
