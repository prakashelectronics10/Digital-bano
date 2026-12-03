import { LegalScreen } from "../../components/legal-screen";
import { localizedMetadata } from "../../lib/site";

export const metadata = localizedMetadata("en", "terms");

export default function TermsPage() {
  return <LegalScreen locale="en" page="terms" />;
}
