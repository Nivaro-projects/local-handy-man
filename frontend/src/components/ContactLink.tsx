import React from 'react';
import { SITE } from '../lib/seo';

/** Our email address once SITE.email holds one that receives mail, and the contact page until then. */
export const ContactLink: React.FC<{ className?: string }> = ({ className }) => (
  <a href={SITE.email ? `mailto:${SITE.email}` : '/contact'} className={className}>
    {SITE.email || 'Contact us'}
  </a>
);
