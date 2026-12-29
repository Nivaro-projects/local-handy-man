import React, { useRef } from 'react';
import { useCart } from '../../context/CartContext';
import { servicesText } from '../../lib/cart';
import { navigateTo } from '../../lib/navigate';

interface CartBarProps {
  /** The page also has the bottom dock, so the bar sits above it. */
  aboveDock?: boolean;
  /** The laptop service page shows the whole cart beside the list. */
  phoneOnly?: boolean;
}

/** "View cart", in reach on every browsing page while the cart has something in it. */
export const CartBar: React.FC<CartBarProps> = ({ aboveDock = false, phoneOnly = false }) => {
  const { totalCount, groupedByCategory } = useCart();
  const shown = totalCount > 0;
  // The last cart stays on the bar while it slides away.
  const last = useRef({ totalCount, groupedByCategory });
  if (shown) last.current = { totalCount, groupedByCategory };
  const { totalCount: n, groupedByCategory: groups } = last.current;
  const [first] = groups;

  return (
    <>
      {/* Lets the end of the page scroll clear of the bar. */}
      {shown && <div aria-hidden="true" className={`h-20 bg-surface-subtle ${phoneOnly ? 'lg:hidden' : ''}`} />}
      <section
        aria-label="Your cart"
        inert={!shown}
        className={`nv-site nv-cart-bar ${shown ? 'nv-cart-bar-on' : ''} fixed z-30 left-4 right-4 mx-auto max-w-[480px] flex items-center gap-3 p-2.5 rounded-[22px] bg-surface-elevated text-ink border border-hairline shadow-[0_10px_40px_-8px_rgba(0,0,0,0.28)] ${
          aboveDock ? 'bottom-[88px] sm:bottom-[104px]' : 'bottom-4'
        } ${phoneOnly ? 'lg:hidden' : ''}`}
      >
        {first && (
          <>
            {first.categoryThumbnail && (
              <img src={first.categoryThumbnail} alt="" width={96} height={96} className="w-12 h-12 rounded-xl object-cover shrink-0" />
            )}
            <p className="min-w-0 flex-1 leading-snug" role="status">
              <span className="block text-[17px] font-semibold truncate">{groups.length > 1 ? 'Multiple services' : first.categoryName}</span>
              <span className="block text-sm text-ink-secondary truncate">{servicesText(n)}<span className="sm:hidden">, ₹0 advance</span></span>
            </p>
            <span className="hidden sm:block text-sm text-ink-secondary whitespace-nowrap">₹0 advance</span>
            <button
              type="button"
              onClick={() => navigateTo('/book')}
              className="h-12 px-[18px] rounded-full bg-primary text-on-primary text-base font-semibold hover:bg-primary-hover transition-colors cursor-pointer shrink-0"
            >
              View cart
            </button>
          </>
        )}
      </section>
    </>
  );
};
