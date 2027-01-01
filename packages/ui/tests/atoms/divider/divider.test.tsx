import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Divider } from '../../../src/atoms/divider/divider';

describe('Divider', () => {
  it('renders semantic separator role when isDecorative is false', () => {
    render(<Divider isDecorative={false} tone="strong" />);
    const separator = screen.getByRole('separator');
    expect(separator).toBeInTheDocument();
    expect(separator).toHaveClass('bg-line-strong');
  });

  it('renders horizontal line-label-line layout when label is provided', () => {
    render(<Divider label="Hoặc" isDecorative={false} />);
    expect(screen.getByText('Hoặc')).toBeInTheDocument();
    expect(screen.getByRole('separator')).toBeInTheDocument();
  });
});
