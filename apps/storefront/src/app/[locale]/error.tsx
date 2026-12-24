'use client';

import { reportPageError } from '@mu/api-client';
import { Button } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Link } from '@/i18n/navigation';

export default function ErrorPage({
  error,
  reset,
}: {
  readonly error: Error & { readonly digest?: string };
  readonly reset: () => void;
}) {
  const t = useTranslations('errorPage');
  const [reference, setReference] = useState<string>();
  useEffect(() => {
    // Next.js hides the message of a failure on the server; the digest finds it in the log.
    const detail = [error.digest, error.stack].filter(Boolean).join('\n');
    setReference(reportPageError({ message: error.message, code: 'PAGE_CRASH', detail }));
  }, [error]);
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 py-24 text-center">
      <p className="text-title-xxl font-semibold text-danger">{t('badge')}</p>
      <h1 className="mt-3 text-title-lg font-semibold text-navy-950">{t('title')}</h1>
      <p className="mt-3 max-w-md text-base text-muted">{t('body')}</p>
      {reference && <p className="mt-2 text-sm text-muted">{t('reference', { reference })}</p>}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button type="button" variant="primary" onClick={reset}>
          {t('retry')}
        </Button>
        <Button asChild variant="secondary">
          <Link href="/">{t('home')}</Link>
        </Button>
      </div>
    </div>
  );
}
