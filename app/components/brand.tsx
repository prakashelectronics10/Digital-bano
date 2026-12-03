import Image from "next/image";
import Link from "next/link";
import { brandIconPath, localePath, type Locale } from "../lib/site";

export function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <Image src={brandIconPath} alt="" width={49} height={49} unoptimized loading="eager" />
    </span>
  );
}

export function Brand({ locale, home = false }: { locale: Locale; home?: boolean }) {
  const href = home ? "#home" : localePath(locale);
  const label = locale === "en" ? "Digital Bano home" : "Digital Bano होम";
  const content = <>
    <BrandMark />
    <Image className="brand-wordmark" src="/digital-bano-wordmark.webp" alt="" width={480} height={93} unoptimized loading="eager" />
  </>;

  return home
    ? <a className="brand" href={href} aria-label={label}>{content}</a>
    : <Link className="brand" href={href} aria-label={label}>{content}</Link>;
}
