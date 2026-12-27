import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

const skeletonSrc = fs.readFileSync(path.join(rootDir, 'frontend/src/components/ui/Skeleton.tsx'), 'utf8');
const offlineSrc = fs.readFileSync(path.join(rootDir, 'frontend/src/components/ui/OfflineState.tsx'), 'utf8');
const hookSrc = fs.readFileSync(path.join(rootDir, 'frontend/src/hooks/useNetworkStatus.ts'), 'utf8');
const cssSrc = fs.readFileSync(path.join(rootDir, 'frontend/src/index.css'), 'utf8');
const appSrc = fs.readFileSync(path.join(rootDir, 'frontend/src/App.tsx'), 'utf8');

assert.ok(skeletonSrc.includes('nivaro-shimmer'), 'Skeleton must use subtle shimmer class');
assert.ok(skeletonSrc.includes("variant === 'dashboard'") && skeletonSrc.includes("variant === 'table'"), 'PageSkeleton must cover home, services, dashboard, and table');
assert.ok(offlineSrc.includes("You&rsquo;re currently offline") && offlineSrc.includes('Retry'), 'OfflineBanner must show offline message and Retry button');
assert.ok(offlineSrc.includes('<PageSkeleton'), 'OfflineBanner must show PageSkeleton while retrying');
assert.ok(hookSrc.includes('inFlightRef.current') && hookSrc.includes('AbortController'), 'useNetworkStatus must prevent duplicate simultaneous retries and abort timeouts');
assert.ok(hookSrc.includes("navigator.onLine") && hookSrc.includes("addEventListener('offline'"), 'useNetworkStatus must listen to online/offline events');
assert.ok(cssSrc.includes('@keyframes nivaroShimmer') && cssSrc.includes('prefers-reduced-motion: reduce'), 'CSS must define reduced-motion-safe shimmer animation');
assert.ok(appSrc.includes('useNetworkStatus') && appSrc.includes('<PageSkeleton') && appSrc.includes('<OfflineBanner'), 'App.tsx must integrate skeletons and OfflineBanner');

console.log('ALL NETWORK & SKELETON CHECKS PASSED');
