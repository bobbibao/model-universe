import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Skeleton } from '../../../src/atoms/skeleton/skeleton';

describe('Skeleton', () => {
  it('renders decorative shimmer placeholder with shape variant classes', () => {
    const { container } = render(<Skeleton shape="card" className="h-32 w-48" />);
    const element = container.querySelector('div');
    expect(element).toHaveAttribute('aria-hidden', 'true');
    expect(element).toHaveClass('rounded-card', 'animate-promo-shimmer', 'h-32', 'w-48');
  });
});
