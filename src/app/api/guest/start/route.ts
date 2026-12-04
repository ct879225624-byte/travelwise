import { getAdmin } from "@/modules/admin/auth";
import { clientIp, createIpLimiter } from "@/modules/guest/limiter";
import { createGuest } from "@/modules/guest/service";
import { sameOrigin } from "@/shared/request-security";
import { enterSandbox, seeOther, startFailed } from "../_shared";

const limiter = createIpLimiter(5, 3600e3);

export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response("Forbidden", { status: 403 });
  // An admin must never see a sandbox in the same browser (demo safety): send them home.
  if (await getAdmin()) return seeOther("/");
  if (!process.env.AUTH_SECRET) return new Response("Guest sandbox is not configured", { status: 503 });
  if (!limiter.consume(clientIp(request))) return seeOther("/?trial=limited#try");
  try {
    return await enterSandbox(request, await createGuest(), "sandbox_start");
  } catch (error) {
    return startFailed(error);
  }
}
