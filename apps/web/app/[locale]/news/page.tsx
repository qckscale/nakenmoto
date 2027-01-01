import { ARTICLES_GROQ, client } from "@/lib/sanity";
import { News } from "@/components/News/News";
import { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n-config";

export const metadata: Metadata = {
  title: "Journal | NakenMoto",
};

export default async function NewsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [articles] = await Promise.all([
    client.fetch<any[]>(
      ARTICLES_GROQ,
      { locale, start: 0, end: 20 },
      { next: { revalidate: 60 } }
    ),
  ]);

  return (
    <>
      <News articles={articles} />
    </>
  );
}
