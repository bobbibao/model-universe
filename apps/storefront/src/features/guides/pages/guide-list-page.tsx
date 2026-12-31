import type { Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { textsFor } from '@/i18n/texts';
import type { IGuide } from '../utils/data';

/** Every guide with its direct answer, so the list itself answers the common questions. */
export const GuideListPage = ({
  guides,
  locale = 'vi',
}: {
  readonly guides: readonly IGuide[];
  readonly locale?: Locale;
}) => {
  const t = textsFor(locale, 'pages.guides');
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 text-slate-800">
      <h1 className="text-3xl font-bold leading-tight text-slate-900">{t('heading')}</h1>
      <p className="mt-3 leading-relaxed">{t('intro')}</p>
      <ul className="mt-8 space-y-5">
        {guides.map(({ slug, title, answer }) => (
          <li key={slug} className="rounded-xl border border-slate-200 p-5">
            <h2 className="text-xl font-semibold text-slate-900">
              <Link href={`/huong-dan/${slug}`} className="hover:underline">
                {title}
              </Link>
            </h2>
            <p className="mt-2 leading-relaxed">{answer}</p>
            <Link
              href={`/huong-dan/${slug}`}
              className="mt-3 inline-block font-medium text-primary hover:underline max-[640px]:-mb-3 max-[640px]:mt-0 max-[640px]:py-3 max-[640px]:text-brand"
            >
              {t('readGuide')} →
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
};
