import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Badge } from '../../../src/atoms/badge/badge';

describe('Badge', () => {
  it('renders label text with default soft neutral styling', () => {
    render(<Badge>HG 1/144</Badge>);
    const badge = screen.getByText('HG 1/144');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveClass('bg-fill');
  });

  it('renders status dot and leading icon when provided', () => {
    const { container } = render(
      <Badge tone="success" appearance="soft" size="md" hasDot leadingIcon={<svg data-testid="lead-icon" />}>
        Hoàn tất
      </Badge>,
    );
    expect(screen.getByText('Hoàn tất')).toBeInTheDocument();
    expect(screen.getByTestId('lead-icon')).toBeInTheDocument();
    const hiddenSpans = container.querySelectorAll('[aria-hidden="true"]');
    expect(hiddenSpans.length).toBe(2);
  });

  it('applies solid sale variant classes', () => {
    render(
      <Badge tone="sale" appearance="solid">
        -15%
      </Badge>,
    );
    const badge = screen.getByText('-15%');
    expect(badge).toHaveClass('bg-sale', 'text-white');
  });
});
