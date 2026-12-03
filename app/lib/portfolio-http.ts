import { bearer } from "./admin-auth";
import { requireAdminSession, requireSecureAdminTransport } from "./admin-auth-http";
import { masterPassword, safeEqual } from "./admin-password";
import { portfolioFailure } from "./http-response";

export { PortfolioError, portfolioFailure, portfolioJson, portfolioRequestBytes } from "./http-response";

// Preserve the existing Selected Work integration token for API clients. New admin
// endpoints and the Flutter app use revocable sessions and do not accept this key.
function portfolioServiceAuthorized(request: Request) {
  const token = process.env.PORTFOLIO_ADMIN_TOKEN?.trim();
  const master = masterPassword();
  return !!token && (!master || !safeEqual(token, master)) && safeEqual(bearer(request), token);
}

export async function portfolioAdmin(request: Request, action: () => Promise<Response>) {
  try {
    requireSecureAdminTransport(request);
    if (!portfolioServiceAuthorized(request)) await requireAdminSession(request);
    return await action();
  } catch (error) {
    return portfolioFailure(error);
  }
}
