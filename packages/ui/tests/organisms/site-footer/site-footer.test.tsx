import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Icon } from '../../../src/atoms/icon';
import { SiteFooter } from '../../../src/organisms/site-footer/site-footer';

const COLUMNS = [
  {
    key: 'shop',
    title: 'Shop',
    links: [
      { key: 'catalog', label: 'Catalog', href: '/shop' },
      { key: 'offers', label: 'Offers', href: '/offers' },
    ],
  },
  {
    key: 'support',
    title: 'Support',
    links: [{ key: 'help', label: 'Help Center', href: 'https://help.example.com', isExternal: true }],
  },
] as const;

describe('SiteFooter', () => {
  it('renders brand, tagline, contact items, social links, columns, aside, and bottom bar', () => {
    render(
      <SiteFooter
        brand={<span>Collector Store</span>}
        tagline="Precision kits for collectors."
        columns={COLUMNS}
        contactItems={[
          { key: 'phone', label: 'Hotline', value: '0123 456 789', href: 'tel:0123456789', iconName: 'phone' },
          { key: 'hours', label: 'Hours', value: '09:00 - 20:00', iconName: 'clock' },
        ]}
        socialLinks={[
          {
            key: 'social',
            label: 'Community Channel',
            href: 'https://example.com/channel',
            icon: <Icon name="chat" size={16} />,
          },
        ]}
        asideSlot={<section aria-label="Newsletter">Join our dispatch</section>}
        bottomStartSlot={<span>Bank transfer</span>}
        copyright="© 2026 Collector Store"
        legalLinks={[{ key: 'privacy', label: 'Privacy', href: '/privacy' }]}
      />,
    );

    const footer = screen.getByRole('contentinfo');
    expect(footer).toHaveClass('bg-navy-950');
    expect(within(footer).getByText('Collector Store')).toBeInTheDocument();
    expect(within(footer).getByText('Precision kits for collectors.')).toBeInTheDocument();
    expect(within(footer).getByText('09:00 - 20:00')).toBeInTheDocument();
    expect(within(footer).getByText('Join our dispatch')).toBeInTheDocument();
    expect(within(footer).getByText('Bank transfer')).toBeInTheDocument();
    expect(within(footer).getByText('© 2026 Collector Store')).toBeInTheDocument();

    const shopNav = within(footer).getByRole('navigation', { name: 'Shop' });
    const catalogLink = within(shopNav).getByRole('link', { name: 'Catalog' });
    expect(catalogLink).toHaveAttribute('href', '/shop');
    expect(catalogLink).toHaveClass('min-h-11');

    const externalLink = within(footer).getByRole('link', { name: 'Help Center' });
    expect(externalLink).toHaveAttribute('target', '_blank');
    expect(externalLink).toHaveAttribute('rel', 'noopener noreferrer');

    const socialLink = within(footer).getByRole('link', { name: 'Community Channel' });
    expect(socialLink).toHaveAttribute('target', '_blank');
    expect(socialLink).toHaveClass('min-h-11', 'min-w-11');

    const legalNav = within(footer).getByRole('navigation', { name: 'Pháp lý' });
    expect(within(legalNav).getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy');
  });

  it('delegates link rendering to renderLink when supplied', () => {
    render(
      <SiteFooter
        brand={<span>Brand</span>}
        columns={[{ key: 'col', title: 'Explore', links: [{ key: 'a', label: 'Home', href: '/' }] }]}
        legalLinks={[{ key: 'terms', label: 'Terms', href: '/terms' }]}
        renderLink={({ href, className, children, target, rel, ariaLabel }) => (
          <a
            href={href}
            data-custom-router="yes"
            className={className}
            target={target}
            rel={rel}
            aria-label={ariaLabel}
          >
            {children}
          </a>
        )}
      />,
    );

    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(2);
    for (const link of links) {
      expect(link).toHaveAttribute('data-custom-router', 'yes');
    }
  });
});
