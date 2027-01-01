import { Metadata } from "next";
import { notFound } from "next/navigation";
import { COLLECTIONS_GROQ, client } from "@/lib/sanity";
import { getProducts } from "@/lib/catalog";
import { Collection } from "@/types/product";
import { ProductGrid } from "@/components/ProductGrid/ProductGrid";
import { CollectionFilter } from "@/components/CollectionFilter/CollectionFilter";
import { Suspense } from "react";
import { isLocale } from "@/i18n-config";

export const metadata: Metadata = {
  title: "Shop | NakenMoto",
};

export default async function ShopPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ collection?: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { collection } = await searchParams;

  const [products, collections] = await Promise.all([
    getProducts(locale, collection),
    client.fetch<Collection[]>(
      COLLECTIONS_GROQ,
      { locale },
      { next: { revalidate: 60 } }
    ),
  ]);

  return (
    <div className="container-width container-width-page">
      <h1 className="heading-2">Shop</h1>
      <Suspense>
        <CollectionFilter
          collections={collections || []}
          locale={locale}
        />
      </Suspense>
      <ProductGrid products={products} locale={locale} />
    </div>
  );
}
