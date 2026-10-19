import { NextRequest } from "next/server";
import { checkMembershipConditions, membershipCheckSchema } from "@/modules/personal/service";
import { apiError, ownerApi, privateJson } from "../_shared";

export async function POST(request: NextRequest) {
  try { await ownerApi(request, true); return privateJson(await checkMembershipConditions(membershipCheckSchema.parse(await request.json()))); }
  catch (error) { return apiError(error); }
}
