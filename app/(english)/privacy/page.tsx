import { LegalScreen } from "../../components/legal-screen";
import { localizedMetadata } from "../../lib/site";

export const metadata = localizedMetadata("en", "privacy");

export default function PrivacyPage() {
  return <LegalScreen locale="en" page="privacy" />;
}
