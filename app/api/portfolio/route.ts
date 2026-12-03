import { connection } from "next/server";
import { portfolioFailure, portfolioJson } from "../../lib/portfolio-http";
import { readManagedPortfolio } from "../../lib/portfolio-storage";

export async function GET() {
  await connection();
  try {
    return portfolioJson(await readManagedPortfolio(true));
  } catch (error) {
    return portfolioFailure(error);
  }
}
