import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { CartLines } from '../components/cart/CartLines';
import { PromiseCard } from '../components/cart/PromiseCard';
import { RepairOptions } from '../components/cart/RepairOptions';
import { Stepper } from '../components/cart/Stepper';
import { useCart } from '../context/CartContext';
import { itemKey } from '../lib/cart';
import { SERVICE_RADIUS_KM } from '../lib/location';
import { navigateTo } from '../lib/navigate';
import { TRADE_META } from '../lib/pageMeta';
import { breadcrumbLd, businessLd, serviceLd, useSeo } from '../lib/seo';
import { FITTINGS, PRICE_LABEL, Repair, Trade, repairItem, repairsOf } from '../services/repairCatalog';
import { useServices } from '../services/serviceCatalog';

interface TradePageProps {
  trade: Trade;
  onOpenCustomerAuth: () => void;
  onOpenCustomerDashboard: () => void;
}

export const TradePage: React.FC<TradePageProps> = ({ trade, onOpenCustomerAuth, onOpenCustomerDashboard }) => {
  const meta = TRADE_META[`/services/${trade.slug}`];
  useSeo({
    ...meta,
    jsonLd: [
      businessLd(),
      ...serviceLd().filter((s) => s.serviceType === trade.name),
      breadcrumbLd([
        { name: 'Home', path: '/' },
        { name: 'Services', path: '/services' },
        { name: trade.name, path: meta.path },
      ]),
    ],
  });

  const { items, addItem, decrementItem, groupedByCategory, totalCount } = useCart();
  const isOpen = useServices().some((s) => s.is_active && s.name === trade.category);
  const repairs = useMemo(() => repairsOf(trade.category), [trade.category]);
  const [shown, setShown] = useState<Repair | null>(null);
  const [active, setActive] = useState(repairs[0].key);
  const pills = useRef<HTMLUListElement>(null);
  // A tap on the list wins until the page has scrolled there.
  const heldUntil = useRef(0);

  const goTo = (key: string, behavior: ScrollBehavior) => {
    setActive(key);
    heldUntil.current = Date.now() + 900;
    document.getElementById(key)?.scrollIntoView({ block: 'start', behavior });
  };

  // /services/electrician#light opens at Lights.
  useEffect(() => {
    const key = window.location.hash.slice(1);
    setActive(repairs.some((r) => r.key === key) ? key : repairs[0].key);
    const fitting = FITTINGS.find((f) => f.key === key && f.category === trade.category);
    if (fitting) {
      // Cleared, so a reload does not open it again.
      window.history.replaceState({}, '', window.location.pathname);
      setShown(fitting);
      return;
    }
    if (!repairs.some((r) => r.key === key)) return;
    const timer = window.setTimeout(() => goTo(key, 'instant'), 0);
    return () => window.clearTimeout(timer);
  }, [repairs, trade.category]);

  // The section under the header is the active one.
  useEffect(() => {
    const onScroll = () => {
      if (Date.now() < heldUntil.current) return;
      const line = 240;
      const passed = repairs.filter((r) => (document.getElementById(r.key)?.getBoundingClientRect().top ?? Infinity) <= line);
      setActive((passed[passed.length - 1] ?? repairs[0]).key);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [repairs]);

  // Keeps the active pill in view on phones, without moving the page.
  useEffect(() => {
    const list = pills.current;
    const pill = list?.querySelector<HTMLElement>('[aria-current]');
    if (list && pill) list.scrollTo({ left: pill.offsetLeft - list.clientWidth / 2 + pill.clientWidth / 2, behavior: 'smooth' });
  }, [active]);

  const jump = (key: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    window.history.replaceState({}, '', `#${key}`);
    goTo(key, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');
  };

  const control = (repair: Repair) => {
    const inCart = items.filter((i) => i.categoryId === repair.category && i.serviceId === repair.key);
    const quantity = inCart.reduce((sum, i) => sum + i.quantity, 0);
    const open = () => setShown(repair);
    return (
      <Stepper
        label={repair.label}
        quantity={quantity}
        // With options, only the customer knows which one the plus is for.
        onMore={repair.options ? open : () => addItem(repairItem(repair))}
        onLess={inCart.length === 1 ? () => decrementItem(itemKey(inCart[0])) : open}
      />
    );
  };

  return (
    <div className="nv-site min-h-screen flex flex-col bg-surface text-ink">
      <Navbar compact onOpenCustomerAuth={onOpenCustomerAuth} onOpenCustomerDashboard={onOpenCustomerDashboard} />

      <main id="main-content" className="flex-grow w-full max-w-[1280px] mx-auto lg:px-10 lg:py-8 lg:grid lg:grid-cols-[208px_minmax(0,1fr)_316px] lg:gap-9">
        {/* On phones the wrapper disappears, so the pills can stick for the whole page. */}
        <div className="contents lg:block">
          <div className="contents lg:block lg:sticky lg:top-28">
            <div className="px-4 sm:px-6 lg:px-0 pt-5 lg:pt-0">
              <h1 className="text-[32px] lg:text-4xl font-semibold leading-tight">{trade.name}</h1>
              <p className="mt-0.5 text-base text-ink-secondary">In Chirala, within {SERVICE_RADIUS_KM} km</p>
            </div>
            {isOpen && (
              <nav aria-label={`${trade.name} services`} className="sticky lg:static top-16 md:top-20 z-20 bg-surface border-b border-hairline lg:border-0 mt-1 lg:mt-5">
                <ul ref={pills} className="nv-row relative flex lg:block gap-2 lg:space-y-1 overflow-x-auto px-4 scroll-px-4 sm:px-6 sm:scroll-px-6 lg:px-0 py-3 lg:py-0">
                  {repairs.map((r) => (
                    <li key={r.key} className="shrink-0">
                      <a
                        href={`#${r.key}`}
                        onClick={jump(r.key)}
                        aria-current={active === r.key ? 'true' : undefined}
                        className={`flex items-center gap-3 h-11 px-4 rounded-full border text-base font-medium whitespace-nowrap transition-colors lg:h-auto lg:p-2 lg:rounded-2xl lg:border-0 lg:whitespace-normal lg:leading-tight ${
                          active === r.key
                            ? 'bg-primary text-on-primary border-primary lg:bg-surface-subtle lg:text-ink lg:font-semibold'
                            : 'border-hairline text-ink hover:bg-surface-subtle'
                        }`}
                      >
                        <img src={r.image} alt="" width={96} height={96} className="hidden lg:block w-12 h-12 rounded-xl object-cover" />
                        <span className="lg:hidden">{r.shortNav ?? r.nav}</span>
                        <span className="hidden lg:inline">{r.nav}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
          </div>
        </div>

        <div className="px-4 sm:px-6 lg:px-0">
          {!isOpen && (
            <p className="py-10 text-lg text-ink-secondary">
              {trade.name} visits cannot be booked right now. <a href="/services" className="text-ink underline underline-offset-4">See what is open</a>
            </p>
          )}
          {isOpen &&
            repairs.map((r) => (
              <section
                key={r.key}
                id={r.key}
                aria-labelledby={`${r.key}-title`}
                className="scroll-mt-[132px] md:scroll-mt-[148px] lg:scroll-mt-24 flex gap-4 sm:gap-7 py-5 sm:py-6 lg:first:pt-0 border-b border-hairline"
              >
                <div className="min-w-0 flex-1">
                  <h2 id={`${r.key}-title`} className="text-xl sm:text-[22px] font-semibold leading-tight">{r.label}</h2>
                  <p className="mt-1.5 text-base text-ink-secondary leading-snug">{r.scope}</p>
                  <p className="mt-2.5 text-[15px] font-medium leading-snug">
                    {PRICE_LABEL} <span className="font-normal text-ink-secondary whitespace-nowrap">• ₹0 advance</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setShown(r)}
                    aria-label={`See details: ${r.label}`}
                    className="relative mt-2.5 text-[15px] leading-snug font-semibold underline underline-offset-4 cursor-pointer before:absolute before:-inset-3"
                  >
                    See details
                  </button>
                </div>
                <div className="w-[116px] sm:w-[148px] shrink-0 text-center">
                  <img src={r.image} alt="" width={640} height={640} className="w-full h-[116px] sm:h-32 object-cover rounded-[18px] bg-surface-subtle" />
                  <div className="relative -mt-5 flex justify-center">{control(r)}</div>
                  {r.options && <p className="mt-1 text-sm text-ink-secondary">{r.options.length} options</p>}
                </div>
              </section>
            ))}
          <div className="lg:hidden py-8">
            <PromiseCard />
          </div>
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-28 max-h-[calc(100dvh-8rem)] overflow-y-auto space-y-4">
            <section aria-label="Your cart" className="rounded-[20px] border border-hairline px-[22px] py-5">
              <h2 className="text-xl font-semibold">Your cart</h2>
              {totalCount === 0 ? (
                <p className="mt-2 py-4 text-base text-ink-secondary">No items in your cart</p>
              ) : (
                <>
                  {groupedByCategory.map((g) => (
                    <div key={g.categoryId} className="mt-1">
                      {groupedByCategory.length > 1 && <h3 className="pt-2 text-base text-ink-secondary">{g.categoryName}</h3>}
                      <CartLines items={g.items} />
                    </div>
                  ))}
                  <div className="mt-2 border-t border-hairline" />
                  <button
                    type="button"
                    onClick={() => navigateTo('/book')}
                    className="mt-3.5 w-full h-12 rounded-full bg-primary text-on-primary text-base font-semibold hover:bg-primary-hover transition-colors cursor-pointer"
                  >
                    View cart
                  </button>
                </>
              )}
            </section>
            <PromiseCard />
          </div>
        </aside>
      </main>

      <Footer onOpenCustomerAuth={onOpenCustomerAuth} onOpenCustomerDashboard={onOpenCustomerDashboard} />
      {shown && isOpen && <RepairOptions repair={shown} onClose={() => setShown(null)} />}
    </div>
  );
};
