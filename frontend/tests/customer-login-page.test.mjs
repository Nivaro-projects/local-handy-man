/**
 * Local Handyman - Customer Split-Screen Login UI Test Suite
 *
 * Verifies:
 * 1. The shared screen (auth/AuthShell): form on the left, photo on the right from 1024px, one column on phones.
 * 2. Colours come from tokens, no shouting labels, no red.
 * 3. Form: +91 mobile number field, plain button names, no demo login.
 * 4. Each login has its own photo and an honest caption.
 * 5. Route integration in App.tsx:
 *    - /login route detection and rendering.
 *    - Navbar and MyBookingsPreview "Sign In" integration targeting /login.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..', '..');

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const CYAN = '\x1b[36m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

let passed = 0;
let total = 0;

function assert(condition, message) {
  total++;
  if (condition) {
    console.log(`  ${GREEN}✓ PASS${RESET}: ${message}`);
    passed++;
  } else {
    console.error(`  ${RED}✗ FAIL${RESET}: ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
}

async function runLoginTests() {
  console.log(`\n${BOLD}${CYAN}========================================================================${RESET}`);
  console.log(`${BOLD}${CYAN}  CUSTOMER SPLIT-SCREEN LOGIN UI TEST SUITE   ${RESET}`);
  console.log(`${BOLD}${CYAN}========================================================================${RESET}\n`);

  // =========================================================================
  // SUITE 1: COMPONENT INTEGRITY & ROUTING IN APP.TSX
  // =========================================================================
  console.log(`${BOLD}Suite 1: Component File Existence & App.tsx Route Integration${RESET}`);

  const loginPagePath = path.join(rootDir, 'frontend', 'src', 'components', 'LoginPage.tsx');
  const appPath = path.join(rootDir, 'frontend', 'src', 'App.tsx');
  const shellContent = fs.readFileSync(path.join(rootDir, 'frontend', 'src', 'components', 'auth', 'AuthShell.tsx'), 'utf8');

  assert(fs.existsSync(loginPagePath), 'frontend/src/components/LoginPage.tsx exists');
  for (const scene of ['customer', 'technician', 'admin']) {
    assert(fs.existsSync(path.join(rootDir, 'frontend', 'public', 'images', 'login', `${scene}.webp`)), `${scene} login photo exists`);
  }

  const appContent = fs.readFileSync(appPath, 'utf8');
  assert(appContent.includes("import('./components/LoginPage')"), 'App.tsx loads LoginPage when it is needed');
  assert(appContent.includes("currentPath === '/login'") || appContent.includes("currentPath.startsWith('/login')"), 'App.tsx recognizes /login route');
  assert(appContent.includes('<LoginPage'), 'App.tsx renders <LoginPage /> on /login');
  assert(appContent.includes('handleOpenCustomerLogin'), 'App.tsx defines handleOpenCustomerLogin handler for navigation');

  // =========================================================================
  // SUITE 2: SPLIT-SCREEN 50/50 LAYOUT & RESPONSIVENESS
  // =========================================================================
  console.log(`\n${BOLD}Suite 2: 50/50 Split-Screen Grid & Responsive Layout${RESET}`);

  const loginContent = fs.readFileSync(loginPagePath, 'utf8');

  assert(loginContent.includes('<AuthShell'), 'LoginPage uses the shared login screen');
  assert(/lg:grid-cols-/.test(shellContent), 'Two columns on desktop, one on phones');
  assert(shellContent.includes('<HomeLogo'), 'The logo on the login screen links to the home page');
  assert(shellContent.includes('useSoundMuted'), 'Sounds have a visible switch');

  // =========================================================================
  // SUITE 3: BRAND PALETTE & PILL-SHAPED INPUT STYLING
  // =========================================================================
  console.log(`\n${BOLD}Suite 3: Brand Palette & Pill-Shaped Input Styling${RESET}`);

  // Colours come from the shared tokens, so dark mode works everywhere
  assert(!/#[0-9A-Fa-f]{6}/.test(loginContent), 'LoginPage has no hard-coded colours');
  assert(!/\buppercase\b|tracking-wide/.test(loginContent), 'LoginPage has no shouting labels');

  // Primary CTA uses the theme token; the retired orange must not come back
  assert(
    loginContent.includes('bg-primary') && !/#E27D60|#E59838/i.test(loginContent),
    'LoginPage uses the primary theme colour for CTA buttons, not terracotta or amber'
  );

  // =========================================================================
  // SUITE 4: LEFT COLUMN FORM SPECIFICATIONS & AUTHENTICATION
  // =========================================================================
  console.log(`\n${BOLD}Suite 4: Left Column Form Requirements & Copy Invariants${RESET}`);

  assert(loginContent.includes("'Log in to book'"), 'LoginPage explains why Book now opened it');
  assert(loginContent.includes("(params.get('next') || '').startsWith('/book')"), 'Coming from Book now opens straight on the form');
  assert(/htmlFor="mobile-input"[^>]*>\s*Mobile number/.test(loginContent), 'Mobile number field is labelled');
  assert(
    loginContent.includes('+91') && loginContent.includes('Enter your number'),
    'LoginPage features +91 country code prefix and "Enter your number" placeholder'
  );
  assert(loginContent.includes("'Create account' : 'Send code'"), 'The button says what happens next');
  assert(
    !loginContent.includes('or continue with'),
    'LoginPage no longer shows the orphaned "or continue with" divider'
  );
  assert(
    !loginContent.includes('Quick Demo Login'),
    'LoginPage no longer exposes the "Quick Demo Login" button'
  );
  assert(
    loginContent.includes('Need a repair?') && loginContent.includes('Book a service'),
    'LoginPage features bottom link: "Need a repair? Book a service"'
  );

  // =========================================================================
  // SUITE 5: RIGHT COLUMN VISUAL SHOWCASE SPECIFICATIONS
  // =========================================================================
  console.log(`\n${BOLD}Suite 5: Right Column Showcase, Floating Card & Local Copy${RESET}`);

  assert(shellContent.includes('/images/login/'), 'The photo comes from public/images/login');
  assert(!(loginContent + shellContent).includes('handyman-showcase'), 'The old picture is gone');
  assert(shellContent.includes('You see the price before any work starts'), 'The caption states the quote policy');
  assert(!/Paparajuthota|Kothapeta/.test(loginContent), 'No fixed list of areas');

  // =========================================================================
  // SUITE 6: QUICK DEMO LOGIN SERVICE INTEGRATION
  // =========================================================================
  console.log(`\n${BOLD}Suite 6: Quick Demo Login Service Integration${RESET}`);

  const customerServicePath = path.join(rootDir, 'frontend', 'src', 'services', 'customerService.ts');
  const authServicePath = path.join(rootDir, 'frontend', 'src', 'services', 'authService.ts');

  const customerServiceContent = fs.readFileSync(customerServicePath, 'utf8');
  const authServiceContent = fs.readFileSync(authServicePath, 'utf8');

  assert(
    customerServiceContent.includes('loginDemoCustomer()'),
    'customerService.ts exposes loginDemoCustomer()'
  );
  assert(
    authServiceContent.includes('loginDemoCustomer()'),
    'authService.ts exposes loginDemoCustomer()'
  );
  assert(
    !loginContent.includes('customerService.loginDemoCustomer()'),
    'LoginPage no longer invokes the demo login service'
  );

  console.log(`\n${BOLD}${GREEN}========================================================================${RESET}`);
  console.log(`${BOLD}${GREEN}  ALL ${total} CUSTOMER LOGIN UI VERIFICATION TESTS PASSED!             ${RESET}`);
  console.log(`${BOLD}${GREEN}========================================================================${RESET}\n`);
}

runLoginTests().catch((err) => {
  console.error(`\n${RED}${BOLD}Test suite failed:${RESET}`, err);
  process.exit(1);
});
