import { connection } from "next/server";
import { adminAction } from "../../../lib/admin-auth-http";
import { portfolioJson } from "../../../lib/portfolio-http";
import { searchManagedSpaces, uploadSpacesImage } from "../../../lib/spaces";

export async function GET(request: Request) {
  await connection();
  return adminAction(request, async () => portfolioJson(await searchManagedSpaces(new URL(request.url).searchParams)));
}

export async function POST(request: Request) {
  return adminAction(request, async () => portfolioJson({ asset: await uploadSpacesImage(request) }, 201));
}
