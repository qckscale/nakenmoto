export interface ProductImage {
  _key: string;
  url: string;
  alt: string | null;
  lqip: string;
}

export interface Collection {
  _id: string;
  title: string;
  slug: string;
  description: string;
  image: string | null;
}

// Content from Sanity
export interface ProductContent {
  _id: string;
  name: string;
  slug: string;
  images: ProductImage[] | null;
  collection: { title: string; slug: string } | null;
}

/** Any part can be empty in Sanity. */
export interface Contact {
  name: string | null;
  postalAddress: string | null;
  email: string | null;
  website?: string | null;
}

// Content that only the product page reads
export interface ProductDetails {
  description: any[] | null;
  material: string | null;
  care: string | null;
  sizeGuide: any[] | null;
  safetyInformation: string | null;
  manufacturer: (Contact & { euResponsible: Contact | null }) | null;
}

// Price and stock from Supabase. Amounts are integers in öre.
export interface ProductVariant {
  size: string;
  sku: string | null;
  stock: number;
}

export interface Offer {
  priceOre: number;
  /** The lowest price of the last 30 days. Set only when the price is reduced. */
  previousLowestOre: number | null;
  variants: ProductVariant[];
}

// Combined for display
export interface Product extends ProductContent {
  images: ProductImage[];
  /** null means not for sale. */
  offer: Offer | null;
}

export type ProductWithDetails = Product & ProductDetails;
