import { useEffect } from 'react';

// The address the site really answers on. On a domain change also edit index.html, robots.txt, sitemap.xml
// and llms.txt: tests/seo-public-routes.test.mjs fails until all of them agree.
export const SITE = {
  name: 'Nivaro',
  url: 'https://www.thenivaro.in',
  // Empty until there is an address that receives mail. nivaro.in has no mail server (checked 25 Dec 2026).
  email: '' as string,
  country: 'IN',
  locality: 'Chirala',
  region: 'Andhra Pradesh',
  logoPath: '/brand/nivaro-logo-share.jpg',
  iconPath: '/brand/nivaro-icon-app-512.png',
  opens: '08:00',
  closes: '19:30',
  // Profiles Nivaro owns. Google and AI answers use them to tell this Nivaro from the other businesses with the name.
  sameAs: ['https://www.instagram.com/the_nivaro_28/'],
} as const;

// Consumer law asks for these on the site. Only the founder and their guardian can supply them; never invent one.
export const BUSINESS: { legalName: string; address: string; phone: string; grievanceOfficer: string } = {
  legalName: '',
  address: '',
  phone: '',
  grievanceOfficer: '',
};

// Brand first, so a search for "nivaro" sees the name at the start of the result.
export const HOME_TITLE = 'Nivaro | Electrician & Plumber in Chirala';

export const SERVICE_AREAS = ['Chirala'] as const;

const SERVICES = [
  {
    id: 'electrical-repairs',
    bookingKey: 'electrical',
    name: 'Electrical Repairs',
    serviceType: 'Electrician',
    description:
      'Electrician for switchboards, sockets, MCB breakers, ceiling fans, lighting, wiring faults and appliance connections.',
  },
  {
    id: 'plumbing-repairs',
    bookingKey: 'plumbing',
    name: 'Plumbing Repairs',
    serviceType: 'Plumber',
    description:
      'Plumber for leaking taps, mixers, pipe joints, supply line leaks, blocked drains, sink clearance and overhead tank fittings.',
  },
] as const;

export interface SeoInput {
  title: string;
  description?: string;
  path: string;
  noindex?: boolean;
  jsonLd?: Record<string, unknown>[];
}

const absolute = (path: string) => new URL(path, SITE.url).href;

const businessId = `${SITE.url}/#business`;

const areaServed = SERVICE_AREAS.map((area) => ({
  '@type': 'City',
  name: area,
  containedInPlace: {
    '@type': 'State',
    name: SITE.region,
    containedInPlace: { '@type': 'Country', name: 'India' },
  },
}));

export function businessLd(): Record<string, unknown> {
  return {
    '@type': 'HomeAndConstructionBusiness',
    '@id': businessId,
    name: SITE.name,
    alternateName: 'Nivaro Home Services',
    url: `${SITE.url}/`,
    sameAs: [...SITE.sameAs],
    logo: absolute(SITE.logoPath),
    image: absolute(SITE.logoPath),
    ...(SITE.email ? { email: SITE.email } : {}),
    description:
      'Nivaro Home Services connects households in Chirala, Andhra Pradesh with approved local electricians and plumbers for electrical and plumbing repairs, with an on-site quote before work begins.',
    address: {
      '@type': 'PostalAddress',
      addressLocality: SITE.locality,
      addressRegion: SITE.region,
      addressCountry: SITE.country,
    },
    areaServed,
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
        opens: SITE.opens,
        closes: SITE.closes,
      },
    ],
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Home repair services',
      itemListElement: SERVICES.map((service) => ({
        '@type': 'Offer',
        itemOffered: { '@id': `${SITE.url}/services#${service.id}` },
      })),
    },
  };
}

export function serviceLd(): Record<string, unknown>[] {
  return SERVICES.map((service) => ({
    '@type': 'Service',
    '@id': `${SITE.url}/services#${service.id}`,
    name: service.name,
    serviceType: service.serviceType,
    description: service.description,
    provider: { '@id': businessId },
    areaServed,
    availableChannel: {
      '@type': 'ServiceChannel',
      serviceUrl: `${SITE.url}/services`,
    },
    // Where an AI agent starts a booking. BookPage reads category and problem from the address, and keeps them
    // through the login, which the customer finishes with an SMS code.
    potentialAction: {
      '@type': 'ReserveAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${SITE.url}/book?category=${service.bookingKey}&problem={problem}`,
        actionPlatform: ['https://schema.org/DesktopWebPlatform', 'https://schema.org/MobileWebPlatform'],
      },
    },
  }));
}

export function websiteLd(): Record<string, unknown> {
  return {
    '@type': 'WebSite',
    '@id': `${SITE.url}/#website`,
    url: `${SITE.url}/`,
    name: SITE.name,
    // Google picks the site name shown in results from this. thenivaro.in is how people type it.
    alternateName: ['Nivaro Home Services', 'thenivaro.in'],
    inLanguage: 'en-IN',
    publisher: { '@id': businessId },
  };
}

export function breadcrumbLd(items: { name: string; path: string }[]): Record<string, unknown> {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: absolute(item.path),
    })),
  };
}

export function faqLd(items: { question: string; answer: string }[]): Record<string, unknown> {
  return {
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  };
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function applySeo(seo: SeoInput) {
  const url = absolute(seo.path);
  const image = absolute(SITE.logoPath);
  document.title = seo.title;
  upsertMeta('property', 'og:title', seo.title);
  upsertMeta('property', 'og:url', url);
  upsertMeta('property', 'og:type', 'website');
  upsertMeta('property', 'og:site_name', SITE.name);
  upsertMeta('property', 'og:locale', 'en_IN');
  upsertMeta('property', 'og:image', image);
  upsertMeta('name', 'twitter:card', 'summary');
  upsertMeta('name', 'twitter:title', seo.title);
  upsertMeta('name', 'twitter:image', image);
  upsertMeta('name', 'robots', seo.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large');

  if (seo.description) {
    upsertMeta('name', 'description', seo.description);
    upsertMeta('property', 'og:description', seo.description);
    upsertMeta('name', 'twitter:description', seo.description);
  }

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.rel = 'canonical';
    document.head.appendChild(canonical);
  }
  canonical.href = url;

  // The build writes a copy for crawlers (data-seo-static). Replace it, so the page never carries two.
  document.head.querySelectorAll('script[data-seo-route], script[data-seo-static]').forEach((el) => el.remove());
  if (seo.jsonLd?.length) {
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.dataset.seoRoute = 'true';
    script.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': seo.jsonLd });
    document.head.appendChild(script);
  }
}

/** Applies route metadata + JSON-LD. Pass null when the page owns its own metadata. */
export function useSeo(seo: SeoInput | null): void {
  const serialized = JSON.stringify(seo);
  useEffect(() => {
    const next: SeoInput | null = JSON.parse(serialized);
    if (next) applySeo(next);
  }, [serialized]);
}






