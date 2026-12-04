import { connection } from "next/server";
import { websitePortfolioConcepts } from "../../../lib/portfolio";
import { portfolioAdmin, portfolioJson } from "../../../lib/portfolio-http";
import { readManagedPortfolio } from "../../../lib/portfolio-storage";

export async function GET(request: Request) {
  await connection();
  return portfolioAdmin(request, async () => {
    const portfolio = await readManagedPortfolio(false);
    return portfolioJson({
      ...portfolio,
      conceptProjects: websitePortfolioConcepts().map((item) => ({ ...item, hidden: portfolio.hiddenConceptIds?.includes(item.id) })),
    });
  });
}
