import React from 'react';
import { useCart } from '../../context/CartContext';
import { CartItem, itemKey } from '../../lib/cart';
import { Stepper } from './Stepper';

export const CartLines: React.FC<{ items: CartItem[] }> = ({ items }) => {
  const { incrementItem, decrementItem } = useCart();
  return (
    <ul>
      {items.map((item) => {
        const key = itemKey(item);
        return (
          <li key={key} className="flex items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1 leading-snug">
              <p className="text-base font-medium text-ink break-words">{item.name}</p>
              <p className="text-sm text-ink-secondary">{item.variantName ?? item.priceLabel}</p>
            </div>
            <Stepper
              quiet
              label={item.variantName ? `${item.name}, ${item.variantName}` : item.name}
              quantity={item.quantity}
              onMore={() => incrementItem(key)}
              onLess={() => decrementItem(key)}
            />
          </li>
        );
      })}
    </ul>
  );
};
