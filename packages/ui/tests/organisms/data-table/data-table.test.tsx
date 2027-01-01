import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DataTable, type IDataTableColumn } from '../../../src/organisms/data-table/data-table';

interface IKitRow {
  readonly id: string;
  readonly name: string;
  readonly priceVnd: number;
  readonly stock: number;
}

const ROWS: readonly IKitRow[] = [
  { id: 'kit-2', name: 'Zaku II', priceVnd: 450000, stock: 12 },
  { id: 'kit-1', name: 'Aerial Gundam', priceVnd: 380000, stock: 4 },
  { id: 'kit-3', name: 'Nu Gundam', priceVnd: 1250000, stock: 2 },
];

const COLUMNS: readonly IDataTableColumn<IKitRow>[] = [
  { key: 'name', header: 'Kit name', isSortable: true, isEssential: true },
  { key: 'priceVnd', header: 'Price', isSortable: true },
  { key: 'stock', header: 'Stock', isSortable: true },
];

describe('DataTable', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('supports client-side sorting when onSortChange is omitted and exposes aria-sort', async () => {
    const user = userEvent.setup();

    render(<DataTable title="Inventory" columns={COLUMNS} data={ROWS} rowKey={(row) => row.id} />);

    const region = screen.getByRole('region', { name: 'Inventory' });
    expect(region).toHaveAttribute('tabindex', '0');

    const nameHeader = screen.getByRole('columnheader', { name: /Kit name/ });
    expect(nameHeader).toHaveAttribute('aria-sort', 'none');

    await user.click(within(nameHeader).getByRole('button'));
    expect(nameHeader).toHaveAttribute('aria-sort', 'ascending');

    const bodyRowsAsc = screen.getAllByRole('row').slice(1);
    expect(bodyRowsAsc[0]).toHaveTextContent('Aerial Gundam');
    expect(bodyRowsAsc[2]).toHaveTextContent('Zaku II');

    await user.click(within(nameHeader).getByRole('button'));
    expect(nameHeader).toHaveAttribute('aria-sort', 'descending');

    const bodyRowsDesc = screen.getAllByRole('row').slice(1);
    expect(bodyRowsDesc[0]).toHaveTextContent('Zaku II');
    expect(bodyRowsDesc[2]).toHaveTextContent('Aerial Gundam');
  });

  it('supports server-driven sorting, pagination, clickable rows, and open-record button', async () => {
    const user = userEvent.setup();
    const handleSortChange = vi.fn();
    const handlePageChange = vi.fn();
    const handleRowClick = vi.fn();

    render(
      <DataTable
        title="Orders"
        columns={COLUMNS}
        data={ROWS}
        rowKey={(row) => row.id}
        sort={{ key: 'priceVnd', direction: 'asc' }}
        onSortChange={handleSortChange}
        pagination={{ page: 2, totalPages: 5, total: 50 }}
        onPageChange={handlePageChange}
        onRowClick={handleRowClick}
      />,
    );

    const priceHeader = screen.getByRole('columnheader', { name: /Price/ });
    expect(priceHeader).toHaveAttribute('aria-sort', 'ascending');

    await user.click(within(priceHeader).getByRole('button'));
    expect(handleSortChange).toHaveBeenCalledWith({ key: 'priceVnd', direction: 'desc' });

    await user.click(screen.getByRole('button', { name: 'Mở bản ghi kit-1' }));
    expect(handleRowClick).toHaveBeenCalledTimes(1);
    expect(handleRowClick).toHaveBeenCalledWith(ROWS[1]);

    await user.click(screen.getByRole('button', { name: 'Sau' }));
    expect(handlePageChange).toHaveBeenCalledWith(3);
  });

  it('toggles compact density, hides and restores columns, and persists via storageKey', async () => {
    const user = userEvent.setup();

    const { unmount } = render(
      <DataTable columns={COLUMNS} data={ROWS} rowKey={(row) => row.id} storageKey="test-kits-table" />,
    );

    await user.click(screen.getByRole('button', { name: 'Cột hiển thị' }));
    const compactItem = screen.getByRole('menuitemcheckbox', { name: 'Hàng gọn' });
    expect(compactItem).toHaveAttribute('aria-checked', 'false');
    await user.click(compactItem);
    expect(compactItem).toHaveAttribute('aria-checked', 'true');

    const stockItem = screen.getByRole('menuitemcheckbox', { name: 'Stock' });
    const essentialItem = screen.getByRole('menuitemcheckbox', { name: 'Kit name' });
    expect(essentialItem).toHaveAttribute('data-disabled');

    await user.click(stockItem);
    expect(screen.queryByRole('columnheader', { name: /Stock/ })).not.toBeInTheDocument();

    unmount();

    // Re-mounting with the same storageKey restores compact density and hidden columns.
    render(<DataTable columns={COLUMNS} data={ROWS} rowKey={(row) => row.id} storageKey="test-kits-table" />);

    expect(screen.queryByRole('columnheader', { name: /Stock/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cột hiển thị' }));
    expect(screen.getByRole('menuitemcheckbox', { name: 'Hàng gọn' })).toHaveAttribute('aria-checked', 'true');
    await user.click(screen.getByRole('menuitem', { name: 'Khôi phục cột mặc định' }));
    expect(screen.getByRole('columnheader', { name: /Stock/ })).toBeInTheDocument();
  });

  it('renders loading spinner and empty state rows with custom labels', () => {
    const { rerender } = render(
      <DataTable
        columns={COLUMNS}
        data={[]}
        rowKey={(row) => row.id}
        isLoading
        labels={{ loading: 'Fetching kits...' }}
      />,
    );

    expect(screen.getByRole('status', { name: 'Fetching kits...' })).toBeInTheDocument();

    rerender(<DataTable columns={COLUMNS} data={[]} rowKey={(row) => row.id} emptyText="Nothing in stock." />);

    expect(screen.getByText('Nothing in stock.')).toBeInTheDocument();
  });

  it('keeps the controls of a row and a header when the page builds its columns again', () => {
    const columnsOf = (): readonly IDataTableColumn<IKitRow>[] => [
      ...COLUMNS,
      {
        key: 'actions',
        header: <input type="checkbox" aria-label="Pick all" />,
        render: ({ name }) => <button type="button">Edit {name}</button>,
      },
    ];
    const { rerender } = render(<DataTable columns={columnsOf()} data={ROWS} rowKey={(row) => row.id} />);
    const edit = screen.getByRole('button', { name: 'Edit Zaku II' });
    const pickAll = screen.getByRole('checkbox', { name: 'Pick all' });
    edit.focus();

    rerender(<DataTable columns={columnsOf()} data={ROWS} rowKey={(row) => row.id} />);

    expect(screen.getByRole('button', { name: 'Edit Zaku II' })).toBe(edit);
    expect(edit).toHaveFocus();
    expect(screen.getByRole('checkbox', { name: 'Pick all' })).toBe(pickAll);
  });
});
