import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ICON_NAMES, ICON_PATHS, Icon, type IconName } from '../../../src/atoms/icon/icon';

const REQUIRED_ICONS: readonly IconName[] = [
  'check',
  'density',
  'columns',
  'bag',
  'refresh',
  'heart',
  'dashboard',
  'chart',
  'trend',
  'receipt',
  'box',
  'orders',
  'users',
  'spark',
  'calendar',
  'exchange',
  'shield',
  'truck',
  'megaphone',
  'book',
  'search',
  'arrow',
  'close',
  'menu',
  'sun',
  'moon',
  'pin',
  'plus',
  'edit',
  'camera',
  'ticket',
  'wheel',
  'bolt',
  'crown',
  'coin',
  'gift',
  'clock',
  'user',
  'star',
  'share',
  'info',
  'lock',
  'percent',
  'package',
  'minus',
  'chevron-down',
  'chevron-up',
  'chevron-left',
  'chevron-right',
  'trash',
  'filter',
  'sort',
  'copy',
  'phone',
  'mail',
  'alert',
  'eye',
  'eye-off',
  'home',
  'settings',
  'logout',
  'bell',
  'external-link',
];

describe('Icon', () => {
  it('includes every AdminIcon, PromoIcon, ContactIcon, and essential UI icon path', () => {
    for (const iconName of REQUIRED_ICONS) {
      expect(ICON_NAMES).toContain(iconName);
      expect(ICON_PATHS[iconName].length).toBeGreaterThan(0);
    }
  });

  it('renders decorative aria-hidden SVG when label is omitted', () => {
    const { container } = render(<Icon name="bag" size={24} />);
    const svg = container.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).not.toHaveAttribute('role');
    expect(svg).toHaveAttribute('width', '24');
  });

  it('renders accessible role="img" with aria-label when label is provided', () => {
    render(<Icon name="truck" label="Đang vận chuyển" />);
    const icon = screen.getByRole('img', { name: 'Đang vận chuyển' });
    expect(icon).toBeInTheDocument();
    expect(icon).not.toHaveAttribute('aria-hidden');
  });
});
