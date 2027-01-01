// @ts-check
import fs from 'fs';
import path from 'path';
import assert from 'assert';

console.log('========================================================================');
console.log('  PUBLIC SEO ROUTES, INDEXING BOUNDARY & STRUCTURED DATA TEST SUITE');
console.log('========================================================================\n');

let passedTests = 0;
let totalTests = 0;

function runTest(name, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  PASS: ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

const read = (relativePath) => fs.readFileSync(path.resolve(relativePath), 'utf-8');

// One address everywhere, or Google is told the real site is a copy of another one.
const LIVE = read('frontend/src/lib/seo.ts').match(/url: '([^']+)'/)?.[1];

console.log('Suite 1: Crawl boundaries');

runTest('every file names the same live address', () => {
  for (const file of ['frontend/index.html', 'frontend/public/robots.txt', 'frontend/public/sitemap.xml', 'frontend/public/llms.txt']) {
    const found = new Set(read(file).match(/https:\/\/(?:www\.)?(?:thenivaro\.in|nivaro\.in|[a-z0-9-]+\.vercel\.app)/g));
    assert.deepStrictEqual([...found], [LIVE], `${file} names another address`);
  }
});

runTest('an unknown address is a real 404, and every app route still opens', () => {
  const { rewrites } = JSON.parse(read('vercel.json'));
  assert.ok(!rewrites.some((r) => r.source.includes('(.*)') || r.source.includes('(?!')), 'no catch-all rewrite');
  const app = rewrites.find((r) => r.destination === '/index.html').source;
  for (const route of ['technician', 'customer', 'login', 'book', 'reset-password', 'accept-invite']) {
    assert.ok(app.includes(route), `/${route} would be a 404`);
  }
  assert.ok(rewrites.some((r) => r.source === '/services'), '/services would be a 404');
  assert.ok(!app.includes('admin'), '/admin must answer 404 like any unknown address');
});

runTest('robots.txt blocks every private shell and points at the sitemap', () => {
  const robots = read('frontend/public/robots.txt');
  assert.ok(!robots.includes('admin'), 'robots.txt is public, so it must not name the admin page');
  for (const route of ['/app', '/tech', '/technician', '/customer', '/login', '/reset-password']) {
    assert.ok(robots.includes(`Disallow: ${route}`), `robots.txt must disallow ${route}`);
  }
  // Google listed /book, which opens the login page. It must be able to read the noindex there to drop it.
  assert.ok(!robots.includes('/book'), 'robots.txt must not block /book');
  assert.ok(robots.includes(`Sitemap: ${LIVE}/sitemap.xml`), 'robots.txt must reference the sitemap');
});

runTest('sitemap.xml lists only the public marketing URLs', () => {
  const sitemap = read('frontend/public/sitemap.xml');
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const info = ['about', 'contact', 'pricing', 'privacy', 'terms', 'refund', 'cookies'];
  assert.deepStrictEqual(locs, [`${LIVE}/`, `${LIVE}/services`, `${LIVE}/services/electrician`, `${LIVE}/services/plumber`, ...info.map((p) => `${LIVE}/${p}`)]);
  const rule = JSON.parse(read('vercel.json')).rewrites.find((r) => r.destination === '/:page.html');
  const meta = read('frontend/src/lib/pageMeta.ts');
  for (const p of info) {
    assert.ok(rule.source.includes(p), `/${p} would be a 404`);
    assert.ok(meta.includes(`'/${p}': [`), `/${p} has no title`);
  }
});

runTest('vercel.json sends X-Robots-Tag noindex for private paths', () => {
  const vercel = JSON.parse(read('vercel.json'));
  const rule = vercel.headers.find((entry) =>
    entry.headers.some((header) => header.key === 'X-Robots-Tag' && header.value.includes('noindex'))
  );
  assert.ok(rule, 'vercel.json needs an X-Robots-Tag noindex rule');
  for (const route of ['app', 'tech', 'technician', 'customer', 'login', 'book']) {
    assert.ok(rule.source.includes(route), `X-Robots-Tag rule must cover ${route}`);
  }
});

