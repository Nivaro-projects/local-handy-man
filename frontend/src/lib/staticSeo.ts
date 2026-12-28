/**
 * Written into the built HTML by vite.config.ts. Google runs the app, but most AI crawlers (ChatGPT, Perplexity,
 * Claude) and link previews read only the HTML, which is an empty <div id="root"> without this. The text repeats
 * what the page shows; never add a claim here that the visible page does not make.
 */
import { HOME_FAQS } from './homeFaqs';
import type { PageMeta } from './pageMeta';
import { SITE, businessLd, faqLd, serviceLd, websiteLd } from './seo';

const esc = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// JSON inside <script> must not contain "</script>".
const ldScript = (graph: Record<string, unknown>[]) =>
  `<script type="application/ld+json" data-seo-static>${JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': graph,
  }).replace(/</g, '\\u003c')}</script>`;

function homeText(): string {
  const faqs = HOME_FAQS.map((faq) => `<h3>${esc(faq.question)}</h3><p>${esc(faq.answer)}</p>`).join('');
  return [
    '<h1>Nivaro: electrician and plumber at your door in Chirala</h1>',
    `<p>Nivaro Home Services sends approved local electricians and plumbers to homes within 10 km of the centre of ${SITE.locality}, ${SITE.region}. The technician checks the fault and gives one price for labour and parts before work starts. You pay the technician after the job. Open every day from 8:00 AM to 7:30 PM.</p>`,
    '<h2>Services</h2><ul>',
    '<li>Electrical repairs: switchboards, sockets, MCB breakers, ceiling fans, lighting, wiring faults and appliance connections.</li>',
    '<li>Plumbing repairs: leaking taps, mixers, pipe joints, supply line leaks, blocked drains, sinks and overhead tank fittings.</li>',
    '</ul><p>AC repair and carpentry are coming later and cannot be booked yet.</p>',
    `<h2>Questions</h2>${faqs}`,
    `<p><a href="${SITE.url}/services">Services</a> · <a href="${SITE.url}/pricing">Pricing</a> · <a href="${SITE.url}/about">About</a> · <a href="${SITE.url}/contact">Contact</a></p>`,
  ].join('');
}

function pageText(page: PageMeta): string {
  return `<h1>${esc(page.title)}</h1><p>${esc(page.description)}</p><p><a href="${SITE.url}/">Nivaro home page</a></p>`;
}

/** The built HTML for one public page, with structured data in the head and readable text for crawlers. */
export function crawlerHtml(html: string, page: PageMeta | null): string {
  if (page?.noindex) return html;
  const graph = page ? [businessLd(), websiteLd()] : [businessLd(), ...serviceLd(), websiteLd(), faqLd(HOME_FAQS)];
  const text = page ? pageText(page) : homeText();
  if (!html.includes('</head>') || !html.includes('<div id="root"')) {
    throw new Error('index.html has no </head> or root div, so crawlers would get an empty page');
  }
  return html
    .replace('</head>', `    ${ldScript(graph)}\n  </head>`)
    .replace('<div id="root"', `<noscript>${text}</noscript>\n    <div id="root"`);
}
