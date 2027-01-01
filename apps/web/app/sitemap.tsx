import { SITEMAP_GROQ, client } from "@/lib/sanity";
import { MetadataRoute } from "next";
import { Locale } from "@/i18n-config";

export const dynamic = "force-dynamic";

interface Slug {
  slug: string;
  priority: number;
  lastModified: string;
}

function getBaseUrl(): string {
  return (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

async function getSitemap(locale: Locale): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getBaseUrl();

  const [{ page, articles, products, collections }] = await Promise.all([
    client.fetch<any>(SITEMAP_GROQ, {}, { next: { revalidate: 60 } }),
  ]);

  return [
    ...addSlugPrefixes(page, "page"),
    ...addSlugPrefixes(articles, "news"),
    ...addSlugPrefixes(products || [], "shop"),
  ].map((item: Slug) => {
    return {
      url: `${baseUrl}/${locale}/${item.slug}`,
      priority: item.priority,
      lastModified: item.lastModified
        ? new Date(item.lastModified)
        : new Date().toISOString(),
      changeFrequency: "daily",
    };
  });
}

function addSlugPrefixes(slugs: Slug[], prefix: string): Slug[] {
  return slugs.map((item: Slug) => ({
    ...item,
    slug: `${prefix}/${item.slug}`,
  }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  try {
    const baseUrl = getBaseUrl();
    const sitemapSv = await getSitemap("sv");
    const sitemapEn = await getSitemap("en");

    const staticPages: any[] = [
      {
        url: `${baseUrl}/sv/shop`,
        lastModified: new Date().toISOString(),
        changeFrequency: "daily",
        priority: 1.0,
      },
      {
        url: `${baseUrl}/en/shop`,
        lastModified: new Date().toISOString(),
        changeFrequency: "daily",
        priority: 1.0,
      },
      {
        url: `${baseUrl}/sv/collections`,
        lastModified: new Date().toISOString(),
        changeFrequency: "daily",
        priority: 1.0,
      },
      {
        url: `${baseUrl}/en/collections`,
        lastModified: new Date().toISOString(),
        changeFrequency: "daily",
        priority: 1.0,
      },
    ];
    return [
      {
        url: `${baseUrl}/`,
        lastModified: new Date().toISOString(),
        changeFrequency: "daily",
        priority: 1.0,
      },
      ...staticPages,
      ...sitemapSv,
      ...sitemapEn,
    ];
  } catch (err) {
    return [];
  }
}
