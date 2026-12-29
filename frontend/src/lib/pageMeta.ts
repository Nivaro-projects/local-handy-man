/**
 * Titles and descriptions of public pages with their own address. vite.config.ts also writes them into a separate
 * HTML file per page, because WhatsApp, Facebook and most AI crawlers read the HTML without running the app.
 */
export interface PageMeta {
  path: string;
  title: string;
  description: string;
  noindex?: boolean;
}

export const SERVICES_META: PageMeta = {
  path: '/services',
  title: 'Electrician & Plumber Services in Chirala | Nivaro',
  description:
    'Book an electrician or plumber in Chirala for switchboards, fans, wiring, leaking taps, pipe joints and blocked drains. Approved local technicians, on-site quotes.',
};

/** One page for each kind of technician. services/repairCatalog.ts holds what is on them. */
export const TRADE_META: Record<string, PageMeta> = {
  '/services/electrician': {
    path: '/services/electrician',
    title: 'Electrician in Chirala | Nivaro',
    description:
      'Book an electrician in Chirala for switches, sockets, ceiling fans, lights, MCBs and wiring. You see the price before work starts and pay after the job.',
  },
  '/services/plumber': {
    path: '/services/plumber',
    title: 'Plumber in Chirala | Nivaro',
    description:
      'Book a plumber in Chirala for taps, mixers, pipe leaks, blocked drains and water tanks. You see the price before work starts and pay after the job.',
  },
};

export const NOT_FOUND_META: PageMeta = {
  path: '/404',
  title: 'Page not found | Nivaro',
  description: 'This page does not exist on Nivaro.',
  noindex: true,
};

const INFO = {
  '/about': ['About Nivaro Home Services in Chirala', 'Nivaro is a new local service that brings an approved electrician or plumber to homes in and around Chirala, Andhra Pradesh.'],
  '/contact': ['Contact Nivaro Home Services in Chirala', 'How to reach Nivaro in Chirala about a booking, a complaint or your data. We answer every day from 8:00 AM to 7:30 PM.'],
  '/pricing': ['Electrician & Plumber Pricing in Chirala | Nivaro', 'Booking is free. The technician checks the fault, tells you the cost of labour and parts, and you pay after the job.'],
  '/privacy': ['Privacy policy | Nivaro Home Services Chirala', 'What Nivaro collects, why, who sees it, and how you delete it.'],
  '/terms': ['Terms and conditions | Nivaro Chirala', 'The rules for using Nivaro to book an electrician or plumber in Chirala.'],
  '/refund': ['Cancellation and refunds | Nivaro Chirala', 'Cancelling before the visit is free. If you refuse the price after the fault is checked, the visit costs ₹99.'],
  '/cookies': ['Cookies and storage | Nivaro', 'What the Nivaro website saves in your browser, and how to remove it.'],
} as const;

/** Saved with each booking as proof of what the customer agreed to. Change it when /terms or /privacy change. */
export const POLICY_VERSION = '2026-12-27.2';

export type InfoPath = keyof typeof INFO;

export const INFO_META = Object.fromEntries(
  Object.entries(INFO).map(([path, [title, description]]) => [path, { path, title, description }]),
) as Record<InfoPath, PageMeta>;

export const STATIC_PAGES: PageMeta[] = [SERVICES_META, ...Object.values(TRADE_META), ...Object.values(INFO_META), NOT_FOUND_META];

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** The built index.html with one page's title, description and address in it. */
export function pageHtml(html: string, page: PageMeta, origin: string): string {
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  const url = `${origin}${page.path}`;
  const put = (from: RegExp, to: string) => {
    if (!from.test(html)) throw new Error(`index.html has no ${from}, so ${page.path} would get the home page's details`);
    html = html.replace(from, (_, before, after) => `${before}${to}${after}`);
  };
  put(/(<title>)[^<]*(<\/title>)/, title);
  for (const key of ['name="description"', 'property="og:description"', 'name="twitter:description"']) {
    put(new RegExp(`(<meta ${key} content=")[^"]*(")`), description);
  }
  for (const key of ['property="og:title"', 'name="twitter:title"']) {
    put(new RegExp(`(<meta ${key} content=")[^"]*(")`), title);
  }
  put(/(<meta property="og:url" content=")[^"]*(")/, url);
  put(/(<link rel="canonical" href=")[^"]*(")/, url);
  if (page.noindex) put(/(<meta name="robots" content=")[^"]*(")/, 'noindex, nofollow');
  return html;
}
