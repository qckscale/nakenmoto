import { HOMEPAGE_GROQ, client } from "@/lib/sanity";
import styles from "./page.module.scss";
import { News } from "@/components/News/News";
import { ContactForm } from "@/components/ContactForm/ContactForm";
import { ProductContent } from "@/types/product";
import { ProductGrid } from "@/components/ProductGrid/ProductGrid";
import { withOffers } from "@/lib/catalog";
import { translate } from "@/lib/utils/lang/translate";
import { HeroSlider } from "@/components/HeroSlider/HeroSlider";
import Link from "next/link";
import { notFound } from "next/navigation";
import { i18Link } from "@/lib/utils/lang/getLink";
import { isLocale } from "@/i18n-config";

const DAY_MS = 86400000;

/**
 * Picks the index of the collection to spotlight today. Kept outside the
 * component because reading the clock is impure and must not happen during
 * render.
 */
function getDailyIndex(length: number): number {
  if (length <= 0) return 0;
  return Math.floor(Date.now() / DAY_MS) % length;
}

export default async function Home({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const data = await client.fetch<any>(
    HOMEPAGE_GROQ,
    { locale, start: 0, end: 3 },
    { next: { revalidate: 60 } }
  );
  const { page, articles, collections } = data || {};

  const heroSlides = page?.homePage?.heroSlides || [];

  // Collection spotlight — rotate daily
  const validCollections = (collections || []).filter(
    (c: any) => c.products && c.products.length > 0
  );
  const dayIndex = getDailyIndex(validCollections.length);
  const spotlightCollection = validCollections[dayIndex] as
    | { title: string; slug: string; products: ProductContent[] }
    | undefined;

  const [featuredProducts, spotlightProducts] = await Promise.all([
    withOffers(page?.homePage?.featuredProducts),
    withOffers(spotlightCollection?.products),
  ]);

  return (
    <main className={styles.homepageContainer}>
      <HeroSlider
        slides={heroSlides}
        ctaLabel={page?.homePage?.ctaPrimary}
        locale={locale}
      />
      <div>
        {featuredProducts.length > 0 && (
          <section className="container-width container-width-page">
            <h2 className="heading-2">
              {page?.homePage?.featuredProductsTitle ||
                translate("featured_products", locale)}
            </h2>
            <ProductGrid products={featuredProducts} locale={locale} />
          </section>
        )}
        <News isHome title={page?.homePage?.newsTitle} articles={articles} />
        {spotlightCollection && spotlightProducts.length > 0 && (
          <section className="container-width container-width-page">
            <div className={styles.spotlightHeader}>
              <h2 className="heading-2">{spotlightCollection.title}</h2>
              <Link
                href={i18Link(
                  `collections/${spotlightCollection.slug}`,
                  locale
                )}
                className={styles.spotlightLink}
              >
                {translate("view_collection", locale)} &rarr;
              </Link>
            </div>
            <ProductGrid products={spotlightProducts} locale={locale} />
          </section>
        )}
        <ContactForm />
      </div>
    </main>
  );
}
