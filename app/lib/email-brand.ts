import { defaultSiteOrigin, siteOrigin } from "./site";

const brandSite = siteOrigin() ?? defaultSiteOrigin;

export function emailBrandImageUrl() {
  return `${brandSite}/digital-bano-email-logo.png`;
}

export function emailBrandHtml() {
  return `<table role="presentation" width="240" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="width:240px;background-color:#ffffff;border-collapse:collapse"><tr><td bgcolor="#ffffff" style="padding:0;background-color:#ffffff"><a href="${brandSite}" style="display:inline-block;color:#ffffff;text-decoration:none"><img src="${emailBrandImageUrl()}" width="240" height="47" alt="Digital Bano" style="display:block;width:240px;max-width:100%;height:auto;background-color:#ffffff;border:0;outline:none;text-decoration:none" /></a></td></tr></table>`;
}
