import { ServiceScreen, serviceMetadata } from "../../../../components/service-screen";
import { serviceSlugs } from "../../../../lib/public-pages";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return serviceSlugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  return serviceMetadata("hi", slug);
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  return <ServiceScreen locale="hi" slug={slug} />;
}
