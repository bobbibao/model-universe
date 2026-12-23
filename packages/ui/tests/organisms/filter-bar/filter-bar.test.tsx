import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '../../../src/atoms/button';
import { FilterBar } from '../../../src/organisms/filter-bar/filter-bar';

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

    expect(screen.getByRole('region', { name: 'Bộ lọc' })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Search kits')).toHaveValue('Sazabi');
    expect(screen.getByRole('button', { name: 'Scale 1/144' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sort: Newest' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add kit' })).toBeInTheDocument();

    const brandChip = screen.getByRole('button', { name: 'Bỏ lọc Bandai' });
    expect(brandChip).toHaveClass('min-h-11');
    expect(brandChip).toHaveTextContent('Brand:Bandai');

    await user.click(brandChip);
    expect(handleRemoveBrand).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Xóa tất cả' }));
    expect(handleClearAll).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Xóa tìm kiếm' }));
    expect(handleSearchChange).toHaveBeenCalledWith('');
  });

  it('hides applied filters row and Clear all button when activeFilters is empty', () => {
    render(
      <FilterBar searchValue="" onSearchChange={() => undefined} activeFilters={[]} onClearAll={() => undefined} />,
    );

    expect(screen.queryByRole('group', { name: 'Bộ lọc đang dùng' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Xóa tất cả' })).not.toBeInTheDocument();
  });
});
