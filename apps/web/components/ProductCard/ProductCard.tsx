import Link from "next/link";
import { Product } from "@/types/product";
import { Locale } from "@/i18n-config";
import { ProductPrice } from "@/components/ProductPrice/ProductPrice";
import { i18Link } from "@/lib/utils/lang/getLink";
import styles from "./ProductCard.module.scss";

interface Props {
  product: Product;
  locale: Locale;
}

export function ProductCard({ product, locale }: Props) {
  const imageUrl = product.images[0]?.url;

  return (
    <Link
      href={i18Link(`shop/${product.slug}`, locale)}
      className={styles.card}
    >
      <div className={styles.imageWrap}>
        {imageUrl && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            className={styles.image}
            src={`${imageUrl}?auto=format&w=600&q=80`}
            alt={product.name}
            loading="lazy"
          />
        )}
      </div>
      <div className={styles.info}>
        {product.collection && (
          <span className={styles.collection}>{product.collection.title}</span>
        )}
        <h3 className={styles.name}>{product.name}</h3>
        <ProductPrice offer={product.offer} locale={locale} />
      </div>
    </Link>
  );
}
