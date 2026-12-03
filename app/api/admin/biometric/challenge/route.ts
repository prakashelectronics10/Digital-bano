import { adminEndpoint, adminJson, adminRequestJson } from "../../../../lib/admin-auth-http";
import { createBiometricChallenge } from "../../../../lib/admin-biometric";

export function POST(request: Request) {
  return adminEndpoint(request, async () => {
    const { credentialId } = await adminRequestJson(request);
    return adminJson(await createBiometricChallenge(request, credentialId));
  });
}
