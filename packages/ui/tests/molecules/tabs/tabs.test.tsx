import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../../src/molecules/tabs/tabs';

describe('Tabs', () => {
  it('renders declarative items with >= 44px triggers and switches panels via click and arrow keys', async () => {
    const user = userEvent.setup();
    const handleValueChange = vi.fn();

    render(
      <Tabs
        listLabel="Kit workspace"
        onValueChange={handleValueChange}
        items={[
          { value: 'overview', label: 'Overview', content: <div>Overview panel</div> },
          { value: 'inventory', label: 'Inventory', badge: '14', content: <div>Inventory panel</div> },
          { value: 'archived', label: 'Archived', isDisabled: true, content: <div>Archived panel</div> },
        ]}
      />,
    );

    const overviewTab = screen.getByRole('tab', { name: 'Overview' });
    const inventoryTab = screen.getByRole('tab', { name: /Inventory/ });
    const archivedTab = screen.getByRole('tab', { name: 'Archived' });

    expect(overviewTab).toHaveClass('min-h-11');
    expect(inventoryTab).toHaveClass('min-h-11');
    expect(archivedTab).toBeDisabled();
    expect(screen.getByText('Overview panel')).toBeVisible();

    overviewTab.focus();
    await user.keyboard('{ArrowRight}');

    expect(inventoryTab).toHaveFocus();
    expect(handleValueChange).toHaveBeenCalledWith('inventory');
    expect(screen.getByText('Inventory panel')).toBeVisible();
  });

  it('supports compound usage with pill variant', async () => {
    const user = userEvent.setup();

    render(
      <Tabs defaultValue="first" variant="pill">
        <TabsList aria-label="Filters">
          <TabsTrigger value="first">In stock</TabsTrigger>
          <TabsTrigger value="second">Pre-order</TabsTrigger>
        </TabsList>
        <TabsContent value="first">In stock list</TabsContent>
        <TabsContent value="second">Pre-order list</TabsContent>
      </Tabs>,
    );

    expect(screen.getByRole('tablist', { name: 'Filters' })).toHaveClass('bg-fill');
    expect(screen.getByText('In stock list')).toBeVisible();

    await user.click(screen.getByRole('tab', { name: 'Pre-order' }));
    expect(screen.getByText('Pre-order list')).toBeVisible();
  });

  it('keeps panels mounted when shouldKeepMounted is true', () => {
    render(
      <Tabs
        defaultValue="a"
        shouldKeepMounted
        items={[
          { value: 'a', label: 'Tab A', content: <div>Panel A</div> },
          { value: 'b', label: 'Tab B', content: <div>Panel B</div> },
        ]}
      />,
    );

    expect(screen.getByText('Panel A')).toBeInTheDocument();
    expect(screen.getByText('Panel B')).toBeInTheDocument();
  });

  it('asks once for a press when the owner answers later, and again for the next press', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();
    render(
      <Tabs
        value="open"
        onValueChange={handleChange}
        items={[
          { value: 'open', label: 'Open' },
          { value: 'done', label: 'Done' },
        ]}
      />,
    );
    await user.click(screen.getByRole('tab', { name: 'Done' }));
    expect(handleChange.mock.calls).toEqual([['done']]);
    await user.click(screen.getByRole('tab', { name: 'Open' }));
    await user.click(screen.getByRole('tab', { name: 'Done' }));
    expect(handleChange).toHaveBeenCalledTimes(2);
  });

  it('scrolls to the open tab when it lies beyond the edge', () => {
    const boxes = { list: { left: 0, right: 300, width: 300 }, tab: { left: 500, right: 600, width: 100 } };
    const measure = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return (this.getAttribute('role') === 'tablist' ? boxes.list : boxes.tab) as DOMRect;
    });
    render(<Tabs value="b" items={['a', 'b'].map((value) => ({ value, label: value }))} />);
    expect(screen.getByRole('tablist').scrollLeft).toBe(400);
    measure.mockRestore();
  });
});
