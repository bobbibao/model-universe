import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '../../atoms/button';
import { FilterBar } from './filter-bar';

describe('FilterBar', () => {
  it('composes search, filter controls, sort control, actions, and removable active filter chips', async () => {
    const user = userEvent.setup();
    const handleSearchChange = vi.fn();
    const handleRemoveBrand = vi.fn();
    const handleRemoveStock = vi.fn();
    const handleClearAll = vi.fn();

    render(
      <FilterBar
        searchValue="Sazabi"
        onSearchChange={handleSearchChange}
        searchPlaceholder="Search kits"
        sortControl={<Button variant="secondary">Sort: Newest</Button>}
        actions={<Button variant="primary">Add kit</Button>}
        activeFilters={[
          { id: 'brand', group: 'Brand', label: 'Bandai', onRemove: handleRemoveBrand },
          { id: 'stock', label: 'In stock', onRemove: handleRemoveStock },
        ]}
        onClearAll={handleClearAll}
      >
        <Button variant="ghost">Scale 1/144</Button>
      </FilterBar>,
    );

    expect(screen.getByRole('region', { name: 'Filters' })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Search kits')).toHaveValue('Sazabi');
    expect(screen.getByRole('button', { name: 'Scale 1/144' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sort: Newest' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add kit' })).toBeInTheDocument();

    const brandChip = screen.getByRole('button', { name: 'Remove filter Bandai' });
    expect(brandChip).toHaveClass('min-h-11');
    expect(brandChip).toHaveTextContent('Brand:Bandai');

    await user.click(brandChip);
    expect(handleRemoveBrand).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(handleClearAll).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(handleSearchChange).toHaveBeenCalledWith('');
  });

  it('hides applied filters row and Clear all button when activeFilters is empty', () => {
    render(
      <FilterBar searchValue="" onSearchChange={() => undefined} activeFilters={[]} onClearAll={() => undefined} />,
    );

    expect(screen.queryByRole('group', { name: 'Applied filters' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear all' })).not.toBeInTheDocument();
  });
});
