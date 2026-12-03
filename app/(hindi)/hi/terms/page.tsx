import { LegalScreen } from "../../../components/legal-screen";
import { localizedMetadata } from "../../../lib/site";

export const metadata = localizedMetadata("hi", "terms");

export default function TermsPage() {
  return <LegalScreen locale="hi" page="terms" />;
}
