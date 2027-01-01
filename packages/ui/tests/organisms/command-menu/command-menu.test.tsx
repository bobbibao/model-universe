import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  CommandMenu,
  filterCommandItems,
  type ICommandMenuItem,
} from '../../../src/organisms/command-menu/command-menu';
import { normalizeSearchText } from '../../../src/lib/search-text';

const ITEMS: readonly ICommandMenuItem[] = [
  {
    key: 'dashboard',
    label: 'Bảng điều khiển',
    group: 'Tổng quan',
    href: '/admin/dashboard',
    iconName: 'dashboard',
  },
  {
    key: 'orders',
    label: 'Đơn hàng',
    group: 'Vận hành',
    href: '/admin/orders',
    iconName: 'orders',
  },
  {
    key: 'offers',
    label: 'Ưu đãi đặc biệt',
    group: 'Tiếp thị',
    href: '/admin/sales',
    keywords: ['khuyen mai'],
  },
];

describe('CommandMenu helpers', () => {
  it('normalizes Vietnamese diacritics and đ into ASCII search text', () => {
    expect(normalizeSearchText('Đơn hàng')).toBe('don hang');
    expect(normalizeSearchText('Bảng điều khiển')).toBe('bang dieu khien');
    expect(normalizeSearchText('  Ưu đãi đặc biệt  ')).toBe('uu dai dac biet');
  });

  it('filters command items across label, group, href, and keywords without diacritics', () => {
    expect(filterCommandItems(ITEMS, 'don hang').map((item) => item.key)).toEqual(['orders']);
    expect(filterCommandItems(ITEMS, 'uu dai').map((item) => item.key)).toEqual(['offers']);
    expect(filterCommandItems(ITEMS, 'khuyen mai').map((item) => item.key)).toEqual(['offers']);
    expect(filterCommandItems(ITEMS, 'tong quan').map((item) => item.key)).toEqual(['dashboard']);
    expect(filterCommandItems(ITEMS, '   ')).toHaveLength(ITEMS.length);
  });
});

describe('CommandMenu', () => {
  it('opens from the trigger button, filters Vietnamese diacritics, reports status count, and shows empty state', async () => {
    const user = userEvent.setup();

    render(
      <CommandMenu
        items={ITEMS}
        triggerLabel="Tìm trang"
        shortcutLabel="Ctrl K"
        labels={{
          searchPlaceholder: 'Nhập tên trang...',
          emptyMessage: 'Không có kết quả.',
          formatResultCount: (count) => `${count} điểm đến`,
        }}
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Tìm trang' });
    expect(trigger).toHaveClass('min-h-11');

    await user.click(trigger);

    const dialog = screen.getByRole('dialog');
    const searchInput = within(dialog).getByRole('combobox');
    expect(searchInput).toHaveFocus();
    expect(within(dialog).getByRole('status')).toHaveTextContent('3 điểm đến');

    await user.type(searchInput, 'don hang');
    expect(within(dialog).getByRole('status')).toHaveTextContent('1 điểm đến');
    expect(within(dialog).getByRole('option', { name: 'Đơn hàng' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('option', { name: 'Bảng điều khiển' })).not.toBeInTheDocument();

    await user.clear(searchInput);
    await user.type(searchInput, 'khong ton tai');
    expect(within(dialog).getByRole('status')).toHaveTextContent('0 điểm đến');
    expect(within(dialog).getByText('Không có kết quả.')).toBeInTheDocument();
  });

  it('supports Ctrl+K / Cmd+K shortcut, ArrowDown / ArrowUp / Enter navigation, and item selection callbacks', async () => {
    const user = userEvent.setup();
    const handleSelectItem = vi.fn();
    const handleOrdersSelect = vi.fn();

    const itemsWithSelect: readonly ICommandMenuItem[] = [
      ITEMS[0]!,
      { ...ITEMS[1]!, onSelect: handleOrdersSelect },
      ITEMS[2]!,
    ];

    render(<CommandMenu items={itemsWithSelect} onSelectItem={handleSelectItem} />);

    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    const dialog = screen.getByRole('dialog');
    const input = within(dialog).getByRole('combobox');

    expect(within(dialog).getByRole('option', { name: 'Bảng điều khiển' })).toHaveAttribute('aria-selected', 'true');

    await user.type(input, '{ArrowDown}');
    expect(within(dialog).getByRole('option', { name: 'Đơn hàng' })).toHaveAttribute('aria-selected', 'true');

    await user.type(input, '{ArrowDown}');
    expect(within(dialog).getByRole('option', { name: 'Ưu đãi đặc biệt' })).toHaveAttribute('aria-selected', 'true');

    await user.type(input, '{ArrowUp}');
    expect(within(dialog).getByRole('option', { name: 'Đơn hàng' })).toHaveAttribute('aria-selected', 'true');

    await user.type(input, '{Enter}');
    expect(handleOrdersSelect).toHaveBeenCalledTimes(1);
    expect(handleSelectItem).toHaveBeenCalledWith(expect.objectContaining({ key: 'orders' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('ignores Ctrl+K when another modal dialog is already open', () => {
    render(
      <>
        <div role="dialog" aria-modal="true">
          Other open modal
        </div>
        <CommandMenu items={ITEMS} shouldShowTrigger={false} />
      </>,
    );

    fireEvent.keyDown(document, { key: 'k', metaKey: true });
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });
});
