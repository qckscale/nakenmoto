"use client";

import { useState } from "react";
import { ProductWithDetails } from "@/types/product";
import { Locale } from "@/i18n-config";
import { useCart } from "@/lib/cart";
import { translate } from "@/lib/utils/lang/translate";
import BlockContent from "@/components/BlockContent/BlockContent";
import { ProductPrice } from "@/components/ProductPrice/ProductPrice";
import { ProductInformation } from "@/components/ProductInformation/ProductInformation";
import styles from "./ProductDetail.module.scss";

interface Props {
  product: ProductWithDetails;
  locale: Locale;
}

export function ProductDetail({ product, locale }: Props) {
  const { offer, images } = product;
  const variants = offer?.variants ?? [];
  const isSoldOut = variants.every((variant) => variant.stock <= 0);

  const [selectedSize, setSelectedSize] = useState<string | null>(
    variants.length === 1 && !isSoldOut ? variants[0].size : null
  );
  const [activeImage, setActiveImage] = useState(0);
  const { addItem } = useCart();

  const selectedVariant = variants.find(
    (variant) => variant.size === selectedSize && variant.stock > 0
  );

  const handleAddToCart = () => {
    if (!offer || !selectedVariant) return;
    addItem(
      {
        id: product._id,
        name: product.name,
        slug: product.slug,
        priceOre: offer.priceOre,
        image: images[0]?.url ?? null,
      },
      selectedVariant
    );
  };

  const currentImage = images[activeImage];

  return (
    <div className="container-width container-width-page">
      <div className={styles.layout}>
        <div className={styles.gallery}>
          <div className={styles.mainImage}>
            {currentImage && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={`${currentImage.url}?auto=format&w=900&q=85`}
                alt={currentImage.alt || product.name}
                className={styles.image}
              />
            )}
          </div>
          {images.length > 1 && (
            <div className={styles.thumbnails}>
              {images.map((img, i) => (
                <button
                  key={img._key}
                  className={`${styles.thumb} ${i === activeImage ? styles.thumbActive : ""}`}
                  onClick={() => setActiveImage(i)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`${img.url}?auto=format&w=120&q=80`}
                    alt={img.alt || `${product.name} ${i + 1}`}
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={styles.info}>
          {product.collection && (
            <span className={styles.collection}>
              {product.collection.title}
            </span>
          )}
          <h1 className={styles.name}>{product.name}</h1>

          <div className={styles.priceBlock}>
            <ProductPrice offer={offer} locale={locale} large />
          </div>

          {variants.length > 0 && (
            <div className={styles.sizeSection}>
              <span className={styles.sizeLabel}>
                {translate("select_size", locale)}
              </span>
              <div className={styles.sizes}>
                {variants.map((variant) => {
                  const outOfStock = variant.stock <= 0;
                  return (
                    <button
                      key={variant.size}
                      className={`${styles.sizeBtn} ${selectedSize === variant.size ? styles.sizeActive : ""} ${outOfStock ? styles.sizeDisabled : ""}`}
                      onClick={() =>
                        !outOfStock && setSelectedSize(variant.size)
                      }
                      disabled={outOfStock}
                      aria-pressed={selectedSize === variant.size}
                      title={
                        outOfStock
                          ? translate("out_of_stock", locale)
                          : undefined
                      }
                    >
                      {variant.size}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {offer && (
            <button
              className={styles.addToCart}
              disabled={!selectedVariant}
              onClick={handleAddToCart}
            >
              {translate(isSoldOut ? "out_of_stock" : "add_to_cart", locale)}
            </button>
          )}

          {product.description && (
            <div className={styles.description}>
              <BlockContent content={product.description} />
            </div>
          )}

          <ProductInformation product={product} locale={locale} />
        </div>
      </div>
    </div>
  );
}
