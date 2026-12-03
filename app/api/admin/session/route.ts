import { connection } from "next/server";
import {
  auditAdmin, findActiveBiometric, issueAdminSession, maskedAdminEmail, parseOpaqueId,
  refreshAdminSession, revokeSession, verifyAdminPassword,
} from "../../../lib/admin-auth";
import { adminAction, adminEndpoint, adminJson, adminRequestJson } from "../../../lib/admin-auth-http";
import { masterPassword } from "../../../lib/admin-password";
import { passwordResetAvailable } from "../../../lib/admin-password-reset";
import { getDatabase } from "../../../lib/mongodb";

export function POST(request: Request) {
  return adminEndpoint(request, async () => {
    const { password } = await adminRequestJson(request);
    const db = await getDatabase();
    const { credential } = await verifyAdminPassword(db, request, password, "session.login");
    const tokens = await issueAdminSession(db, credential);
    await auditAdmin(db, request, "session.issued");
    return adminJson(tokens);
  });
}

export async function GET(request: Request) {
  await connection();
  return adminAction(request, async (session) => {
    const rawId = new URL(request.url).searchParams.get("credentialId") ?? session.biometricId;
    const credentialId = rawId ? parseOpaqueId(rawId, "Choose a valid biometric device.") : undefined;
    const biometricEnabled = !!credentialId && !!await findActiveBiometric(session.db, session.account, credentialId);
    return adminJson({ account: {
      adminEmail: maskedAdminEmail(),
      customPasswordConfigured: !!session.account.customPasswordHash,
      masterPasswordConfigured: !!masterPassword(),
      biometricEnabled,
      passwordResetAvailable: passwordResetAvailable(),
    } });
  });
}

export function PATCH(request: Request) {
  return adminEndpoint(request, async () => {
    const { refreshToken } = await adminRequestJson(request);
    return adminJson(await refreshAdminSession(request, refreshToken));
  });
}

export function DELETE(request: Request) {
  return adminAction(request, async (session) => {
    const { credentialId: rawId } = request.body ? await adminRequestJson(request) : {};
    const credentialId = rawId == null ? undefined : parseOpaqueId(rawId, "Choose a valid biometric device.");
    await revokeSession(request, session, credentialId);
    return adminJson({ ok: true });
  });
}
