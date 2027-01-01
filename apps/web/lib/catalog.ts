import { cache } from "react";
import {
  ALL_PRODUCTS_GROQ,
  PRODUCT_BY_SLUG_GROQ,
  PRODUCTS_BY_COLLECTION_GROQ,
  client,
} from "@/lib/sanity";
import { getSupabase } from "@/lib/supabase/client";
import { Locale } from "@/i18n-config";
import {
  Offer,
  Product,
  ProductContent,
  ProductDetails,
  ProductVariant,
  ProductWithDetails,
} from "@/types/product";

// Products for the pages: content from Sanity, and price and stock from the
// Supabase view `catalog`. A product without a row there is not for sale. A
// fault always throws, so that it can never look like "not for sale".

interface CatalogRow {
  sanity_id: string;
  price_ore: number;
  previous_lowest_ore: number | null;
  variants: ProductVariant[] | null;
}

/** All offers by Sanity id. One read per request, shared by all callers. */
const getOffers = cache(async (): Promise<Map<string, Offer>> => {
  const { data, error, status, count } = await getSupabase()
    .from("catalog")
    .select("sanity_id, price_ore, previous_lowest_ore, variants", {
      count: "exact",
    })
    .overrideTypes<CatalogRow[], { merge: false }>();

  // supabase-js reports an empty 404 as no data and no error.
  if (error || !data) {
    // Next.js logs this on the server and hides the message from the browser.
    throw new Error(
      `Could not read the catalog from Supabase (status ${status}): ${
        error?.message?.slice(0, 200) || "no data"
      }`
    );
  }

  // Supabase cuts long answers (max_rows, 1000) without an error. The missing
  // products would look "not for sale", so read in pages before that happens.
  if (count === null || data.length < count) {
    throw new Error(
      `The catalog is incomplete: ${data.length} of ${count ?? "unknown"} rows`
    );
  }

  return new Map(
    data.map((row) => [
      row.sanity_id,
      {
        priceOre: row.price_ore,
        previousLowestOre: row.previous_lowest_ore,
        variants: row.variants ?? [],
      },
    ])
  );
});

function toProduct<T extends ProductContent>(
  content: T,
  offers: Map<string, Offer>
): T & Product {
  return {
    ...content,
    images: (content.images ?? []).filter((image) => image.url),
    offer: offers.get(content._id) ?? null,
  };
}

/** Adds offers to products that another query returned, such as the home page. */
export async function withOffers(
  products: ProductContent[] | null | undefined
): Promise<Product[]> {
  const offers = await getOffers();
  return (products ?? []).map((content) => toProduct(content, offers));
}

export async function getProducts(
  locale: Locale,
  collectionSlug?: string
): Promise<Product[]> {
  const options = { next: { revalidate: 60 } };
  const [products, offers] = await Promise.all([
    collectionSlug
      ? client.fetch<ProductContent[]>(
          PRODUCTS_BY_COLLECTION_GROQ,
          { collectionSlug, locale },
          options
        )
      : client.fetch<ProductContent[]>(ALL_PRODUCTS_GROQ, { locale }, options),
    getOffers(),
  ]);
  return products.map((content) => toProduct(content, offers));
}

export async function getProduct(
  locale: Locale,
  slug: string
): Promise<ProductWithDetails | null> {
  const [content, offers] = await Promise.all([
    client.fetch<(ProductContent & ProductDetails) | null>(
      PRODUCT_BY_SLUG_GROQ,
      { slug, locale },
      { next: { revalidate: 60 } }
    ),
    getOffers(),
  ]);
  return content && toProduct(content, offers);
}
