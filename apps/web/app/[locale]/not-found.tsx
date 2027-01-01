"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { translate } from "@/lib/utils/lang/translate";
import { i18n, isLocale } from "@/i18n-config";

// A Client Component, because not-found.tsx gets no params to read the locale from.
export default function FourOhFour() {
  const segment = usePathname().split("/")[1];
  const locale = isLocale(segment) ? segment : i18n.defaultLocale;

  return (
    <div className="not-found">
      <h1>{translate("not_found_heading", locale)}</h1>
      <p>{translate("not_found_body", locale)}</p>
      <Link href={`/${locale}`}>{translate("back_to_start", locale)}</Link>
    </div>
  );
}
