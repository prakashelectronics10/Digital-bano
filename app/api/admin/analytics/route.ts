import { adminAction, adminJson } from "../../../lib/admin-auth-http";
import { analyticsPeriod, readWebsiteAnalytics } from "../../../lib/website-analytics";

export function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  return adminAction(request, async ({ db }) => {
    const period = analyticsPeriod(query);
    return adminJson(await readWebsiteAnalytics(db, period));
  });
}
