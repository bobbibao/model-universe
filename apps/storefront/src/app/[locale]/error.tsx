'use client';

import { Button } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';

export default function ErrorPage({
  reset,
}: {
  readonly error: Error & { readonly digest?: string };
  readonly reset: () => void;
}) {
  const t = useTranslations('errorPage');
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center px-4 py-24 text-center">
      <p className="text-title-xxl font-semibold text-danger">{t('badge')}</p>
      <h1 className="mt-3 text-title-lg font-semibold text-navy-950">{t('title')}</h1>
      <p className="mt-3 max-w-md text-base text-muted">{t('body')}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button type="button" variant="primary" onClick={reset}>
          {t('retry')}
        </Button>
        <Button asChild variant="secondary">
          <Link href="/">{t('home')}</Link>
        </Button>
      </div>
    </main>
  );
}
