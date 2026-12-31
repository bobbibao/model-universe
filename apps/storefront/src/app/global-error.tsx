'use client';

import { reportPageError } from '@mu/api-client';
import { useEffect, useSyncExternalStore } from 'react';

const TEXTS = {
  vi: {
    badge: 'Lỗi',
    title: 'Đã có lỗi xảy ra',
    body: 'Vui lòng thử lại. Nếu lỗi vẫn tiếp diễn, hãy quay lại sau.',
    retry: 'Thử lại',
    home: 'Về trang chủ',
  },
  en: {
    badge: 'Error',
    title: 'Something went wrong',
    body: 'Please try again. If it keeps happening, come back a little later.',
    retry: 'Try again',
    home: 'Back to home',
  },
} as const;

const subscribeNoop = () => () => undefined;
const useErrorLocale = (): 'vi' | 'en' =>
  useSyncExternalStore(
    subscribeNoop,
    () => (globalThis.location.pathname === '/en' || globalThis.location.pathname.startsWith('/en/') ? 'en' : 'vi'),
    () => 'vi',
  );

/** Last-resort boundary when `[locale]/layout.tsx` itself fails, so neither NextIntl nor layout CSS is available. */
export default function GlobalError({
  error,
  reset,
}: {
  readonly error: Error & { readonly digest?: string };
  readonly reset: () => void;
}) {
  const locale = useErrorLocale();
  const copy = TEXTS[locale];

  useEffect(() => {
    const detail = [error.digest, error.stack].filter(Boolean).join('\n');
    reportPageError({ message: error.message, code: 'PAGE_CRASH', detail });
  }, [error]);

  return (
    <html lang={locale}>
      <body
        style={{ margin: 0, fontFamily: 'system-ui, -apple-system, sans-serif', background: '#fff', color: '#102a43' }}
      >
        <main
          style={{
            minHeight: '100vh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.5rem',
            textAlign: 'center',
          }}
        >
          <p style={{ margin: 0, fontSize: '3.5rem', fontWeight: 800, color: '#dc2626' }}>{copy.badge}</p>
          <h1 style={{ margin: '1rem 0 0', fontSize: '1.875rem', fontWeight: 700 }}>{copy.title}</h1>
          <p style={{ margin: '0.75rem 0 0', maxWidth: '32rem', color: '#475569' }}>{copy.body}</p>
          <div style={{ marginTop: '2rem', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '1rem' }}>
            <button
              type="button"
              onClick={reset}
              style={{
                border: 0,
                borderRadius: '0.375rem',
                background: '#102a43',
                color: '#fff',
                padding: '0.75rem 1.5rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {copy.retry}
            </button>
            <a
              href={`/${locale}`}
              style={{
                borderRadius: '0.375rem',
                background: '#f1f5f9',
                color: '#0f172a',
                padding: '0.75rem 1.5rem',
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              {copy.home}
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
