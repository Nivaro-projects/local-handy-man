import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function localApi(): Plugin {
  return {
    name: 'local-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url || '';
        if (!url.startsWith('/api/location/') && url.split('?')[0] !== '/api/surveys') {
          next();
          return;
        }

        const parsed = new URL(url, 'http://localhost');
        const route = parsed.pathname;
        const handlerPath =
          route === '/api/location/approx'
            ? '/api/location/approx.mjs'
            : route === '/api/location/reverse'
              ? '/api/location/reverse.mjs'
              : route === '/api/surveys'
                ? '/api/surveys.mjs'
                : null;
        if (!handlerPath) {
          next();
          return;
        }

        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(Buffer.from(chunk));
        const raw = Buffer.concat(chunks).toString('utf8');
        const vercelReq = {
          method: req.method,
          headers: req.headers,
          query: Object.fromEntries(parsed.searchParams.entries()),
          body: raw ? JSON.parse(raw) : undefined,
        };
        const vercelRes = {
          statusCode: 200,
          setHeader(name: string, value: string) {
            res.setHeader(name, value);
          },
          status(code: number) {
            this.statusCode = code;
            res.statusCode = code;
            return this;
          },
          end(body?: string) {
            res.end(body);
          },
        };

        try {
          const mod = await server.ssrLoadModule(handlerPath);
          await mod.default(vercelReq, vercelRes);
        } catch (error) {
          console.error('local api failed:', error);
          res.statusCode = 500;
          res.end(JSON.stringify({ error: 'Local API failed.' }));
        }
      });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), localApi()],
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
