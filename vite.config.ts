import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { STATIC_PAGES, pageHtml } from './src/lib/pageMeta';
import { SITE } from './src/lib/seo';

/** Writes dist/services.html, dist/404.html and so on. Vercel serves 404.html, with status 404, for unknown addresses. */
const staticPages = (): Plugin => ({
  name: 'nivaro-static-pages',
  apply: 'build',
  writeBundle({ dir }) {
    const html = readFileSync(`${dir}/index.html`, 'utf8');
    for (const page of STATIC_PAGES) writeFileSync(`${dir}${page.path}.html`, pageHtml(html, page, SITE.url));
  },
});

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), staticPages()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    // Code splitting for smaller initial bundle
    rollupOptions: {
      output: {
        manualChunks: {
          // Vendor chunks
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-ui': ['lucide-react'],
          'vendor-supabase': ['@supabase/supabase-js'],
          'vendor-query': ['@tanstack/react-query'],
          // Feature chunks
          'admin': ['src/components/AdminDashboard.tsx'],
          'technician': ['src/components/TechnicianPortal.tsx'],
          'customer': ['src/components/CustomerDashboard.tsx'],
        },
      },
      // Externalize problematic Node.js modules
      external: ['fs', 'path', '@opencode-ai/plugin/tool'],
    },
    // Increase chunk size warning limit
    chunkSizeWarningLimit: 800,
    // Generate source maps for debugging
    sourcemap: false,
    // Minification
    minify: 'esbuild',
    // CSS code splitting
    cssCodeSplit: true,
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
