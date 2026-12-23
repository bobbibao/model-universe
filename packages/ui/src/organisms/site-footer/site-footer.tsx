import { type JSX, type ReactNode, useId } from 'react';
import { Divider } from '../../atoms/divider';
import { Icon, type IconName } from '../../atoms/icon';
import { cn } from '../../lib/cn';

const DARK_FOCUS_RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-glow';

const FOOTER_LINK_CLASS = cn(
  'inline-flex min-h-11 items-center rounded-control py-1 text-sm text-navy-300 underline decoration-transparent underline-offset-4 transition-colors duration-150 ease-mu hover:text-white hover:decoration-current',
  DARK_FOCUS_RING,
);

const SOCIAL_LINK_CLASS = cn(
  'inline-flex h-11 w-11 min-h-11 min-w-11 items-center justify-center rounded-full border border-white/15 bg-navy-900/60 text-cream transition-colors duration-150 ease-mu hover:border-gold/50 hover:bg-navy-900 hover:text-white',
  DARK_FOCUS_RING,
);

const CONTACT_LINK_CLASS = cn(
  'group flex min-h-11 items-start gap-2.5 rounded-control py-1 text-sm text-navy-300 transition-colors duration-150 ease-mu hover:text-white',
  DARK_FOCUS_RING,
);

export interface ISiteFooterLink {
  readonly key: string;
  readonly label: ReactNode;
  readonly href: string;
  readonly isExternal?: boolean | undefined;
}

export interface ISiteFooterColumn {
  readonly key: string;
  readonly title: string;
  readonly links: readonly ISiteFooterLink[];
}

export interface ISiteFooterContactItem {
  readonly key: string;
  readonly label?: string | undefined;
  readonly value: ReactNode;
  readonly href?: string | undefined;
  readonly iconName?: IconName | undefined;
  readonly isExternal?: boolean | undefined;
}

export interface ISiteFooterSocialLink {
  readonly key: string;
  readonly label: string;
  readonly href: string;
  readonly icon: ReactNode;
  readonly isExternal?: boolean | undefined;
}

export interface ISiteFooterLinkProps {
  readonly href: string;
  readonly className: string;
  readonly children: ReactNode;
  readonly target?: '_blank' | undefined;
  readonly rel?: string | undefined;
  readonly ariaLabel?: string | undefined;
}

export interface ISiteFooterProps {
  readonly brand: ReactNode;
  readonly tagline?: ReactNode | undefined;
  readonly contactItems?: readonly ISiteFooterContactItem[] | undefined;
  readonly socialLinks?: readonly ISiteFooterSocialLink[] | undefined;
  readonly columns: readonly ISiteFooterColumn[];
  readonly asideSlot?: ReactNode | undefined;
  readonly bottomStartSlot?: ReactNode | undefined;
  readonly copyright?: ReactNode | undefined;
  readonly legalLinks?: readonly ISiteFooterLink[] | undefined;
  readonly legalNavLabel?: string | undefined;
  readonly renderLink?: ((props: ISiteFooterLinkProps) => ReactNode) | undefined;
  readonly className?: string | undefined;
}

