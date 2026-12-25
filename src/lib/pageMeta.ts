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
  title: 'Electrician & Plumber Services | Nivaro',
  description:
    'Book an electrician or plumber for switchboards, fans, wiring, leaking taps, pipe joints and blocked drains. Approved local technicians, on-site quotes.',
};

export const NOT_FOUND_META: PageMeta = {
  path: '/404',
  title: 'Page not found | Nivaro',
  description: 'This page does not exist on Nivaro.',
  noindex: true,
};

export const STATIC_PAGES: PageMeta[] = [SERVICES_META, NOT_FOUND_META];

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
