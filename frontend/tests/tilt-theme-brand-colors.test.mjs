import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (rel) => fs.readFileSync(path.resolve(rel), 'utf8');

let passed = 0;
const check = (name, fn) => {
  fn();
  passed++;
  console.log(`  PASS: ${name}`);
};

console.log('Tilt3D, Brand Color Cleanup & Theme System Tests\n');

const tilt = read('frontend/src/components/ui/Tilt3D.tsx');
check('Tilt3D preserves desktop mouse handlers', () => {
  assert.ok(tilt.includes('onMouseMove={handleMouseMove}'));
  assert.ok(tilt.includes('onMouseLeave={resetTilt}'));
});
check('Tilt3D supports single-touch drag with multi-touch & scroll safety', () => {
  assert.ok(tilt.includes('onTouchStart={handleTouchStart}'));
  assert.ok(tilt.includes('onTouchMove={handleTouchMove}'));
  assert.ok(tilt.includes('onTouchEnd={handleTouchEnd}'));
  assert.ok(tilt.includes('onTouchCancel={handleTouchEnd}'));
  assert.ok(tilt.includes('e.touches.length !== 1'));
  // 'pan-y' would block sideways swiping of the repair rows and pinch zoom.
  assert.ok(tilt.includes("touchAction: 'manipulation'"));
});
check('Only the banner, repair pictures, town text and footer lean', () => {
  for (const file of ['components/Hero', 'components/Services', 'components/PlatformBenefits', 'components/Footer', 'pages/ServicesCatalogPage']) {
    assert.ok(read(`frontend/src/${file}.tsx`).includes('<Tilt3D'), `${file} has no 3D tilt`);
  }
});
check('The other home sections stay steady: bold text or buttons come forward instead', () => {
  for (const file of ['HowItWorks', 'TrustSupport']) {
    const src = read(`frontend/src/components/${file}.tsx`);
    assert.ok(!src.includes('Tilt3D') && src.includes('<Pop3D') && src.includes('nv-pop'), file);
  }
  for (const file of ['MyBookingsPreview', 'TechnicianJoinSection']) {
    const src = read(`frontend/src/components/${file}.tsx`);
    assert.ok(!src.includes('Tilt3D') && src.includes('nv-push'), file);
  }
  assert.ok(read('frontend/src/components/PlatformBenefits.tsx').includes('nv-push'), 'Check my location is a 3D button');
});
check('The banner can be dragged, and a drag over Book now is not a click', () => {
  const hero = read('frontend/src/components/HeroBanner.tsx');
  assert.ok(hero.includes('onPointerMove={handlePointerMove}') && hero.includes('onPointerCancel={handlePointerEnd}'));
  assert.ok(hero.includes('justDragged.current') && hero.includes('onClickCapture'));
  assert.ok(hero.includes('Previous highlight') && hero.includes('Next highlight'));
});
check('Tilt3D uses rAF throttling, transformOrigin, spring reset, and reduced motion', () => {
  assert.ok(tilt.includes('requestAnimationFrame'));
  assert.ok(tilt.includes('transformOrigin:'));
  assert.ok(tilt.includes('cubic-bezier(0.22, 1, 0.36, 1)'));
  assert.ok(tilt.includes('prefers-reduced-motion: reduce'));
});
check('Tilt3D handles optional DeviceOrientation without auto-prompting on iOS', () => {
  assert.ok(tilt.includes('deviceorientation'));
  assert.ok(tilt.includes('requestTiltGyroscopePermission'));
  assert.ok(tilt.includes("typeof ctor.requestPermission === 'function') return;"));
});

const navbar = read('frontend/src/components/Navbar.tsx');
const techJoin = read('frontend/src/components/TechnicianJoinSection.tsx');
const booking = read('frontend/src/components/BookingSection.tsx');
const catalog = read('frontend/src/pages/ServicesCatalogPage.tsx');
const customerDash = read('frontend/src/components/CustomerDashboard.tsx');

check('No blue backgrounds remain on Book Service CTAs', () => {
  for (const [label, src] of [
    ['Navbar', navbar],
    ['TechnicianJoinSection', techJoin],
    ['BookingSection', booking],
    ['ServicesCatalogPage', catalog],
    ['CustomerDashboard', customerDash],
  ]) {
    assert.ok(!src.includes('bg-[#0071E3]'), `${label} still has bg-[#0071E3]`);
    assert.ok(!src.includes('bg-[#0077ED]'), `${label} still has bg-[#0077ED]`);
    assert.ok(!src.includes('bg-cta'), `${label} still has bg-cta`);
  }
});

check('Primary CTAs use the theme primary colour', () => {
  assert.ok(techJoin.includes('bg-primary'));
  assert.ok(booking.includes('bg-primary'));
  assert.ok(read('frontend/src/components/BottomDock.tsx').includes('bg-primary'));
});

const themeCtx = read('frontend/src/context/ThemeContext.tsx');
const indexHtml = read('frontend/index.html');

check('ThemeContext defaults to system, persists preference, and listens to OS changes', () => {
  assert.ok(themeCtx.includes("const DEFAULT_THEME: ThemeMode = 'system'"));
  assert.ok(themeCtx.includes("const THEME_STORAGE_KEY = 'nivaro_theme'"));
  assert.ok(themeCtx.includes("matchMedia('(prefers-color-scheme: dark)')"));
  assert.ok(themeCtx.includes("document.documentElement.classList.contains('dark')"));
  assert.ok(themeCtx.includes('<ThemeContext.Provider value={{ theme, setTheme, resolvedTheme }}>'));
});

check('index.html applies theme before paint to avoid FOUC', () => {
  assert.ok(indexHtml.includes("localStorage.getItem('nivaro_theme')"));
  assert.ok(indexHtml.includes("document.documentElement.classList.add('dark')"));
});

check('Navbar exposes accessible System / Light / Dark radiogroup on mobile', () => {
  assert.ok(navbar.includes('role="radiogroup"'));
  assert.ok(navbar.includes("label: 'System'"));
  assert.ok(navbar.includes("label: 'Light'"));
  assert.ok(navbar.includes("label: 'Dark'"));
});

console.log(`\n${passed} tilt/brand/theme regression checks passed.`);
