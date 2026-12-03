import { AgencyHome } from "../../components/agency-home";
import { localizedMetadata } from "../../lib/site";

export const metadata = localizedMetadata("hi");

export default function HomePage() {
  return <AgencyHome locale="hi" />;
}
