import { Offer } from "@/types/product";
import { Locale } from "@/i18n-config";
import { formatPrice } from "@/lib/utils/formatPrice";
import { translate } from "@/lib/utils/lang/translate";
import styles from "./ProductPrice.module.scss";

interface Props {
  offer: Offer | null;
  locale: Locale;
  large?: boolean;
}

export function ProductPrice({ offer, locale, large = false }: Props) {
  const className = `${styles.priceBlock} ${large ? styles.large : ""}`;

  if (!offer) {
    return (
      <div className={`${className} ${styles.notForSale}`}>
        {translate("not_for_sale", locale)}
      </div>
    );
  }

  const { priceOre, previousLowestOre } = offer;
  const isOnSale = previousLowestOre !== null;

  return (
    <div className={className}>
      <span className={isOnSale ? styles.salePrice : undefined}>
        {formatPrice(priceOre, locale)}
      </span>
      {/* Required next to a reduced price, and must be easy to read: KOVFS 2026:2, 11 §. */}
      {isOnSale && (
        <span className={styles.previousPrice}>
          {translate("previous_lowest_price", locale)}:{" "}
          {formatPrice(previousLowestOre, locale)}
        </span>
      )}
    </div>
  );
}
