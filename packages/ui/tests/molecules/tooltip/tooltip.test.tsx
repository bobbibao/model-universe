import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../../../src/molecules/tooltip/tooltip';

describe('Tooltip', () => {
  it('auto-wraps with TooltipProvider and opens on keyboard focus', async () => {
    const user = userEvent.setup();

    render(
      <Tooltip content="Shipping takes 2–3 business days" delayDuration={0}>
        <button type="button">Shipping info</button>
      </Tooltip>,
    );

    const trigger = screen.getByRole('button', { name: 'Shipping info' });
    await user.tab();

    expect(trigger).toHaveFocus();
    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent('Shipping takes 2–3 business days');
  });

  it('supports compound usage inside an explicit TooltipProvider', async () => {
    const user = userEvent.setup();

    render(
      <TooltipProvider delayDuration={0}>
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button">Wishlist</button>
          </TooltipTrigger>
          <TooltipContent side="bottom">Save for later</TooltipContent>
        </Tooltip>
      </TooltipProvider>,
    );

    await user.hover(screen.getByRole('button', { name: 'Wishlist' }));

    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent('Save for later');
  });

  it('renders trigger cleanly without tooltip when isDisabled is true', async () => {
    const user = userEvent.setup();

    render(
      <Tooltip content="Hidden hint" isDisabled delayDuration={0}>
        <button type="button">Plain button</button>
      </Tooltip>,
    );

    await user.tab();
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });
});