console.log('\nSuite 2: Route metadata');

runTest('App.tsx marks private shells noindex and routes /services to the catalog page', () => {
  const app = read('frontend/src/App.tsx');
  assert.ok(app.includes('const PRIVATE_SEO'), 'App.tsx must define PRIVATE_SEO');
  assert.ok(/PRIVATE_SEO[\s\S]*noindex: true/.test(app), 'PRIVATE_SEO must set noindex');
  assert.ok(app.includes("currentPath === '/services'"), 'App.tsx must detect /services');
  assert.ok(app.includes('<ServicesCatalogPage'), 'App.tsx must render ServicesCatalogPage');
});

runTest('index.html carries canonical and absolute OG URLs', () => {
  const html = read('frontend/index.html');
  assert.ok(html.includes('<link rel="canonical" href="https://www.thenivaro.in/" />'), 'canonical missing');
  assert.ok(html.includes('name="geo.placename" content="Chirala"'), 'geo.placename missing');
  assert.ok(html.includes('content="IN-AP"'), 'geo.region missing');
  assert.ok(html.includes('property="og:url" content="https://www.thenivaro.in/"'), 'absolute og:url missing');
  assert.ok(html.includes('property="og:image" content="https://www.thenivaro.in/brand/nivaro-logo-share.jpg"'), 'absolute og:image missing');
  assert.ok(html.includes('name="twitter:image" content="https://www.thenivaro.in/brand/nivaro-logo-share.jpg"'), 'absolute twitter:image missing');
  assert.ok(html.includes('content="index, follow'), 'default robots directive missing');
});

runTest('homepage H1 targets local intent', () => {
  const hero = read('frontend/src/components/Hero.tsx');
  const h1 = hero.match(/<h1[^>]*>\s*([\s\S]*?)<\/h1>/);
  assert.ok(h1, 'Hero must render an h1');
  // The founder chose this wording on 29 Dec 2026, so the visible headline no longer names the trade.
  assert.equal(h1[1].trim(), 'Local services at your home door', 'Hero h1 must keep the founder\'s wording');
  // The page sent to search engines still has to name the service and the town.
  const staticH1 = read('frontend/src/lib/staticSeo.ts').match(/<h1>([^<]*)<\/h1>/);
  assert.ok(staticH1 && /electrician/i.test(staticH1[1]) && /chirala/i.test(staticH1[1]), 'static h1 must name the service and Chirala');
});

console.log('\nSuite 3: Structured data');

runTest('business JSON-LD is a local business with area, hours and no invented ratings', () => {
  const seo = read('frontend/src/lib/seo.ts');
  assert.ok(seo.includes("'HomeAndConstructionBusiness'"), 'LocalBusiness subtype missing');
  assert.ok(seo.includes('areaServed'), 'areaServed missing');
  assert.ok(seo.includes("addressLocality: SITE.locality"), 'Chirala locality missing from PostalAddress');
  assert.ok(seo.includes("addressRegion: SITE.region"), 'Andhra Pradesh region missing from PostalAddress');
  assert.ok(seo.includes('openingHoursSpecification'), 'opening hours missing');
  assert.ok(!seo.includes('aggregateRating'), 'must not publish an unverified aggregateRating');
  assert.ok(!seo.includes('reviewCount'), 'must not publish unverified review counts');
});

runTest('service catalog page exposes H1, breadcrumbs and FAQ structured data', () => {
  const page = read('frontend/src/pages/ServicesCatalogPage.tsx');
  assert.ok(page.includes('useSeo(CATALOG_SEO)'), 'catalog page must apply its own metadata');
  assert.ok(page.includes('breadcrumbLd('), 'catalog page must emit breadcrumbs');
  assert.ok(page.includes('faqLd(FAQS)'), 'catalog page must emit FAQPage data');
  assert.ok(/<h1[^>]*>[\s\S]*?Electrical/.test(page), 'catalog page needs an intent-led h1');
  assert.ok(/<h1[^>]*>[\s\S]*?Chirala/.test(page), 'catalog h1 must name Chirala');
});

