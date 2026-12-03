import { adminEndpoint, adminJson, adminRequestJson } from "../../../../lib/admin-auth-http";
import { biometricSession } from "../../../../lib/admin-biometric";

export function POST(request: Request) {
  return adminEndpoint(request, async () => {
    const { credentialId, challengeId, signature } = await adminRequestJson(request);
    return adminJson(await biometricSession(request, credentialId, challengeId, signature));
  });
}
