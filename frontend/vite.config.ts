import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { STATIC_PAGES, pageHtml } from './src/lib/pageMeta';
import { SITE } from './src/lib/seo';
import { crawlerHtml } from './src/lib/staticSeo';

/** Writes dist/services.html, dist/404.html and so on. Vercel serves 404.html, with status 404, for unknown addresses. */
const staticPages = (): Plugin => ({
  name: 'nivaro-static-pages',
  apply: 'build',
  writeBundle({ dir }) {
    const html = readFileSync(`${dir}/index.html`, 'utf8');
    writeFileSync(`${dir}/index.html`, crawlerHtml(html, null));
    // The electrician and plumber pages sit below /services.
    mkdirSync(`${dir}/services`, { recursive: true });
    for (const page of STATIC_PAGES) {
      writeFileSync(`${dir}${page.path}.html`, crawlerHtml(pageHtml(html, page, SITE.url), page));
    }
  },
});

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), staticPages()],
  // .env.local and dist stay in the top folder, where Vercel looks for them.
  envDir: '..',
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    // Code splitting for smaller initial bundle
    rollupOptions: {
      output: {
        // Libraries only. Naming app screens here made Rollup put shared code inside them, so the home page
        // downloaded the whole admin console and customer account.
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-dom/client'],
          'vendor-supabase': ['@supabase/supabase-js'],
        },
      },
    },
  },
  server: {
    watch: {
      ignored: ['**/.agents/**', '**/.claude/**'],
    },
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
});
