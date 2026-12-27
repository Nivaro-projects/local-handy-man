import React from 'react';
import { navigateTo } from '../../lib/navigate';

interface HomeLogoProps {
  /** Classes for the white backing the dark logo needs. */
  className?: string;
  imgClassName?: string;
  icon?: boolean;
  /** Icon on phones, full logo from 640px. */
  iconOnPhone?: boolean;
  /** Password reset screens keep themselves open until the page reloads. */
  reload?: boolean;
}

/** The Nivaro logo. Always a link to the home page. */
export const HomeLogo: React.FC<HomeLogoProps> = ({
  className = 'h-11 px-3.5 rounded-xl',
  imgClassName = 'h-7',
  icon = false,
  iconOnPhone = false,
  reload = false,
}) => {
  const handleClick = (e: React.MouseEvent) => {
    // Let the browser handle "open in new tab".
    if (reload || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigateTo('/');
  };

  return (
    <a
      href="/"
      onClick={handleClick}
      aria-label="Nivaro home"
      className={`nv-logo-plate nv-logo-link inline-flex items-center justify-center shrink-0 w-fit ${className}`}
    >
      <picture className="contents">
        {iconOnPhone && (
          <source media="(max-width: 639px)" srcSet="/brand/nivaro-icon-144.webp" width={144} height={144} />
        )}
        <img
          src={icon ? '/brand/nivaro-icon-144.webp' : '/brand/nivaro-logo-horizontal-112.webp'}
          alt="Nivaro"
          className={`w-auto object-contain ${imgClassName}`}
          width={icon ? 144 : 450}
          height={icon ? 144 : 112}
        />
      </picture>
    </a>
  );
};
