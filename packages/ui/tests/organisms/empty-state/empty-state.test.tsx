import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '../../../src/atoms/button';
import { EmptyState } from '../../../src/organisms/empty-state/empty-state';

describe('EmptyState', () => {
  it('renders title, description, icon, and primary/secondary actions', async () => {
    const user = userEvent.setup();
    const handlePrimary = vi.fn();
    const handleSecondary = vi.fn();

    render(
      <EmptyState
        title="No records found"
        description="Adjust your filters to see more results."
        iconName="box"
        action={<Button onClick={handlePrimary}>Clear filters</Button>}
        secondaryAction={
          <Button variant="secondary" onClick={handleSecondary}>
            Go home
          </Button>
        }
      />,
    );

    expect(screen.getByRole('heading', { name: 'No records found' })).toBeInTheDocument();
    expect(screen.getByText('Adjust your filters to see more results.')).toBeInTheDocument();
    expect(document.querySelector('[data-slot="empty-state-icon"]')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await user.click(screen.getByRole('button', { name: 'Go home' }));

    expect(handlePrimary).toHaveBeenCalledTimes(1);
    expect(handleSecondary).toHaveBeenCalledTimes(1);
  });

  it('prefers custom illustration over iconName and applies size/tone variants', () => {
    render(
      <EmptyState
        title="Empty cart"
        iconName="bag"
        size="lg"
        tone="paper"
        illustration={<img alt="Mascot" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" />}
      />,
    );

    expect(screen.getByAltText('Mascot')).toBeInTheDocument();
    expect(document.querySelector('[data-slot="empty-state-icon"]')).not.toBeInTheDocument();
    expect(document.querySelector('[data-slot="empty-state"]')).toHaveClass('bg-ivory-card', 'py-16');
  });

  it('omits optional description and action slots when not provided', () => {
    render(<EmptyState title="Nothing here" tone="plain" size="sm" />);

    expect(screen.getByRole('heading', { name: 'Nothing here' })).toBeInTheDocument();
    expect(document.querySelector('[data-slot="empty-state-actions"]')).not.toBeInTheDocument();
    expect(document.querySelector('[data-slot="empty-state"]')).toHaveClass('bg-transparent', 'py-8');
  });
});
