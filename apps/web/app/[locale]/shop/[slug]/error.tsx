"use client";

import { usePathname } from "next/navigation";
import { translate } from "@/lib/utils/lang/translate";
import { i18Link } from "@/lib/utils/lang/getLink";
import Link from "next/link";
import { i18n, isLocale } from "@/i18n-config";

export default function ProductError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const pathname = usePathname();
  const segment = pathname.split("/")[1];
  const locale = isLocale(segment) ? segment : i18n.defaultLocale;
  const t = (key: string) => translate(key, locale);

  return (
    <main style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "60vh", padding: "2.5rem", textAlign: "center" }}>
      <h1 style={{ fontSize: "1.5rem", fontWeight: 500, marginBottom: "1rem" }}>{t("error_heading")}</h1>
      <p style={{ color: "var(--color-fg-muted)", marginBottom: "2.5rem" }}>{t("error_body")}</p>
      <button onClick={retry} style={{ marginBottom: "1rem", cursor: "pointer", background: "none", border: "none", font: "inherit", textDecoration: "underline", textUnderlineOffset: "3px" }}>
        {t("try_again")}
      </button>
      <Link href={i18Link("shop", locale)} style={{ color: "var(--color-fg)", textDecoration: "underline", textUnderlineOffset: "3px" }}>
        &larr; {t("back_to_shop")}
      </Link>
    </main>
  );
}
