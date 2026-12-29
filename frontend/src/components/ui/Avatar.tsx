import React, { useEffect, useState } from 'react';

const initials = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return [words[0], words.length > 1 ? words[words.length - 1] : ''].map((w) => (w ? Array.from(w)[0] : '')).join('').toUpperCase();
};

/** A person's round photo, or their initials when there is none or it does not load. */
export const Avatar: React.FC<{ name: string; url?: string | null; className: string }> = ({ name, url, className }) => {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [url]);
  return url && !broken ? (
    <img src={url} alt={`Photo of ${name}`} onError={() => setBroken(true)} className={`shrink-0 rounded-full object-cover border border-hairline ${className}`} />
  ) : (
    <span aria-hidden="true" className={`shrink-0 rounded-full grid place-items-center bg-surface-subtle border border-hairline text-ink font-semibold ${className}`}>{initials(name)}</span>
  );
};
