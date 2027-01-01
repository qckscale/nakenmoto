import { PAGE_GROQ, PAGE_SEO, client } from "@/lib/sanity";
import BlockContent from "@/components/BlockContent/BlockContent";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n-config";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; locale: string }>;
}) {
  const { slug, locale } = await params;
  if (!isLocale(locale)) notFound();
  const page = await client.fetch<any>(
    PAGE_SEO,
    { slug, locale },
    { next: { revalidate: 60 } },
  );
  if (!page) return {};
  return {
    title: `${page.seo?.title || page.title} | NakenMoto`,
    description: page.seo?.content || page.ingress,
  };
}

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string; locale: string }>;
}) {
  const { slug, locale } = await params;
  if (!isLocale(locale)) notFound();
  const [page] = await Promise.all([
    client.fetch<any>(PAGE_GROQ, { slug, locale }, { next: { revalidate: 60 } }),
  ]);
  if (!page) notFound();

  return (
    <>
      <div className="container-width container-width-page small">
        <h1 className="heading-2">{page.title}</h1>
        <BlockContent content={page.content}></BlockContent>
      </div>
    </>
  );
}