runTest('homepage JSON-LD includes the visible FAQ answers', () => {
  const app = read('frontend/src/App.tsx');
  assert.ok(app.includes('faqLd(HOME_FAQS)'), 'homepage must emit FAQPage data for the visible questions');
  const help = read('frontend/src/components/TrustSupport.tsx');
  assert.ok(help.includes("from '../lib/homeFaqs'"), 'the visible FAQs must come from lib/homeFaqs.ts');
  const faqs = read('frontend/src/lib/homeFaqs.ts');
  assert.ok(faqs.includes("'What is Nivaro?'"), 'the brand question answers "what is nivaro" for search and AI answers');
  assert.ok(!faqs.includes('react'), 'homeFaqs.ts must stay free of React so the build can read it');
});

console.log('\nSuite 4: Brand search and crawlers that do not run JavaScript');

runTest('the home title starts with the brand name', () => {
  const seo = read('frontend/src/lib/seo.ts');
  assert.ok(seo.includes("HOME_TITLE = 'Nivaro | "), 'HOME_TITLE must start with Nivaro');
  assert.ok(read('frontend/src/App.tsx').includes('title: HOME_TITLE'), 'App.tsx must use HOME_TITLE');
  assert.ok(read('frontend/index.html').includes('<title>Nivaro | '), 'index.html title must start with Nivaro');
});

runTest('WebSite data names the site Nivaro and the business links its own profiles', () => {
  const seo = read('frontend/src/lib/seo.ts');
  assert.ok(/'@type': 'WebSite'[\s\S]*name: SITE\.name[\s\S]*alternateName/.test(seo), 'WebSite needs name and alternateName');
  assert.ok(seo.includes('sameAs: [...SITE.sameAs]'), 'business JSON-LD must carry sameAs');
});

runTest('the build writes structured data and text into the HTML, and the app replaces it', () => {
  const vite = read('frontend/vite.config.ts');
  assert.ok(vite.includes('crawlerHtml(html, null)'), 'index.html must get crawler content');
  assert.ok(vite.includes('crawlerHtml(pageHtml('), 'static pages must get crawler content');
  const seo = read('frontend/src/lib/seo.ts');
  assert.ok(seo.includes('script[data-seo-static]'), 'the app must remove the build copy so a page never has two');
  const staticSeo = read('frontend/src/lib/staticSeo.ts');
  assert.ok(staticSeo.includes('<noscript>'), 'text must sit outside #root, or the blank-page repair thinks the app loaded');
});

runTest('llms.txt tells this Nivaro apart from the others', () => {
  const llms = read('frontend/public/llms.txt');
  assert.ok(llms.includes('unrelated businesses also use the name Nivaro'), 'llms.txt needs the disambiguation line');
  assert.ok(llms.includes('Chirala'), 'llms.txt must name Chirala');
});

runTest('agents can find where a booking starts and what they cannot do', () => {
  const seo = read('frontend/src/lib/seo.ts');
  assert.ok(seo.includes("'@type': 'ReserveAction'"), 'services need a ReserveAction');
  assert.ok(seo.includes('/book?category=${service.bookingKey}'), 'the action must use the address BookPage reads');
  const book = read('frontend/src/pages/BookPage.tsx');
  assert.ok(book.includes("params.get('category')") && book.includes("params.get('problem')"), 'BookPage must read category and problem');
  assert.ok(/electrical: 'Electrical Repairs'/.test(book) && /plumbing: 'Plumbing Repairs'/.test(book), 'short category names must still work');
  const llms = read('frontend/public/llms.txt');
  assert.ok(llms.includes('## For AI agents'), 'llms.txt needs the agent section');
  assert.ok(llms.includes('Only the customer can finish a booking'), 'llms.txt must say the SMS step is the customer\'s');
});

console.log('\n========================================================================');
console.log(`  ${passedTests}/${totalTests} SEO TESTS PASSED`);
console.log('========================================================================');
