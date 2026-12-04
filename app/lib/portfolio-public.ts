import { cacheLife, cacheTag } from "next/cache";
import { readManagedPortfolio } from "./portfolio-storage";

export const portfolioTag = "public-portfolio";

export async function publishedPortfolio() {
  "use cache";
  cacheTag(portfolioTag);
  try {
    const portfolio = await readManagedPortfolio(true);
    cacheLife({ stale: 30, revalidate: 120, expire: 3600 });
    return portfolio;
  } catch (error) {
    console.error("Portfolio storage is unavailable.", error instanceof Error ? error.name : "Unknown error");
    cacheLife({ stale: 30, revalidate: 10, expire: 300 });
    return null;
  }
}
