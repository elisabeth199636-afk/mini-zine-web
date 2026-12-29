export const MOBILE_SITE_URL = "https://elisabeth199636-afk.github.io/mini-zine-mobile-web/";

export function shouldOpenMobileSite(url: URL, userAgent: string, mobileHint?: boolean): boolean {
  const isPcSite = url.origin === "https://elisabeth199636-afk.github.io" &&
    /^\/mini-zine-web(?:\/index\.html|\/)?$/.test(url.pathname);

  // The explicit desktop URL stays on the PC site even when opened on a phone.
  const explicitDesktop = url.searchParams.get("view") === "desktop";
  const isPhone = mobileHint === true || /iPhone|iPod|Windows Phone|Android.*Mobile/i.test(userAgent);
  return isPcSite && !explicitDesktop && isPhone;
}
