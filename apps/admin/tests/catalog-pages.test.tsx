import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { node, row, supplier } from './catalog-fixtures';
import { refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

const openPage = (path: string, answers: Parameters<typeof stubAdminApi>[0], role: 'ADMIN' | 'STAFF' = 'ADMIN') => {
  const calls = stubAdminApi({ 'GET me': () => ({ body: signedIn(role) }), ...answers });
  openAdmin(path);
  return { calls, user: userEvent.setup() };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the categories', () => {
  const GUNPLA = { id: 3, name: 'Gunpla', slug: 'gunpla', productCount: 2, createdAt: '2026-12-01T00:00:00.000Z' };

  it('says why a category stays', async () => {
    const { user } = openPage('/categories', {
      'GET categories': () => ({ body: [GUNPLA] }),
      'DELETE categories/3': () => refusal(409, 'CATEGORY_IN_USE'),
    });
    await user.click(await screen.findByRole('button', { name: 'Xóa Gunpla' }));
    await user.click(await screen.findByRole('button', { name: 'Xóa nhóm' }));
    expect(await screen.findByText(/Nhóm vẫn còn sản phẩm/)).toBeInTheDocument();
  });

  it('adds one after its name is given', async () => {
    const { calls, user } = openPage('/categories', {
      'GET categories': () => ({ body: [] }),
      'POST categories': () => ({ status: 201, body: GUNPLA }),
    });
    await user.click(await screen.findByRole('button', { name: 'Thêm nhóm' }));
    await user.click(await screen.findByRole('button', { name: 'Lưu nhóm' }));
    expect(await screen.findByText('Vui lòng nhập tên nhóm sản phẩm.')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Tên nhóm/), 'Gunpla');
    await user.click(screen.getByRole('button', { name: 'Lưu nhóm' }));
    expect(await screen.findByText('Đã lưu Gunpla.')).toBeInTheDocument();
    expect(calls.find(({ call }) => call === 'POST categories')).toMatchObject({
      body: { name: 'Gunpla', slug: '' },
      requestKey: expect.any(String) as string,
    });
  });
});

describe('the condition library', () => {
  it('asks once more before a condition that products have is retired', async () => {
    let refusals = 0;
    const { calls, user } = openPage('/products/conditions', {
      'GET condition-nodes': () => ({ body: [node(1, 'Lỏng khớp', { version: 4, productCount: 2 })] }),
      'PATCH condition-nodes/1': (body) => {
        if ((body as { confirmImpact: boolean }).confirmImpact) return { body: node(1, 'Lỏng khớp') };
        refusals += 1;
        return refusal(409, 'CONDITION_IMPACT_CONFIRMATION');
      },
    });
    await user.click(await screen.findByRole('button', { name: /^Lỏng khớp/ }));
    await user.click(screen.getByRole('combobox', { name: 'Sử dụng' }));
    await user.click(await screen.findByRole('option', { name: /Ngừng dùng/ }));
    await user.click(screen.getByRole('button', { name: 'Lưu nhánh' }));
    await user.click(await screen.findByRole('button', { name: 'Lưu thay đổi' }));
    expect(await screen.findByText('Đã lưu Lỏng khớp.')).toBeInTheDocument();
    expect(refusals).toBe(1);
    expect(calls.findLast(({ call }) => call === 'PATCH condition-nodes/1')?.body).toMatchObject({
      expectedVersion: 4,
      isActive: false,
    });
  });

  it('validates required fields and lets staff clear and enter a sort order cleanly', async () => {
    const { calls, user } = openPage('/products/conditions', {
      'GET condition-nodes': () => ({ body: [] }),
      'POST condition-nodes': () => ({ status: 201, body: node(2, 'Trầy xước', { sortOrder: 25 }) }),
    });
    await user.click(await screen.findByRole('button', { name: 'Lưu nhánh' }));
    expect(await screen.findByText('Nhập tên tiếng Việt.')).toBeInTheDocument();
    expect(calls.filter(({ call }) => call === 'POST condition-nodes')).toEqual([]);

    await user.type(screen.getByLabelText(/Tên tiếng Việt/), 'Trầy xước');
    const order = screen.getByLabelText('Thứ tự hiển thị');
    await user.clear(order);
    expect(order).toHaveValue(null);
    await user.type(order, '25');
    await user.click(screen.getByRole('button', { name: 'Lưu nhánh' }));

    expect(await screen.findByText('Đã lưu Trầy xước.')).toBeInTheDocument();
    expect(calls.find(({ call }) => call === 'POST condition-nodes')?.body).toMatchObject({
      nameVi: 'Trầy xước',
      sortOrder: 25,
    });
  });
});

