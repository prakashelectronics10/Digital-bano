import { adminAction, adminJson, adminRequestJson } from "../../../lib/admin-auth-http";
import { registerBiometric, revokeBiometric } from "../../../lib/admin-biometric";

export function POST(request: Request) {
  return adminAction(request, async (session) => {
    const { password, publicKey } = await adminRequestJson(request);
    return adminJson(await registerBiometric(request, session, password, publicKey));
  });
}

export function DELETE(request: Request) {
  return adminAction(request, async (session) => {
    const { credentialId } = await adminRequestJson(request);
    return adminJson(await revokeBiometric(request, session, credentialId));
  });
}
