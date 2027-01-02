import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Part, PartCategory, PartCondition, PartMovement } from '../src/features/parts/utils/part';
import { signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

const AT = '2026-12-30T03:00:00.000Z';
const categoryOf = (id: number, name: string, change: Partial<PartCategory> = {}): PartCategory => ({
  ...{ id, name, code: `C${id}`, slug: `c-${id}`, parentId: null, nameEn: null, imageUrl: null, description: null },
  ...{ sortOrder: id, isActive: true, partCount: 0 },
  ...change,
});
const CATEGORIES = [
  categoryOf(1, 'Vũ khí mô hình', { code: 'VK', partCount: 1 }),
  categoryOf(2, 'Kiếm', { code: 'VK-KIEM', parentId: 1, partCount: 1 }),
  categoryOf(3, 'Chân', { code: 'CH' }),
];
const CONDITIONS: readonly PartCondition[] = [
  {
    ...{ id: 1, key: 'new_from_kit', name: 'Mới tháo bộ', nameEn: null },
    ...{ isNew: true, requiresDefect: false, isActive: true },
  },
];
const PART: Part = {
  ...{ id: 40, slug: 'kiem-destiny', version: 3, sku: 'UM-DL-VK-0001', isSkuFixed: true, name: 'Kiếm Destiny' },
  ...{ status: 'selling', shownStatus: 'selling', categoryId: 2, extraCategoryIds: [], compatibilityNote: null },
  compatibility: [{ modelId: 9, code: 'MG-DESTINY', name: 'MG Destiny', status: 'confirmed', note: null }],
  ...{ conditionId: 1, defect: null, source: 'broken_kit', sourceNote: null, warehouseLocation: 'Kệ B2' },
  ...{ dimensions: null, joint: null, packaging: null, description: null, imageUrl: '/uploads/kiem.webp' },
  ...{ images: [], listPriceVnd: 200_000, sale: null, salePriceVnd: 200_000, sold: 2, costVnd: 120_000 },
  ...{ stock: { available: 4, held: 1, physical: 5 }, profit: { grossProfitVnd: 80_000, marginBps: 4000 } },
  ...{ createdByName: 'Lan Trần', createdAt: AT, updatedAt: AT },
};
const MOVEMENT: PartMovement = {
  ...{ id: 1, part: { id: 40, sku: PART.sku, name: PART.name, imageUrl: PART.imageUrl } },
  ...{ quantityChange: -1, stockBefore: 5, stockAfter: 4, cause: 'order', causeId: 812, reason: null },
  ...{ source: null, location: null, note: null, unitCostVnd: 120_000, actorName: null, createdAt: AT },
};
const CHANGE = {
  ...{ id: 5, action: 'parts.edit', actorName: 'Lan Trần', createdAt: AT },
  changes: { listPriceVnd: { from: 180_000, to: 200_000 } },
};
const pageOf = <TItem,>(items: readonly TItem[]) => ({ items, page: 1, perPage: 20, total: items.length });

const openParts = (path: string, scopes?: readonly string[], answers: Parameters<typeof stubAdminApi>[0] = {}) => {
  const session = signedIn(scopes ? 'STAFF' : 'ADMIN');
  const calls = stubAdminApi({
    'GET me': () => ({ body: { ...session, scopes: scopes ?? [] } }),
    'GET parts/40': () => ({ body: PART }),
    'GET parts/40/history': () => ({ body: pageOf([CHANGE]) }),
    'GET part-categories': () => ({ body: CATEGORIES }),
    'GET part-conditions': () => ({ body: CONDITIONS }),
    'GET part-stock/movements': () => ({ body: pageOf([MOVEMENT]) }),
    ...answers,
  });
  return { calls, user: userEvent.setup(), ...openAdmin(path) };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the sheet of a loose part', () => {
  it('saves the version that was read, and leaves the rest as it was', async () => {
    const { calls, user } = openParts('/parts/40', undefined, {
      'PUT parts/40': () => ({ body: { ...PART, version: 4, listPriceVnd: 250_000 } }),
    });
    const price = await screen.findByLabelText('Giá bán');
    await user.clear(price);
    await user.type(price, '250000');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(await screen.findByText('Đã lưu thay đổi.')).toBeInTheDocument();
    expect(calls.find(({ call }) => call === 'PUT parts/40')?.body).toMatchObject({
      ...{ version: 3, listPriceVnd: 250_000, sku: 'UM-DL-VK-0001', status: 'selling', sale: null, packaging: null },
      compatibility: [{ modelId: 9, status: 'confirmed', note: null }],
    });
  });

  it('takes units out with a reason, against the stock that was seen', async () => {
    const { calls, user } = openParts('/parts/40', undefined, {
      'POST part-stock/40/issues': () => ({ status: 201, body: { partId: 40, stock: 3 } }),
    });
    await user.click(await screen.findByRole('button', { name: 'Xuất kho' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByLabelText(/^Số lượng xuất/), '9');
    await user.click(dialog.getByRole('button', { name: 'Xuất kho' }));
    expect(await dialog.findByText('Chỉ còn 4 món sẵn bán.')).toBeInTheDocument();
    expect(dialog.getAllByText('Chọn lý do.')).not.toHaveLength(0);
    await user.clear(dialog.getByLabelText(/^Số lượng xuất/));
    await user.type(dialog.getByLabelText(/^Số lượng xuất/), '1');
    await user.click(dialog.getByRole('combobox', { name: /^Lý do/ }));
    await user.click(await screen.findByRole('option', { name: 'Mất, thất lạc' }));
    await user.click(dialog.getByRole('button', { name: 'Xuất kho' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(calls.find(({ call }) => call.startsWith('POST part-stock'))?.body).toEqual({
      ...{ quantity: 1, expectedStock: 4, reason: 'lost', note: null },
    });
  });

  it('tells an admin who changed what', async () => {
    const { user } = openParts('/parts/40');
    await user.click(await screen.findByRole('tab', { name: 'Lịch sử thay đổi' }));
    expect(await screen.findByText(/^Giá bán: 180\.000.*→ 200\.000/)).toBeInTheDocument();
  });

  it('shows a collaborator neither cost nor history, and no way to move the stock', async () => {
    const { calls } = openParts('/parts/40', ['collaborator'], {
      'GET parts/40': () => ({ body: { ...PART, costVnd: null, profit: null } }),
    });
    expect(await screen.findByLabelText('Giá bán')).toBeDisabled();
    expect(screen.queryByText('Giá vốn lần nhập gần nhất')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Nhập kho' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Lịch sử thay đổi' })).toBeNull();
    expect(calls.map(({ call }) => call)).not.toContain('GET parts/40/history');
  });
});

describe('adding a loose part', () => {
  const choose = async (user: ReturnType<typeof userEvent.setup>, field: RegExp, option: string): Promise<void> => {
    await user.click(screen.getByRole('combobox', { name: field }));
    await user.click(await screen.findByRole('option', { name: option }));
  };
  const openForm = (answers: Parameters<typeof stubAdminApi>[0] = {}) =>
    openParts('/parts/new', undefined, { 'GET part-models/of-shop': () => ({ body: [] }), ...answers });
  const fillNeeded = async (user: ReturnType<typeof userEvent.setup>): Promise<void> => {
    await user.type(await screen.findByLabelText(/^Tên đồ lẻ/), 'Kiếm Destiny');
    await choose(user, /^Danh mục chính/, 'Vũ khí mô hình › Kiếm');
    await choose(user, /^Tình trạng/, 'Mới tháo bộ');
  };
  const summary = () => within(screen.getByRole('group', { name: 'Lỗi cần sửa' }));
  const sent = (calls: ReturnType<typeof stubAdminApi>) => calls.filter(({ call }) => call === 'POST parts');

  it('lists everything that is missing or wrong at the top, and leads to each field', async () => {
    const { calls, user } = openForm();
    await user.type(await screen.findByLabelText('SKU'), 'kiếm 01');
    await choose(user, /^Trạng thái/, 'Đang bán');
    await user.click(screen.getByRole('button', { name: 'Tạo và đăng bán' }));

    const missing = ['Tên đồ lẻ', 'Danh mục chính', 'Ảnh chính', 'Tình trạng', 'Giá bán'];
    for (const name of missing) expect(summary().getByRole('button', { name })).toBeInTheDocument();
    expect(summary().getByRole('listitem')).toHaveTextContent('SKU: Chỉ gồm chữ không dấu, số và gạch ngang');
    await waitFor(() => {
      expect(screen.getByRole('group', { name: 'Lỗi cần sửa' })).toHaveFocus();
    });
    expect(sent(calls)).toEqual([]);

    await user.click(summary().getByRole('button', { name: 'Giá bán' }));
    expect(screen.getByLabelText('Giá bán')).toHaveFocus();
    await user.click(summary().getByRole('button', { name: 'Ảnh chính' }));
    expect(screen.getByRole('button', { name: 'Thêm ảnh' })).toHaveFocus();
    await user.click(summary().getByRole('button', { name: 'SKU' }));
    await user.clear(screen.getByLabelText('SKU'));
    await user.type(screen.getByLabelText('SKU'), 'kiem-01');
    expect(summary().queryByRole('button', { name: 'SKU' })).toBeNull();
  });

  it('shows at the field what only the server could refuse, until the field changes', async () => {
    let isRefused = true;
    const { calls, user } = openForm({
      'POST parts': () =>
        isRefused
          ? {
              status: 400,
              body: {
                ...{ error: 'The request is not valid.', code: 'invalid_request' },
                details: [{ path: 'packaging.lengthCm', message: 'Too big' }],
              },
            }
          : { status: 201, body: PART },
    });
    await fillNeeded(user);
    await user.click(screen.getByRole('button', { name: 'Tạo đồ lẻ' }));
    expect(await summary().findByRole('listitem')).toHaveTextContent('Dài (cm): Máy chủ không nhận giá trị này.');
    expect(screen.queryByText(/^Có thông tin chưa hợp lệ/)).toBeNull();

    isRefused = false;
    await user.type(screen.getByLabelText('Dài (cm)'), '{backspace}');
    expect(summary().queryByRole('listitem')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Tạo đồ lẻ' }));
    await waitFor(() => {
      expect(sent(calls)).toHaveLength(2);
    });
  });

  it('says which SKU is taken', async () => {
    const { user } = openForm({
      'POST parts': () => ({ status: 409, body: { error: 'x', code: 'conflict', reason: 'SKU_TAKEN' } }),
    });
    await fillNeeded(user);
    await user.type(screen.getByLabelText('SKU'), 'KIEM-01');
    await user.click(screen.getByRole('button', { name: 'Tạo đồ lẻ' }));
    expect(await summary().findByRole('listitem')).toHaveTextContent('SKU: Đã có sản phẩm khác dùng SKU này.');
  });

  it('suggests the models of the shop that the name speaks of, and adds the chosen one', async () => {
    const model = {
      ...{ code: 'MG-DESTINY', name: 'MG Destiny Gundam', brandName: 'Bandai', scale: '1/100' },
      imageUrl: '/uploads/destiny.webp',
    };
    const { calls, user } = openForm({
      'GET part-models/of-shop': () => ({ body: [{ modelId: null, ...model }] }),
      'GET part-models': () => ({ body: pageOf([]) }),
      'POST part-models': () => ({ status: 201, body: { id: 9, ...model } }),
    });
    await fillNeeded(user);
    const list = within(await screen.findByRole('list', { name: 'Mô hình của cửa hàng' }));
    await waitFor(() => {
      // The word of the category says nothing about the model.
      const asked = calls.filter(({ call }) => call === 'GET part-models/of-shop');
      expect(asked.at(-1)?.search).toBe('?partName=Destiny');
    });
    await user.click(await list.findByRole('button', { name: /^MG Destiny Gundam/ }));
    expect(await screen.findByRole('button', { name: 'Bỏ MG Destiny Gundam' })).toBeInTheDocument();
    expect(calls.find(({ call }) => call === 'POST part-models')?.body).toEqual(model);
    expect(screen.queryByRole('list', { name: 'Mô hình của cửa hàng' })).toBeNull();
  });

  it('does not save the part when somebody presses Enter in the search for models', async () => {
    const { calls, user } = openForm({ 'GET part-models': () => ({ body: pageOf([]) }) });
    await fillNeeded(user);
    await user.type(screen.getByLabelText('Tìm mô hình tương thích'), 'destiny{enter}');
    expect(await screen.findByText(/^Chưa có mô hình này/)).toBeInTheDocument();
    expect(sent(calls)).toEqual([]);
  });
});

describe('the categories of loose parts', () => {
  it('moves a category among its own siblings only', async () => {
    const { calls, user } = openParts('/parts/categories', undefined, {
      'PUT part-categories/order': () => ({ status: 204 }),
    });
    expect(await screen.findByRole('button', { name: 'Đưa Kiếm xuống' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Đưa Chân lên' }));
    await waitFor(() => {
      expect(calls.find(({ call }) => call === 'PUT part-categories/order')?.body).toEqual({
        ...{ parentId: null, categoryIds: [3, 1] },
      });
    });
  });
});
