import { siteOrigin } from "./site";

const brandSite = siteOrigin() ?? "https://digitalbano.online";

export function emailBrandImageUrl() {
  return `${brandSite}/digital-bano-wordmark.webp`;
}

export function emailBrandHtml() {
  return `<img src="${emailBrandImageUrl()}" width="240" height="47" alt="Digital Bano" style="display:block;width:240px;max-width:100%;height:auto;border:0" />`;
}
