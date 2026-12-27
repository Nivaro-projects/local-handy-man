import React, { useState } from 'react';
import { primaryButton, quietButton } from './parts';

/** A link with the two ways people here send one: copy, or WhatsApp. */
export const ShareLink: React.FC<{ link: string; message: string; label: string }> = ({ link, message, label }) => {
  const [copied, setCopied] = useState<'yes' | 'no' | ''>('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied('yes');
    } catch {
      setCopied('no');
    }
  };
  return (
    <div className="space-y-3">
      <input
        readOnly
        aria-label={label}
        value={link}
        onFocus={(e) => e.target.select()}
        className="w-full h-12 px-5 rounded-full bg-surface-subtle border border-hairline text-base text-ink"
      />
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primaryButton} onClick={() => void copy()}>{copied === 'yes' ? 'Copied' : 'Copy link'}</button>
        <a className={quietButton} href={`https://wa.me/?text=${encodeURIComponent(`${message} ${link}`)}`} target="_blank" rel="noopener noreferrer">
          Send on WhatsApp
        </a>
      </div>
      <p role="status" className="text-base text-ink-secondary">{copied === 'no' && 'Your browser blocked copying. Press and hold the link to copy it.'}</p>
    </div>
  );
};
