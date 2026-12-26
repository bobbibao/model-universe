import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatCard, computePercentChange } from '../../../src/molecules/stat-card/stat-card';

describe('computePercentChange', () => {
  it('returns null when either value is missing or previous is zero', () => {
    expect(computePercentChange(100, 0)).toBeNull();
    expect(computePercentChange(null, 100)).toBeNull();
    expect(computePercentChange(100, undefined)).toBeNull();
    expect(computePercentChange(Number.NaN, 50)).toBeNull();
  });

  it('computes signed percentage change relative to abs(previous)', () => {
    expect(computePercentChange(120, 100)).toBe(20);
    expect(computePercentChange(75, 100)).toBe(-25);
    expect(computePercentChange(-50, -100)).toBe(50);
  });
});

describe('StatCard', () => {
  it('renders VND Money value, positive delta, detail, icon, and action slot', () => {
    const { container } = render(
      <StatCard
        label="Doanh thu thuần"
        amountVnd={48500000}
        changePercent={15.5}
        comparisonLabel="so với kỳ trước"
        detail="96 đơn đã giao"
        iconName="trend"
        tone="lead"
        action={<button type="button">Chi tiết</button>}
      />,
    );

    const card = container.querySelector('article');
    expect(card).toHaveAttribute('data-tone', 'lead');
    expect(screen.getByText('Doanh thu thuần')).toBeInTheDocument();
    expect(container.textContent).toMatch(/48\.500\.000\s*₫/u);
    expect(screen.getByText('96 đơn đã giao')).toBeInTheDocument();
    expect(screen.getByText('15,5%')).toBeInTheDocument();
    expect(screen.getByText('so với kỳ trước')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Chi tiết' })).toBeInTheDocument();
    expect(container.querySelector('[data-delta="positive"]')).not.toBeNull();
  });

  it('supports compact money formatting and negative/inverted delta tones', () => {
    const { container } = render(
      <StatCard
        label="Cancelled orders"
        amountVnd={2500000}
        locale="en"
        isCompactMoney
        changePercent={12.4}
        isLowerBetter
        comparisonLabel="vs prior"
      />,
    );

    expect(screen.getByText('2.5 m')).toBeInTheDocument();
    expect(screen.getByText('12.4%')).toBeInTheDocument();
    expect(container.querySelector('[data-delta="negative"]')).not.toBeNull();
  });

  it('renders emptyComparisonLabel when changePercent is null', () => {
    render(<StatCard label="Đơn mới" value="18 đơn" changePercent={null} emptyComparisonLabel="Chưa có số kỳ trước" />);

    expect(screen.getByText('18 đơn')).toBeInTheDocument();
    expect(screen.getByText('Chưa có số kỳ trước')).toBeInTheDocument();
  });

  it('renders Skeleton placeholders and aria-busy when isLoading is true', () => {
    const { container } = render(<StatCard label="Đang tải" amountVnd={1000000} isLoading />);

    const card = container.querySelector('article');
    expect(card).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Đang tải')).toBeInTheDocument();
    expect(container.textContent).not.toContain('1.000.000');
    expect(container.querySelectorAll('.animate-promo-shimmer')).toHaveLength(2);
  });
});
