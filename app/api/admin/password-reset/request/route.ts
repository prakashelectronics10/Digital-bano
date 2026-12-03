import { adminAction, adminJson } from "../../../../lib/admin-auth-http";
import { requestPasswordReset } from "../../../../lib/admin-password-reset";

export function POST(request: Request) {
  return adminAction(request, async (session) => adminJson(await requestPasswordReset(request, session)));
}
