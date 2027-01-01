import { notFound } from "next/navigation";
import { Metadata } from "next";
import { PRODUCT_SEO, client } from "@/lib/sanity";
import { getProduct } from "@/lib/catalog";
import { ProductDetail } from "./ProductDetail";
import { isLocale } from "@/i18n-config";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; locale: string }>;
}): Promise<Metadata> {
  const { slug, locale } = await params;
  if (!isLocale(locale)) notFound();
  const data = await client.fetch<any>(
    PRODUCT_SEO,
    { slug, locale },
    { next: { revalidate: 60 } }
  );
  return {
    title: data?.seo?.title || data?.name || "Product | NakenMoto",
    description: data?.seo?.content || "",
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string; locale: string }>;
}) {
  const { slug, locale } = await params;
  if (!isLocale(locale)) notFound();

  const product = await getProduct(locale, slug);
  if (!product) notFound();

  return <ProductDetail product={product} locale={locale} />;
}
