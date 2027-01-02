import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { i18n } from "./i18n-config";
import { match as matchLocale } from "@formatjs/intl-localematcher";
import Negotiator from "negotiator";

function getLocale(request: NextRequest): string | undefined {
  // Negotiator expects plain object so we need to transform headers
  const negotiatorHeaders: Record<string, string> = {};
  request.headers.forEach((value, key) => (negotiatorHeaders[key] = value));

  // @ts-ignore locales are readonly
  const locales: string[] = i18n.locales;

  const negotiator = new Negotiator({ headers: negotiatorHeaders });

  // Two fallbacks: visitors who ask only for other languages get English, those
  // who state no language (crawlers, curl) get Swedish, as the shop sells in Sweden
  const namesLanguage = negotiator.languages().some((name) => name !== "*");
  const fallback = namesLanguage ? "en" : i18n.defaultLocale;

  // Use negotiator and intl-localematcher to get best locale.
  // The fallback goes first so that it also wins a "*" match
  let languages = negotiator.languages([fallback, ...locales]);

  const locale = matchLocale(languages, locales, fallback);
  return locale;
}

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // // `/_next/` and `/api/` are ignored by the watcher, but we need to ignore files in `public` manually.
  // // If you have one
  if (
    [
      "/robots.txt",
      "/sitemap.xml",
      "/logo.svg",
      "/socials/facebook.svg",
      "/socials/twitter.svg",
      "/socials/instagram.svg",
      "/socials/linkedin.svg",
    ].includes(pathname)
  )
    return;

  // Check if there is any supported locale in the pathname
  const pathnameIsMissingLocale = i18n.locales.every(
    (locale) => !pathname.startsWith(`/${locale}/`) && pathname !== `/${locale}`
  );
  // Redirect if there is no locale
  if (pathnameIsMissingLocale) {
    const locale = getLocale(request);

    // e.g. incoming request is /products
    // The new URL is now /en-US/products
    return NextResponse.redirect(
      new URL(
        `/${locale}${pathname.startsWith("/") ? "" : "/"}${pathname}`,
        request.url
      )
    );
  }
}

export const config = {
  // Matcher ignoring `/_next/` and `/api/`
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
