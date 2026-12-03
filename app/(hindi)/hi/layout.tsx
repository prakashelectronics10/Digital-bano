import type { ReactNode } from "react";
import { SiteDocument } from "../../components/site-document";

export default function HindiLayout({ children }: { children: ReactNode }) {
  return <SiteDocument locale="hi">{children}</SiteDocument>;
}
