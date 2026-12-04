import { notFound } from "next/navigation";
import { PublicScreen } from "../../../components/public-screen";
import { isPublicPage, publicPageIds } from "../../../lib/public-pages";
import { localizedMetadata } from "../../../lib/site";

type Props = { params: Promise<{ page: string }> };

export function generateStaticParams() {
  return publicPageIds.map((page) => ({ page }));
}

export async function generateMetadata({ params }: Props) {
  const { page } = await params;
  if (!isPublicPage(page)) notFound();
  return localizedMetadata("hi", page);
}

export default async function Page({ params }: Props) {
  const { page } = await params;
  if (!isPublicPage(page)) notFound();
  return <PublicScreen locale="hi" page={page} />;
}
