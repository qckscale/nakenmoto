import { ReactNode } from "react";
import { Contact, ProductDetails } from "@/types/product";
import { Locale } from "@/i18n-config";
import { translate } from "@/lib/utils/lang/translate";
import BlockContent from "@/components/BlockContent/BlockContent";
import styles from "./ProductInformation.module.scss";

interface Props {
  product: ProductDetails;
  locale: Locale;
}

/** The information a customer must see before the purchase. Empty fields are left out. */
export function ProductInformation({ product, locale }: Props) {
  const { material, care, sizeGuide, safetyInformation, manufacturer } = product;
  const euResponsible = manufacturer?.euResponsible;
  const t = (key: string) => translate(key, locale);

  return (
    <>
      {material && (
        <Section heading={t("material")}>
          <p className={styles.text}>{material}</p>
        </Section>
      )}
      {care && (
        <Section heading={t("care")}>
          <p className={styles.text}>{care}</p>
        </Section>
      )}
      {sizeGuide && sizeGuide.length > 0 && (
        <details className={styles.section}>
          <summary className={styles.summary}>{t("size_guide")}</summary>
          <BlockContent content={sizeGuide} />
        </details>
      )}
      {safetyInformation && (
        <Section heading={t("safety_information")}>
          <p className={styles.text}>{safetyInformation}</p>
        </Section>
      )}
      {manufacturer && hasContent(manufacturer) && (
        <Section heading={t("manufacturer")}>
          <ContactDetails contact={manufacturer} />
        </Section>
      )}
      {euResponsible && hasContent(euResponsible) && (
        <Section heading={t("eu_responsible")}>
          <ContactDetails contact={euResponsible} />
        </Section>
      )}
    </>
  );
}

function hasContent({ name, postalAddress, email, website }: Contact) {
  return Boolean(name || postalAddress || email || website);
}

function Section({
  heading,
  children,
}: {
  heading: string;
  children: ReactNode;
}) {
  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>{heading}</h2>
      {children}
    </section>
  );
}

function ContactDetails({ contact }: { contact: Contact }) {
  const { name, postalAddress, email, website } = contact;

  return (
    <address className={styles.text}>
      {name && <div>{name}</div>}
      {postalAddress && <div>{postalAddress}</div>}
      {email && (
        <div>
          <a href={`mailto:${email}`}>{email}</a>
        </div>
      )}
      {website && (
        <div>
          <a href={website}>{website}</a>
        </div>
      )}
    </address>
  );
}
