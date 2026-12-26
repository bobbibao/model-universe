import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // The site lives under /admin on the host that also answers /api: the session cookie belongs to one host.
  base: '/admin/',
  plugins: [react(), tailwindcss()],
  server: {
    port: 6051,
    strictPort: true,
    proxy: { '/api': process.env.SHOP_API_URL ?? 'http://localhost:3000' },
  },
});
