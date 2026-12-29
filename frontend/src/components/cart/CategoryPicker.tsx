import React from 'react';
import { goToBooking, navigateTo } from '../../lib/navigate';
import { servicePicture, useServices } from '../../services/serviceCatalog';
import { TRADES } from '../../services/repairCatalog';
import { Tray } from '../ui/Tray';

/** Fitting work that is already in the repair list: "Lights" covers a new fitting, "Water tank" its connection. */
const INSTALLATIONS = [
  { name: 'Light fitting', image: '/images/repairs/light.webp', category: 'Electrical Repairs', href: '/services/electrician#light' },
  { name: 'Water tank', image: '/images/repairs/tank.webp', category: 'Plumbing Repairs', href: '/services/plumber#tank' },
];

interface Tile {
  name: string;
  image?: string;
  href: string;
  /** A service the admin added has no page of its own, so it goes straight to the booking. */
  book?: string;
}

const Tiles: React.FC<{ title: string; tiles: Tile[]; onPick: () => void }> = ({ title, tiles, onPick }) => (
  <section className="mt-4 first:mt-1">
    <h3 className="text-xl font-semibold">{title}</h3>
    <ul className="mt-3 grid grid-cols-3 sm:grid-cols-4 gap-3.5 sm:gap-5">
      {tiles.map((tile) => (
        <li key={tile.name}>
          <a
            href={tile.href}
            onClick={(e) => {
              if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              onPick();
              if (tile.book) goToBooking(tile.book);
              else navigateTo(tile.href);
            }}
            className="group block text-center"
          >
            {tile.image ? (
              <img src={tile.image} alt="" width={480} height={480} className="w-full aspect-square object-cover rounded-2xl bg-surface-subtle" />
            ) : (
              <span className="block w-full aspect-square rounded-2xl bg-surface-subtle" />
            )}
            <span className="block mt-2 text-base font-medium leading-tight group-hover:underline underline-offset-4">{tile.name}</span>
          </a>
        </li>
      ))}
    </ul>
  </section>
);

export const CategoryPicker: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const open = useServices().filter((s) => s.is_active);
  const isOpen = (category: string) => open.some((s) => s.name === category);

  const repairs: Tile[] = [
    ...TRADES.filter((t) => isOpen(t.category)).map((t) => ({
      name: t.name,
      image: servicePicture(t.category),
      href: `/services/${t.slug}`,
    })),
    ...open
      .filter((s) => !TRADES.some((t) => t.category === s.name))
      .map((s) => ({ name: s.name, image: servicePicture(s.name), href: '/book', book: s.name })),
  ];
  const installations = INSTALLATIONS.filter((i) => isOpen(i.category));

  return (
    <Tray title="What needs fixing?" onClose={onClose}>
      {repairs.length > 0 && <Tiles title="Home repairs" tiles={repairs} onPick={onClose} />}
      {installations.length > 0 && <Tiles title="Home installations" tiles={installations} onPick={onClose} />}
    </Tray>
  );
};
