import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { CART_KEY, CartGroup, CartItem, add, change, count, group, itemKey, parse } from '../lib/cart';

interface Cart {
  items: CartItem[];
  addItem: (item: Omit<CartItem, 'quantity'>) => void;
  /** Adds the item only if the cart does not have it yet. */
  addOnce: (item: Omit<CartItem, 'quantity'>) => void;
  /** These take the key from itemKey(item). */
  incrementItem: (key: string) => void;
  decrementItem: (key: string) => void;
  removeItem: (key: string) => void;
  clearCart: () => void;
  totalCount: number;
  groupedByCategory: CartGroup[];
}

const CartContext = createContext<Cart | null>(null);

const read = () => {
  try {
    return parse(localStorage.getItem(CART_KEY));
  } catch {
    return [];
  }
};

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartItem[]>(read);

  useEffect(() => {
    try {
      const text = JSON.stringify(items);
      if (localStorage.getItem(CART_KEY) !== text) localStorage.setItem(CART_KEY, text);
    } catch {
      // Private windows can refuse storage; the cart then lasts until the page closes.
    }
  }, [items]);

  // Another tab changed the cart.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === CART_KEY || e.key === null) setItems(read());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const addItem = useCallback((item: Omit<CartItem, 'quantity'>) => setItems((list) => add(list, item)), []);
  const addOnce = useCallback(
    (item: Omit<CartItem, 'quantity'>) =>
      setItems((list) => (list.some((i) => itemKey(i) === itemKey(item)) ? list : add(list, item))),
    []
  );
  const incrementItem = useCallback((key: string) => setItems((list) => change(list, key, 1)), []);
  const decrementItem = useCallback((key: string) => setItems((list) => change(list, key, -1)), []);
  const removeItem = useCallback((key: string) => setItems((list) => list.filter((i) => itemKey(i) !== key)), []);
  const clearCart = useCallback(() => setItems([]), []);

  const value = useMemo(
    () => ({
      items,
      addItem,
      addOnce,
      incrementItem,
      decrementItem,
      removeItem,
      clearCart,
      totalCount: count(items),
      groupedByCategory: group(items),
    }),
    [items, addItem, addOnce, incrementItem, decrementItem, removeItem, clearCart]
  );
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

export function useCart(): Cart {
  const cart = useContext(CartContext);
  if (!cart) throw new Error('useCart needs CartProvider');
  return cart;
}
