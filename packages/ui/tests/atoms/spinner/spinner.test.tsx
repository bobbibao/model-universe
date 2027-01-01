import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Spinner } from '../../../src/atoms/spinner/spinner';

describe('Spinner', () => {
  it('renders accessible status role with label when provided', () => {
    render(<Spinner label="Đang tải" size="lg" />);
    const spinner = screen.getByRole('status', { name: 'Đang tải' });
    expect(spinner).toBeInTheDocument();
    expect(spinner).toHaveClass('h-8', 'w-8', 'border-4');
  });

  it('hides spinner from accessibility tree when isDecorative is true', () => {
    const { container } = render(<Spinner isDecorative label="Bỏ qua" />);
    expect(screen.queryByRole('status')).toBeNull();
    const span = container.querySelector('span');
    expect(span).toHaveAttribute('aria-hidden', 'true');
  });
});
