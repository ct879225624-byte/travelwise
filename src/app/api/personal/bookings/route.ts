import { NextRequest } from "next/server";
import { apiError, jsonSafe, ownerApi, privateJson, readJson } from "../_shared";
import { createBookingPlan, listBookingPlans } from "@/modules/booking/service";

export async function GET(request: NextRequest) { try { await ownerApi(request); return privateJson(jsonSafe(await listBookingPlans())); } catch (error) { return apiError(error); } }
export async function POST(request: NextRequest) { try { await ownerApi(request, true); return privateJson(jsonSafe(await createBookingPlan(await readJson(request))), { status: 201 }); } catch (error) { return apiError(error); } }
