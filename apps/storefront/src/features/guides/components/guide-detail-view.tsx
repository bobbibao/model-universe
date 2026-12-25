import { Breadcrumb, formatDate, Icon } from '@mu/ui';
import { localizePath, type Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { textsFor } from '@/i18n/texts';
import type { IGuide } from '../guide';
import { FaqAccordionIsland } from '../islands/faq-accordion.island';

export interface IGuideDetailViewProps {
  readonly locale: Locale;
  readonly guide: IGuide;
}

export const GuideDetailView = ({ locale, guide }: IGuideDetailViewProps) => {
  const t = textsFor(locale, 'guides');
  const tCrumb = textsFor(locale, 'crumbs');
  return (
    <article className="mu-wrap py-10">
      <div className="mx-auto max-w-3xl">
        <Breadcrumb
          ariaLabel={tCrumb('label')}
          items={[
            { label: tCrumb('home'), href: localizePath(locale, '/') },
            { label: tCrumb('guides'), href: localizePath(locale, '/huong-dan') },
            { label: guide.title },
          ]}
          className="mb-4"
        />
        <h1 className="text-title-lg font-semibold leading-tight text-navy-950">{guide.title}</h1>
        <p className="mt-2 text-sm text-muted">
          Model Universe · {t('published')}{' '}
          <time dateTime={guide.published}>{formatDate(guide.published, { locale })}</time>
          {guide.updated === guide.published ? null : (
            <>
              {' '}
              · {t('updated')} <time dateTime={guide.updated}>{formatDate(guide.updated, { locale })}</time>
            </>
          )}
        </p>

        <p className="mt-6 rounded-card border border-ivory-line bg-surface p-5 text-base leading-relaxed text-ink shadow-mu-sm">
          {guide.answer}
        </p>

        {guide.sections.map((section) => (
          <section key={section.heading} className="mt-8">
            <h2 className="text-title-sm font-semibold text-navy-950">{section.heading}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph} className="mt-3 text-base leading-relaxed text-ink-muted">
                {paragraph}
              </p>
            ))}
            {section.list && section.list.length > 0 ? (
              <ul className="mt-3 list-disc space-y-2 pl-6 text-base leading-relaxed text-ink-muted">
                {section.list.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}

        <section className="mt-12" aria-labelledby="guide-questions">
          <h2 id="guide-questions" className="mb-4 text-title-md font-semibold tracking-tight text-navy-950">
            {t('questions')}
          </h2>
          <FaqAccordionIsland
            items={guide.questions.map((item, index) => ({
              id: `${guide.slug}-q-${index + 1}`,
              question: item.question,
              answer: item.answer,
            }))}
          />
        </section>

        <section className="mt-10 rounded-card border border-ivory-line bg-surface p-6 shadow-mu-sm">
          <h2 className="text-title-xsm font-semibold text-navy-950">{t('next')}</h2>
          <ul className="mt-3 space-y-1">
            {guide.related.map((related) => (
              <li key={related.path}>
                <Link
                  href={related.path}
                  className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  <span>{related.label}</span>
                  <Icon name="arrow" size={16} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </article>
  );
};
