import { Badge, Breadcrumb, formatDate, Icon } from '@mu/ui';
import { localizePath, type Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { textsFor } from '@/i18n/texts';
import type { IGuide } from '../guide';

export interface IGuidesListViewProps {
  readonly locale: Locale;
  readonly guides: readonly IGuide[];
}

export const GuidesListView = ({ locale, guides }: IGuidesListViewProps) => {
  const t = textsFor(locale, 'guides');
  const tCrumb = textsFor(locale, 'crumbs');
  return (
    <div className="mu-wrap py-10">
      <div className="mx-auto max-w-3xl">
        <Breadcrumb
          ariaLabel={tCrumb('label')}
          items={[{ label: tCrumb('home'), href: localizePath(locale, '/') }, { label: tCrumb('guides') }]}
          className="mb-4"
        />
        <h1 className="text-title-lg font-semibold tracking-tight text-navy-950">{t('title')}</h1>
        <p className="mt-3 text-base leading-relaxed text-muted">{t('intro')}</p>

        <ul className="mt-8 space-y-5">
          {guides.map((guide) => (
            <li
              key={guide.slug}
              className="rounded-card border border-ivory-line bg-surface p-6 shadow-mu-sm transition-shadow hover:shadow-mu-md"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="brand" appearance="soft" size="sm">
                  <time dateTime={guide.updated}>{formatDate(guide.updated, { locale })}</time>
                </Badge>
              </div>
              <h2 className="mt-3 text-title-sm font-semibold text-navy-950">
                <Link
                  href={`/huong-dan/${guide.slug}`}
                  className="hover:text-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  {guide.title}
                </Link>
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-muted">{guide.answer}</p>
              <Link
                href={`/huong-dan/${guide.slug}`}
                className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                <span>{t('read')}</span>
                <Icon name="arrow" size={16} />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