describe('the stock page', () => {
  const RECEIPT = {
    id: 12,
    createdAt: '2026-12-20T03:00:00.000Z',
    createdByName: 'Lan Trần',
    createdByUserId: 7,
    items: [{ productId: 1, name: 'Mẫu 1', sku: 'SKU-1', imageUrl: '/a.png', importPriceVnd: 280_000, quantity: 2 }],
    note: null,
    supplier: { id: 2, name: supplier.name, contactPhone: null },
    totalCostVnd: 560_000,
  };
  const answers = {
    'GET suppliers/options': () => ({ body: [supplier] }),
    'GET stock-imports': () => ({ body: { items: [RECEIPT], page: 1, perPage: 10, total: 1 } }),
  };

  it('takes goods in after they were read once more', async () => {
    const { calls, user } = openPage('/stock', {
      ...answers,
      'GET products': () => ({ body: { items: [row(1)], page: 1, perPage: 10, total: 1, summary: {} } }),
      'POST stock-imports': () => ({ status: 201, body: RECEIPT }),
    });
    await user.type(await screen.findByLabelText('Thêm sản phẩm'), 'mẫu');
    const found = await screen.findByRole('list', { name: 'Sản phẩm tìm thấy' });
    // Never what is off sale.
    const search = calls.find(({ call }) => call === 'GET products')?.search;
    expect(new URLSearchParams(search).getAll('state')).toEqual(['active', 'review']);
    await user.click(within(found).getByRole('button'));
    await user.clear(screen.getByLabelText('Số lượng'));
    await user.type(screen.getByLabelText('Số lượng'), '2');
    await user.click(screen.getByRole('button', { name: 'Kiểm tra lại phiếu' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Vui lòng chọn nhà cung cấp.');
    await user.click(screen.getByRole('combobox', { name: /^Nhà cung cấp/ }));
    await user.click(await screen.findByRole('option', { name: supplier.name }));
    await user.click(screen.getByRole('button', { name: 'Kiểm tra lại phiếu' }));
    expect(calls.some(({ call }) => call === 'POST stock-imports')).toBe(false);
    expect(screen.getByText('Tổng giá trị phiếu').parentElement).toHaveTextContent(/600\.000/);
    await user.click(screen.getByRole('button', { name: 'Lưu phiếu nhập' }));
    expect(await screen.findByText(/Đã lưu phiếu nhập #12, tổng giá trị 560\.000/)).toBeInTheDocument();
    expect(calls.find(({ call }) => call === 'POST stock-imports')?.body).toEqual({
      supplierId: 2,
      note: null,
      items: [{ productId: 1, quantity: 2, importPriceVnd: 300_000 }],
    });
  });

  it('opens with a product filter and keeps it when choosing a supplier', async () => {
    const { calls, user } = openPage('/stock?productId=1&page=2', answers);
    expect(await screen.findByText('Mẫu 1 · SKU-1')).toBeInTheDocument();
    const used = () => new URLSearchParams(calls.filter(({ call }) => call === 'GET stock-imports').at(-1)?.search);
    expect(used().get('productId')).toBe('1');
    await user.click(screen.getByRole('combobox', { name: 'Lọc theo nhà cung cấp' }));
    await user.click(await screen.findByRole('option', { name: supplier.name }));
    await waitFor(() => {
      expect(used().get('supplierId')).toBe(String(supplier.id));
    });
    expect(used().get('productId')).toBe('1');
    expect(used().get('page')).toBe('1');
    await user.click(screen.getByRole('button', { name: 'Bỏ lọc sản phẩm' }));
    await waitFor(() => {
      expect(used().has('productId')).toBe(false);
    });
    expect(used().get('supplierId')).toBe(String(supplier.id));
  });

  it('keeps a receipt that is half filled in when the history gets a filter, and asks before it is left', async () => {
    const { user } = openPage('/stock?productId=1', answers);
    await user.type(await screen.findByLabelText(/Ghi chú/), 'Lô tháng 12');
    await user.click(screen.getByRole('button', { name: 'Bỏ lọc sản phẩm' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Bỏ lọc sản phẩm' })).not.toBeInTheDocument();
    });
    expect(screen.getByLabelText(/Ghi chú/)).toHaveValue('Lô tháng 12');
    await user.click(screen.getByRole('link', { name: 'Giao diện' }));
    expect(await screen.findByText('Rời trang khi chưa lưu?')).toBeInTheDocument();
  });

  it('keeps a supplier that still loads when the product filter goes', async () => {
    const { calls, user } = openPage('/stock?productId=1', answers);
    expect(await screen.findByText('Mẫu 1 · SKU-1')).toBeInTheDocument();
    const answer = globalThis.fetch;
    let release = (): void => undefined;
    const isReleased = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.stubGlobal('fetch', async (...call: Parameters<typeof fetch>) => {
      const response = await answer(...call);
      await isReleased;
      return response;
    });
    await user.click(screen.getByRole('combobox', { name: 'Lọc theo nhà cung cấp' }));
    await user.click(await screen.findByRole('option', { name: supplier.name }));
    await user.click(screen.getByRole('button', { name: 'Bỏ lọc sản phẩm' }));
    release();
    await waitFor(() => {
      const last = calls.filter(({ call }) => call === 'GET stock-imports').at(-1);
      expect(last?.search).toBe(`?page=1&perPage=10&supplierId=${supplier.id}`);
    });
  });

  it('shows staff the receipts only', async () => {
    const { user } = openPage('/stock', answers, 'STAFF');
    await user.click(await screen.findByRole('button', { name: 'Mở phiếu nhập 12' }));
    const receipt = await screen.findByRole('dialog');
    await waitFor(() => {
      expect(receipt).toHaveTextContent(/560\.000/);
    });
    expect(screen.queryByText('Phiếu nhập mới')).not.toBeInTheDocument();
  });
});
