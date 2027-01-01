import type { Metadata } from 'next';
import { useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { Mascot } from '@/components/brand/mascot';
import { Link } from '@/i18n/navigation';

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations('notFound');
  return {
    title: t('title'),
    description: t('text'),
    robots: { index: false, follow: false },
  };
};

export default function NotFound() {
  const t = useTranslations('notFound');
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
      <Mascot size={176} />
      <p className="mt-6 text-sm font-semibold tracking-[0.3em] text-[#b8924a]">404</p>
      <h1 className="mt-2 text-3xl font-semibold">{t('title')}</h1>
      <p className="mt-3 text-body dark:text-store-muted">{t('text')}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-4">
        <Link href="/" className="rounded-md bg-brand px-6 py-3 font-semibold text-brand-ink hover:bg-brand-hover">
          {t('home')}
        </Link>
        <Link
          href="/cua-hang"
          className="rounded-md bg-gray px-6 py-3 font-semibold text-black hover:opacity-90 dark:bg-store-card dark:text-store-text"
        >
          {t('shop')}
        </Link>
      </div>
    </div>
  );
}
