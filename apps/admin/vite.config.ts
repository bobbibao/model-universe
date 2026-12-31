import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type ProxyOptions } from 'vite';

const COOKIE = '__Host-mu_admin=';
const PLAIN_COOKIE = 'dev-mu_admin=';

/**
 * Safari keeps no `Secure` cookie of http://localhost, as other browsers do, so nobody could stay signed in there. For
 * Safari alone, and only on this server for development, the cookie goes by another name and without `Secure`.
 */
const keepSafariSignedIn: ProxyOptions['configure'] = (proxy) => {
  proxy.on('proxyReq', (request, { headers }) => {
    if (headers.cookie?.includes(PLAIN_COOKIE)) {
      request.setHeader('cookie', headers.cookie.replace(PLAIN_COOKIE, COOKIE));
    }
  });
  proxy.on('proxyRes', ({ headers }, request) => {
    const browser = request.headers['user-agent'] ?? '';
    if (!browser.includes('Safari/') || browser.includes('Chrome/')) return;
    headers['set-cookie'] &&= headers['set-cookie'].map((cookie) =>
      cookie.startsWith(COOKIE) ? cookie.replace(COOKIE, PLAIN_COOKIE).replace(/; *Secure/i, '') : cookie,
    );
  });
};

export default defineConfig({
  // The site lives under /admin on the host that also answers /api: the session cookie belongs to one host.
  base: '/admin/',
  plugins: [react(), tailwindcss()],
  server: {
    port: 6051,
    strictPort: true,
    proxy: {
      '/api': {
        target: process.env.SHOP_API_URL ?? 'http://localhost:3000',
        changeOrigin: true,
        configure: keepSafariSignedIn,
      },
    },
  },
});
