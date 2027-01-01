import { formatDate } from '@mu/ui';
import { FaqList } from '@/components/faq/faq-list';
import type { Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { textsFor } from '@/i18n/texts';
import { getStorefrontEnv } from '@/lib/shop/env';
import type { IGuide } from '../utils/data';

const CRUMB = 'hover:underline max-[640px]:-my-3 max-[640px]:inline-block max-[640px]:py-3';

/** The direct answer first, which a search or an AI answer quotes; then the sections, the questions and what to see. */
export const GuideDetailPage = ({ guide, locale = 'vi' }: { readonly guide: IGuide; readonly locale?: Locale }) => {
  const { hasAssistant } = getStorefrontEnv();
  const t = textsFor(locale, 'pages.guides');
  const tCrumbs = textsFor(locale, 'crumbs');
  const tCommon = textsFor(locale, 'common');

  return (
    <article className="mx-auto max-w-3xl px-4 py-10 text-slate-800">
      <nav aria-label={tCommon('breadcrumb')} className="mb-4 text-sm text-slate-500">
        <Link href="/" className={CRUMB}>
          {tCrumbs('home')}
        </Link>
        {' / '}
        <Link href="/huong-dan" className={CRUMB}>
          {tCrumbs('guides')}
        </Link>
      </nav>
      <h1 className="text-3xl font-bold leading-tight text-slate-900">{guide.title}</h1>
      <p className="mt-2 text-sm text-slate-500">
        Model Universe · {t('updated')}{' '}
        <time dateTime={guide.updated}>{formatDate(`${guide.updated}T00:00:00Z`, { locale })}</time>
      </p>
      <p className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-5 text-lg leading-relaxed">{guide.answer}</p>

      {guide.sections.map(({ heading, paragraphs, list }) => (
        <section key={heading} className="mt-8">
          <h2 className="text-xl font-semibold text-slate-900">{heading}</h2>
          {paragraphs.map((paragraph) => (
            <p key={paragraph} className="mt-3 leading-relaxed">
              {paragraph}
            </p>
          ))}
          {list ? (
            <ul className="mt-3 list-disc space-y-2 pl-6 leading-relaxed">
              {list.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          ) : null}
        </section>
      ))}

      <section className="mt-12" aria-labelledby="guide-questions">
        <h2 id="guide-questions" className="mb-4 text-2xl font-medium tracking-tight text-slate-900">
          {t('faq')}
        </h2>
        <FaqList items={guide.questions.map((item, index) => ({ id: String(index + 1), ...item }))} />
      </section>

      <section className="mt-10 rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-semibold text-slate-900">{t('seeNext')}</h2>
        <ul className="mt-3 space-y-2">
          {guide.related
            .filter(({ path }) => hasAssistant || path !== '/assistant')
            .map(({ label, path }) => (
              <li key={path}>
                <Link
                  href={path}
                  className="font-medium text-primary hover:underline max-[640px]:text-brand max-[640px]:-my-3 max-[640px]:inline-block max-[640px]:py-3"
                >
                  {label} →
                </Link>
              </li>
            ))}
        </ul>
      </section>
    </article>
  );
};
