import { resetCurrentGuest } from "@/modules/guest/service";
import { sameOrigin } from "@/shared/request-security";
import { enterSandbox, seeOther, startFailed } from "../_shared";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response("Forbidden", { status: 403 });
  try {
    const guest = await resetCurrentGuest();
    return guest ? await enterSandbox(request, guest, "sandbox_reset") : seeOther("/#try");
  } catch (error) {
    return startFailed(error);
  }
}
