import { adminAction, adminJson, adminRequestJson } from "../../../../lib/admin-auth-http";
import { completePasswordReset } from "../../../../lib/admin-password-reset";

export function POST(request: Request) {
  return adminAction(request, async (session) => {
    const { resetToken, password } = await adminRequestJson(request);
    return adminJson(await completePasswordReset(request, session, resetToken, password));
  });
}
