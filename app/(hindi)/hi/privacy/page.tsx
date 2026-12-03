import { LegalScreen } from "../../../components/legal-screen";
import { localizedMetadata } from "../../../lib/site";

export const metadata = localizedMetadata("hi", "privacy");

export default function PrivacyPage() {
  return <LegalScreen locale="hi" page="privacy" />;
}
