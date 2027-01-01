'use client';

import { reportPageError } from '@mu/api-client';
import { useTranslations } from 'next-intl';
import { useEffect, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Link } from '@/i18n/navigation';
import '@/styles/components/error-page.css';

const subscribeNoop = () => () => undefined;
const useIsClient = (): boolean =>
  useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );

export default function ErrorPage({
  error,
  reset,
}: {
  readonly error: Error & { readonly digest?: string };
  readonly reset: () => void;
}) {
  const t = useTranslations('errorPage');
  const isClient = useIsClient();
  useEffect(() => {
    // Next.js hides the message of a failure on the server; the digest finds it in the log.
    const detail = [error.digest, error.stack].filter(Boolean).join('\n');
    reportPageError({ message: error.message, code: 'PAGE_CRASH', detail });
  }, [error]);
  const content = (
    <main className="page-error flex min-h-screen flex-col items-center justify-center bg-white px-4 text-center text-black dark:bg-store dark:text-store-text">
      <p className="text-6xl font-extrabold text-danger">{t('badge')}</p>
      <h1 className="mt-4 text-3xl font-bold">{t('title')}</h1>
      <p className="mt-3 text-body dark:text-store-muted">{t('body')}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-4">
        <button
          type="button"
          onClick={reset}
          className="rounded-md bg-brand px-6 py-3 font-semibold text-brand-ink hover:bg-brand-hover"
        >
          {t('retry')}
        </button>
        <Link
          href="/"
          className="rounded-md bg-gray px-6 py-3 font-semibold text-black hover:opacity-90 dark:bg-store-card dark:text-store-text"
        >
          {t('home')}
        </Link>
      </div>
    </main>
  );
  return isClient ? createPortal(content, document.body) : content;
}
