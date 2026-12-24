'use client';

import { Button } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';

export default function NotFound() {
  const t = useTranslations('notFound');
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center px-4 py-24 text-center">
      <p className="text-sm font-semibold tracking-[0.3em] text-gold-deep">404</p>
      <h1 className="mt-2 text-title-lg font-semibold text-navy-950">{t('title')}</h1>
      <p className="mt-3 text-base text-muted">{t('text')}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button asChild variant="primary">
          <Link href="/">{t('home')}</Link>
        </Button>
        <Button asChild variant="secondary">
          <Link href="/cua-hang">{t('shop')}</Link>
        </Button>
      </div>
    </main>
  );
}
