import { portfolioAdmin, portfolioJson } from "../../../../lib/portfolio-http";
import { readCategoryRequest } from "../../../../lib/portfolio-input";
import { addPortfolioCategory } from "../../../../lib/portfolio-storage";

export async function POST(request: Request) {
  return portfolioAdmin(request, async () => {
    const category = await addPortfolioCategory(await readCategoryRequest(request));
    return portfolioJson({ category }, 201);
  });
}
