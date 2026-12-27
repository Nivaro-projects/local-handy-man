import { fileURLToPath } from 'node:url';

export default {
  plugins: {
    // Named here because npm runs from the top folder, where Tailwind would not find it.
    tailwindcss: { config: fileURLToPath(new URL('./tailwind.config.js', import.meta.url)) },
    autoprefixer: {},
  },
}
