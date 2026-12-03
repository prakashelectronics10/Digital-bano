import { adminAction, adminJson, adminRequestJson } from "../../../../lib/admin-auth-http";
import { verifyResetCode } from "../../../../lib/admin-password-reset";

export function POST(request: Request) {
  return adminAction(request, async (session) => {
    const { challengeId, code } = await adminRequestJson(request);
    return adminJson(await verifyResetCode(request, session, challengeId, code));
  });
}
