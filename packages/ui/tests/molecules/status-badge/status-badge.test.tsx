import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  STATUS_KEYS,
  STATUS_TONE_MAP,
  StatusBadge,
  resolveStatusTone,
} from '../../../src/molecules/status-badge/status-badge';

describe('StatusBadge', () => {
  it('resolves every canonical StatusKey in STATUS_TONE_MAP', () => {
    for (const key of STATUS_KEYS) {
      expect(resolveStatusTone(key)).toBe(STATUS_TONE_MAP[key]);
    }
  });

  it('resolves uppercase legacy order, payment, return, and service codes', () => {
    expect(resolveStatusTone('PROCESSING')).toBe('warning');
    expect(resolveStatusTone('PENDING')).toBe('warning');
    expect(resolveStatusTone('SHIPPED')).toBe('info');
    expect(resolveStatusTone('DELIVERED')).toBe('success');
    expect(resolveStatusTone('PAID')).toBe('success');
    expect(resolveStatusTone('CANCELLED')).toBe('danger');
    expect(resolveStatusTone('REQUESTED')).toBe('warning');
    expect(resolveStatusTone('RECEIVED')).toBe('success');
    expect(resolveStatusTone('REJECTED')).toBe('danger');
    expect(resolveStatusTone('DUE_GRACE')).toBe('danger');
    expect(resolveStatusTone('OVERDUE_REVIEW')).toBe('danger');
    expect(resolveStatusTone('unknown_custom_status')).toBe('neutral');
  });

  it('renders prop-driven label with semantic tone and default status dot', () => {
    const { container } = render(<StatusBadge status="DELIVERED" label="Đã giao hàng" />);

    const badge = screen.getByText('Đã giao hàng');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveAttribute('data-status', 'DELIVERED');
    expect(badge).toHaveAttribute('data-tone', 'success');
    expect(badge).toHaveClass('bg-emerald-50');
    expect(container.querySelectorAll('[aria-hidden="true"]')).toHaveLength(1);
  });

  it('supports optional leading icon, appearance, size, and hiding the dot', () => {
    const { container } = render(
      <StatusBadge
        status="shipped"
        label="Đang vận chuyển"
        iconName="truck"
        hasDot={false}
        size="md"
        appearance="solid"
      />,
    );

    const badge = screen.getByText('Đang vận chuyển');
    expect(badge).toHaveClass('bg-meta-5', 'text-white', 'px-3', 'py-1');
    expect(container.querySelector('svg')).not.toBeNull();
  });
});
