import React from 'react';

const MAP_LINK = /https:\/\/www\.google\.com\/maps\?q=-?\d+\.\d+,-?\d+\.\d+/;

/** Shows a saved address. A location pin inside it becomes a link that opens Google Maps. */
export const AddressText: React.FC<{ address: string }> = ({ address }) => {
  const link = address.match(MAP_LINK)?.[0];
  if (!link) return <>{address}</>;
  const text = address.replace(link, '').trim();
  return (
    <>
      {text && `${text} `}
      <a href={link} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline underline-offset-2">
        Open in Maps
      </a>
    </>
  );
};
