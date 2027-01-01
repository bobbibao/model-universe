import { type JSX, type ReactNode } from 'react';
import { Icon } from '../../atoms/icon';
import { cn } from '../../lib/cn';

export interface IBreadcrumbItem {
  readonly key?: string | undefined;
  readonly label: ReactNode;
  readonly href?: string | undefined;
  readonly onClick?: (() => void) | undefined;
}

export interface IBreadcrumbLinkRenderProps {
  readonly href: string;
  readonly className: string;
  readonly children: ReactNode;
  readonly item: IBreadcrumbItem;
  readonly onClick?: (() => void) | undefined;
}

export interface IBreadcrumbProps {
  readonly items: readonly IBreadcrumbItem[];
  readonly ariaLabel?: string | undefined;
  readonly renderLink?: ((props: IBreadcrumbLinkRenderProps) => ReactNode) | undefined;
  readonly separator?: ReactNode | undefined;
  readonly className?: string | undefined;
}

const LINK_CLASS =
  'inline-flex min-h-11 shrink-0 items-center rounded-control px-1.5 text-ink-muted whitespace-nowrap transition-colors hover:text-brand-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:text-store-muted dark:hover:text-brand-glow';

const resolveItemKey = (item: IBreadcrumbItem, index: number): string => {
  if (item.key !== undefined) {
    return item.key;
  }
  if (typeof item.label === 'string') {
    return `${item.label}-${index}`;
  }
  return `breadcrumb-item-${index}`;
};

export const Breadcrumb = ({
  items,
  ariaLabel = 'Đường dẫn trang',
  renderLink,
  separator,
  className,
}: IBreadcrumbProps): JSX.Element | null => {
  if (items.length === 0) {
    return null;
  }

  return (
    <nav aria-label={ariaLabel} className={cn('text-sm text-ink-muted dark:text-store-muted', className)}>
      <ol className="flex flex-wrap items-center gap-1 sm:gap-1.5">
        {items.map((item, index) => {
          const isCurrent = index === items.length - 1;
          const itemKey = resolveItemKey(item, index);

          return (
            <li key={itemKey} className="inline-flex min-w-0 items-center gap-1 sm:gap-1.5">
              {index > 0 && (
                <span
                  aria-hidden="true"
                  className="inline-flex shrink-0 items-center text-muted/75 select-none dark:text-store-muted/75"
                >
                  {separator ?? <Icon name="chevron-right" size={14} />}
                </span>
              )}

              {isCurrent ? (
                <span
                  aria-current="page"
                  className="inline-flex min-h-11 min-w-0 items-center truncate px-1.5 font-medium text-ink dark:text-white"
                >
                  {item.label}
                </span>
              ) : item.href !== undefined ? (
                renderLink !== undefined ? (
                  renderLink({
                    href: item.href,
                    className: LINK_CLASS,
                    children: item.label,
                    item,
                    onClick: item.onClick,
                  })
                ) : (
                  <a href={item.href} onClick={item.onClick} className={LINK_CLASS}>
                    {item.label}
                  </a>
                )
              ) : item.onClick !== undefined ? (
                <button type="button" onClick={item.onClick} className={cn(LINK_CLASS, 'cursor-pointer')}>
                  {item.label}
                </button>
              ) : (
                <span className="inline-flex min-h-11 shrink-0 items-center px-1.5 whitespace-nowrap">
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
