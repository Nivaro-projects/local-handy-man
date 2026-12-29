import React from 'react';
import { ShoppingCart } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { itemKey, servicesText } from '../../lib/cart';
import { rupees, VISIT_CHARGE } from '../../lib/price';
import { PRICE_LABEL, Repair, repairItem } from '../../services/repairCatalog';
import { Tray } from '../ui/Tray';
import { Stepper } from './Stepper';

const Points: React.FC<{ title: string; points: string[] }> = ({ title, points }) => (
  <section className="mt-6">
    <h3 className="text-xl font-semibold">{title}</h3>
    <ul className="mt-2 space-y-2 list-disc pl-5 text-base leading-snug marker:text-ink">
      {points.map((p) => (
        <li key={p}>{p}</li>
      ))}
    </ul>
  </section>
);

export const RepairOptions: React.FC<{ repair: Repair; onClose: () => void }> = ({ repair, onClose }) => {
  const { items, addItem, decrementItem, totalCount } = useCart();
  const options = repair.options ?? [undefined];

  return (
    <Tray
      title={repair.label}
      text={repair.options ? 'Choose what needs fixing' : undefined}
      onClose={onClose}
      footer={(close) =>
        totalCount > 0 && (
          <div className="nv-tray-foot flex items-center gap-4 px-5 sm:px-8 py-3.5 border-t border-hairline bg-surface-elevated">
            <span className="relative shrink-0" aria-hidden="true">
              <ShoppingCart className="w-7 h-7" />
              <span className="absolute -top-2 -right-2 min-w-5 h-5 px-1 rounded-full bg-primary text-on-primary text-[13px] font-semibold flex items-center justify-center">
                {totalCount}
              </span>
            </span>
            <p className="min-w-0 flex-1 leading-snug" role="status">
              <span className="block text-base font-semibold">{servicesText(totalCount)}</span>
              <span className="block text-sm text-ink-secondary">₹0 advance</span>
            </p>
            <button
              type="button"
              onClick={close}
              className="h-12 px-10 rounded-full bg-primary text-on-primary text-base font-semibold hover:bg-primary-hover transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        )
      }
    >
      <ul className="nv-row flex gap-3.5 overflow-x-auto -mx-5 px-5 sm:-mx-8 sm:px-8 scroll-px-5 sm:scroll-px-8 py-1">
        {options.map((option) => {
          const item = repairItem(repair, option);
          const key = itemKey(item);
          return (
            <li key={key} className="w-[232px] sm:w-60 shrink-0 rounded-2xl border border-hairline overflow-hidden flex flex-col">
              <img src={repair.image} alt="" width={640} height={640} className="w-full h-28 sm:h-32 object-cover bg-surface-subtle" />
              <div className="flex-1 flex flex-col p-4">
                <h3 className="text-lg font-semibold leading-snug">{option?.name ?? repair.label}</h3>
                <p className="mt-0.5 text-base text-ink-secondary leading-snug">{option?.detail ?? repair.scope}</p>
                <div className="mt-auto pt-3 flex items-center justify-between gap-2">
                  <span className="text-sm text-ink-secondary leading-tight">{PRICE_LABEL}</span>
                  <Stepper
                    label={option ? `${repair.label}, ${option.name}` : repair.label}
                    quantity={items.find((i) => itemKey(i) === key)?.quantity ?? 0}
                    onMore={() => addItem(item)}
                    onLess={() => decrementItem(key)}
                  />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <Points title="What's included" points={[repair.check, 'One written price for labour and parts']} />
      <Points
        title="Please note"
        points={[...(repair.note ? [repair.note] : []), 'If new parts are needed, they are part of the written price.']}
      />
      <Points
        title="How Nivaro works"
        points={[
          'You agree to the price on your phone, then work starts',
          'You pay the technician after the job',
          `If you refuse the price, you pay ${rupees(VISIT_CHARGE)} for the visit`,
        ]}
      />
    </Tray>
  );
};
