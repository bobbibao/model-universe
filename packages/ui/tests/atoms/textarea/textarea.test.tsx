import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it } from 'vitest';
import { Textarea } from '../../../src/atoms/textarea/textarea';

describe('Textarea', () => {
  it('defaults rows to 3 and supports typing and ref forwarding', async () => {
    const user = userEvent.setup();
    const ref = createRef<HTMLTextAreaElement>();

    render(<Textarea ref={ref} aria-label="Description" />);

    const textarea = screen.getByRole('textbox', { name: 'Description' });
    expect(textarea).toHaveAttribute('rows', '3');
    expect(textarea).toHaveClass('min-h-24', 'resize-y');
    expect(ref.current).toBe(textarea);

    await user.type(textarea, 'Delivery instructions');
    expect(textarea).toHaveValue('Delivery instructions');
  });

  it('applies error state and resize="none"', () => {
    render(<Textarea aria-label="Comment" hasError resize="none" rows={5} />);

    const textarea = screen.getByRole('textbox', { name: 'Comment' });
    expect(textarea).toHaveAttribute('rows', '5');
    expect(textarea).toHaveAttribute('aria-invalid', 'true');
    expect(textarea).toHaveClass('border-danger', 'resize-none');
  });
});
