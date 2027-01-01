import { BLOG_SEO, GET_ONE_ARTICLES_GROQ, client } from "@/lib/sanity";
import Author from "@/components/Author/Author";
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
  const article = await client.fetch<any>(
    BLOG_SEO,
    { slug, locale },
    { next: { revalidate: 60 } },
  );
  if (!article) return {};
  return {
    title: `${article.seo?.title || article.title} | NakenMoto`,
    description: article.seo?.content || article.ingress,
  };
}

export default async function NewsDetailPage({
  params,
}: {
  params: Promise<{ slug: string; locale: string }>;
}) {
  const { slug, locale } = await params;
  if (!isLocale(locale)) notFound();
  const [page] = await Promise.all([
    client.fetch<any>(GET_ONE_ARTICLES_GROQ, { slug, locale }, { next: { revalidate: 60 } }),
  ]);
  if (!page) notFound();
  return (
    <>
      <div className="container-width container-width-page small">
        <h1 className="heading-2">{page.title}</h1>
        <BlockContent content={page.content}></BlockContent>
        {page.author && (
          <Author {...page.author} publishedAt={page.publishedAt} />
        )}
      </div>
    </>
  );
}
