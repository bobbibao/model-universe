import { watchPageErrors } from '@mu/api-client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import { routes, warmPages } from './app/routes';
import { applyAppearance } from './features/appearance/utils/appearance';
import './index.css';

// Before the first paint, so that a dark page does not open white.
applyAppearance();

watchPageErrors({ scripts: '/admin/assets/' });

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no #root.');

const router = createBrowserRouter(routes, { basename: '/admin' });

createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);

// Not beside what the first page itself needs.
const WARM_AFTER_MS = 2500;
if (import.meta.env.PROD) setTimeout(() => void warmPages(), WARM_AFTER_MS);
