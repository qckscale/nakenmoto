export interface CartItem {
  productId: string;
  size: string;
  quantity: number;
  /** Stock when the item was last added. The quantity never goes above it. */
  stock: number;
  product: {
    name: string;
    slug: string;
    /**
     * In öre, and for display only. The checkout (phase 19) sends product id,
     * size and quantity, and the server reads the real price.
     */
    priceOre: number;
    image: string | null;
  };
}
