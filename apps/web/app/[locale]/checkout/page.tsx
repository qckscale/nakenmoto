import Link from "next/link";
import { notFound } from "next/navigation";
import { translate } from "@/lib/utils/lang/translate";
import { i18Link } from "@/lib/utils/lang/getLink";
import { isLocale } from "@/i18n-config";
import styles from "./page.module.scss";

export default async function CheckoutPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = (key: string) => translate(key, locale);

  return (
    <main className={styles.container}>
      <h1 className={styles.heading}>{t("checkout_coming_soon")}</h1>
      <p className={styles.text}>{t("checkout_coming_soon_body")}</p>
      <Link href={i18Link("shop", locale)} className={styles.link}>
        &larr; {t("continue_shopping")}
      </Link>
    </main>
  );
}