export const SiteFooter = ({
  brand,
  tagline,
  contactItems,
  socialLinks,
  columns,
  asideSlot,
  bottomStartSlot,
  copyright,
  legalLinks,
  legalNavLabel = 'Pháp lý',
  renderLink,
  className,
}: ISiteFooterProps): JSX.Element => {
  const baseId = useId();
  const hasContactItems = contactItems !== undefined && contactItems.length > 0;
  const hasSocialLinks = socialLinks !== undefined && socialLinks.length > 0;
  const hasAside = asideSlot !== undefined;
  const hasLegalLinks = legalLinks !== undefined && legalLinks.length > 0;
  const hasBottomBar = bottomStartSlot !== undefined || copyright !== undefined || hasLegalLinks;

  const renderFooterAnchor = ({
    href,
    className: linkClassName,
    children,
    isExternal,
    ariaLabel,
  }: {
    readonly href: string;
    readonly className: string;
    readonly children: ReactNode;
    readonly isExternal?: boolean | undefined;
    readonly ariaLabel?: string | undefined;
  }): ReactNode => {
    const target = isExternal === true ? '_blank' : undefined;
    const rel = isExternal === true ? 'noopener noreferrer' : undefined;

    if (renderLink !== undefined) {
      return renderLink({
        href,
        className: linkClassName,
        children,
        target,
        rel,
        ariaLabel,
      });
    }

    return (
      <a href={href} className={linkClassName} target={target} rel={rel} aria-label={ariaLabel}>
        {children}
      </a>
    );
  };

  return (
    <footer className={cn('border-t border-white/10 bg-navy-950 text-cream', className)}>
      <div className="mu-wrap py-12 lg:py-16">
        <div className={cn('grid grid-cols-1 gap-10 lg:gap-8', hasAside ? 'lg:grid-cols-12' : 'lg:grid-cols-10')}>
          <div className={cn('flex flex-col gap-5', hasAside ? 'lg:col-span-4' : 'lg:col-span-4')}>
            <div className="text-white">{brand}</div>

            {tagline !== undefined ? <p className="max-w-sm text-sm leading-relaxed text-navy-300">{tagline}</p> : null}

            {hasContactItems ? (
              <address className="flex flex-col gap-1 not-italic">
                {contactItems.map((item) => {
                  const content = (
                    <>
                      {item.iconName !== undefined ? (
                        <Icon name={item.iconName} size={16} className="mt-0.5 shrink-0 text-gold" />
                      ) : null}
                      <span className="flex flex-col">
                        {item.label !== undefined ? (
                          <span className="text-xs text-navy-300/80">{item.label}</span>
                        ) : null}
                        <span className="text-sm text-cream group-hover:text-white">{item.value}</span>
                      </span>
                    </>
                  );

                  if (item.href !== undefined) {
                    return (
                      <div key={item.key}>
                        {renderFooterAnchor({
                          href: item.href,
                          className: CONTACT_LINK_CLASS,
                          isExternal: item.isExternal,
                          children: content,
                        })}
                      </div>
                    );
                  }

                  return (
                    <div key={item.key} className="flex min-h-11 items-start gap-2.5 py-1 text-sm text-navy-300">
                      {content}
                    </div>
                  );
                })}
              </address>
            ) : null}

            {hasSocialLinks ? (
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {socialLinks.map((social) => (
                  <div key={social.key}>
                    {renderFooterAnchor({
                      href: social.href,
                      className: SOCIAL_LINK_CLASS,
                      isExternal: social.isExternal ?? true,
                      ariaLabel: social.label,
                      children: social.icon,
                    })}
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <div className={cn('grid grid-cols-2 gap-8 sm:grid-cols-3', hasAside ? 'lg:col-span-5' : 'lg:col-span-6')}>
            {columns.map((column) => {
              const headingId = `${baseId}-col-${column.key}`;
              return (
                <nav key={column.key} aria-labelledby={headingId} className="flex flex-col">
                  <h2 id={headingId} className="mb-3 text-sm font-semibold text-white">
                    {column.title}
                  </h2>
                  <ul className="flex flex-col gap-0.5">
                    {column.links.map((link) => (
                      <li key={link.key}>
                        {renderFooterAnchor({
                          href: link.href,
                          className: FOOTER_LINK_CLASS,
                          isExternal: link.isExternal,
                          children: link.label,
                        })}
                      </li>
                    ))}
                  </ul>
                </nav>
              );
            })}
          </div>

          {hasAside ? <div className="lg:col-span-3">{asideSlot}</div> : null}
        </div>

        {hasBottomBar ? (
          <>
            <Divider className="mt-10 mb-6 bg-white/10" />
            <div className="flex flex-col items-start justify-between gap-4 text-xs text-navy-300 md:flex-row md:items-center">
              <div className="flex flex-wrap items-center gap-3">
                {bottomStartSlot !== undefined ? bottomStartSlot : null}
                {copyright !== undefined ? <span>{copyright}</span> : null}
              </div>

              {hasLegalLinks ? (
                <nav aria-label={legalNavLabel} className="flex flex-wrap items-center gap-x-5 gap-y-1">
                  {legalLinks.map((link) => (
                    <div key={link.key}>
                      {renderFooterAnchor({
                        href: link.href,
                        className: cn(FOOTER_LINK_CLASS, 'text-xs'),
                        isExternal: link.isExternal,
                        children: link.label,
                      })}
                    </div>
                  ))}
                </nav>
              ) : null}
            </div>
          </>
        ) : null}
      </div>
    </footer>
  );
};
