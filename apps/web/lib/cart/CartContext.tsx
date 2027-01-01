"use client";

import {
  createContext,
  useContext,
  useState,
  useCallback,
  useSyncExternalStore,
  ReactNode,
} from "react";
import { CartItem } from "@/types/cart";
import { ProductVariant } from "@/types/product";

const STORAGE_KEY = "nakenmoto-cart-v2";
// Carts under this key hold amounts in kronor or euro, so they are dropped.
const OLD_STORAGE_KEY = "nakenmoto-cart";

const EMPTY_ITEMS: CartItem[] = [];

/**
 * localStorage-backed cart store.
 *
 * The cart lives in an external store rather than in component state hydrated
 * from an effect: `useSyncExternalStore` renders the (empty) server snapshot
 * during hydration and swaps in the persisted items immediately afterwards,
 * so there is no SSR mismatch and no setState inside an effect.
 */
const listeners = new Set<() => void>();

let cachedRaw: string | null = null;
let cachedItems: CartItem[] = EMPTY_ITEMS;

function parseItems(raw: string | null): CartItem[] {
  if (!raw) return EMPTY_ITEMS;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CartItem[]) : EMPTY_ITEMS;
  } catch {
    return EMPTY_ITEMS;
  }
}

function subscribe(listener: () => void): () => void {
  try {
    localStorage.removeItem(OLD_STORAGE_KEY);
  } catch {}
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Must be referentially stable while the stored value is unchanged, hence the
 * raw-string cache.
 */
function getSnapshot(): CartItem[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    raw = null;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedItems = parseItems(raw);
  }
  return cachedItems;
}

function getServerSnapshot(): CartItem[] {
  return EMPTY_ITEMS;
}

function setStoredItems(updater: (prev: CartItem[]) => CartItem[]): void {
  const next = updater(getSnapshot());
  cachedItems = next;
  cachedRaw = JSON.stringify(next);
  try {
    localStorage.setItem(STORAGE_KEY, cachedRaw);
  } catch {}
  listeners.forEach((listener) => listener());
}

interface CartContextValue {
  items: CartItem[];
  addItem: (
    product: CartItem["product"] & { id: string },
    variant: ProductVariant,
    quantity?: number
  ) => void;
  removeItem: (productId: string, size: string) => void;
  updateQuantity: (productId: string, size: string, quantity: number) => void;
  clearCart: () => void;
  cartCount: number;
  /** In öre, for display only. */
  cartTotalOre: number;
  isDrawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}

export function CartProvider({ children }: { children: ReactNode }) {
  const items = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const addItem = useCallback(
    (
      product: CartItem["product"] & { id: string },
      { size, stock }: ProductVariant,
      quantity = 1
    ) => {
      if (stock <= 0) return;
      const { id, ...productData } = product;
      setStoredItems((prev) => {
        const existing = prev.find(
          (i) => i.productId === id && i.size === size
        );
        const item: CartItem = {
          productId: id,
          size,
          quantity: Math.min((existing?.quantity ?? 0) + quantity, stock),
          stock,
          product: productData,
        };
        return existing
          ? prev.map((i) => (i === existing ? item : i))
          : [...prev, item];
      });
      setIsDrawerOpen(true);
    },
    []
  );

  const removeItem = useCallback((productId: string, size: string) => {
    setStoredItems((prev) =>
      prev.filter((i) => !(i.productId === productId && i.size === size))
    );
  }, []);

  const updateQuantity = useCallback(
    (productId: string, size: string, quantity: number) => {
      if (quantity <= 0) {
        removeItem(productId, size);
        return;
      }
      setStoredItems((prev) =>
        prev.map((i) =>
          i.productId === productId && i.size === size
            ? { ...i, quantity: Math.min(quantity, i.stock) }
            : i
        )
      );
    },
    [removeItem]
  );

  const clearCart = useCallback(() => setStoredItems(() => EMPTY_ITEMS), []);
  const openDrawer = useCallback(() => setIsDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);

  const cartCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const cartTotalOre = items.reduce(
    (sum, i) => sum + i.product.priceOre * i.quantity,
    0
  );

  return (
    <CartContext.Provider
      value={{
        items,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        cartCount,
        cartTotalOre,
        isDrawerOpen,
        openDrawer,
        closeDrawer,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}
