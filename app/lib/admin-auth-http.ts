import { requireAdminSession, type AdminSession } from "./admin-auth";
import { PortfolioError, portfolioFailure, portfolioJson, portfolioRequestBytes } from "./http-response";

export function requireSecureAdminTransport(request: Request) {
  if (process.env.NODE_ENV !== "production") return;
  const { protocol, hostname } = new URL(request.url);
  const edgeProtocol = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (protocol === "https:" || edgeProtocol === "https" || ["localhost", "127.0.0.1", "[::1]"].includes(hostname)) return;
  throw new PortfolioError(400, "Use HTTPS to access the admin service.");
}

export async function adminEndpoint(request: Request, action: () => Promise<Response>) {
  try {
    requireSecureAdminTransport(request);
    return await action();
  } catch (error) {
    return portfolioFailure(error, "admin");
  }
}

export function adminAction(request: Request, action: (session: AdminSession) => Promise<Response>) {
  return adminEndpoint(request, async () => action(await requireAdminSession(request)));
}

export { portfolioJson as adminJson, requireAdminSession };

export async function adminRequestJson(request: Request, limit = 4096) {
  const bytes = await portfolioRequestBytes(request, limit);
  try {
    const decoded: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (!decoded || typeof decoded !== "object" || Array.isArray(decoded)) throw new Error("Expected an object.");
    return decoded as Record<string, unknown>;
  } catch {
    throw new PortfolioError(400, "The request contains invalid JSON.");
  }
}
