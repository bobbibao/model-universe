import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Product } from '../src/features/products/utils/product';
import { product, row, supplier } from './catalog-fixtures';
import { refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

type Answers = Parameters<typeof stubAdminApi>[0];

const SUMMARY = { models: 2, products: 2, stock: 6, stockLevels: [3] };

const openPage = (path: string, answers: Answers = {}, role: 'ADMIN' | 'STAFF' = 'ADMIN') => {
  const calls = stubAdminApi({
    'GET me': () => ({ body: signedIn(role) }),
    'GET categories': () => ({ body: [] }),
    'GET condition-nodes': () => ({ body: [] }),
    'GET suppliers/options': () => ({ body: [supplier] }),
    ...answers,
  });
  return { calls, user: userEvent.setup(), ...openAdmin(path) };
};

const blocked = (details: readonly object[]) => ({
  status: 409,
  body: { error: '-', code: 'conflict', reason: 'BULK_PRODUCT_BLOCKED', details },
});

const editor = (shown: Product): Answers => ({
  'GET products/1': () => ({ body: shown }),
  'GET products/1/stock-adjustments': () => ({ body: [] }),
  'GET products/5': () => ({ body: shown }),
  'GET products/5/stock-adjustments': () => ({ body: [] }),
});

beforeEach(() => {
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:picture' }));
});

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe('the product list', () => {
  const list: Answers = {
    'GET products': () => ({
      body: { items: [row(1), row(2, { partnerId: 9 })], page: 1, perPage: 20, total: 2, summary: SUMMARY },
    }),
  };

  it('asks for what its address says and sorts on the server', async () => {
    const { calls, user, address } = openPage('/products?state=active&page=2', list);
    await user.click(await screen.findByRole('button', { name: 'Tồn kho' }));
    await waitFor(() => {
      expect(address()).toBe('/products?state=active&sort=stock&direction=asc');
    });
    const searches = calls.filter(({ call }) => call === 'GET products').map(({ search }) => search);
    expect(searches[0]).toContain('page=2');
    expect(searches.at(-1)).toContain('sort=stock&direction=asc');
  });

  it('changes the chosen products of the shop at once and names the one that was refused', async () => {
    const { calls, user } = openPage('/products', {
      ...list,
      'POST products/bulk': () => blocked([{ path: 'items.0', message: '-', reason: 'CATALOG_REVIEW_REQUIRED' }]),
    });
    expect(await screen.findByRole('checkbox', { name: 'Chọn Mẫu 2' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'Chọn Mẫu 1' }));
    await user.click(screen.getByRole('button', { name: 'Sửa hàng loạt' }));
    const dialog = within(await screen.findByRole('dialog'));
    const choose = async (name: string, option: string) => {
      await user.click(dialog.getByRole('combobox', { name }));
      await user.click(await screen.findByRole('option', { name: option }));
    };
    const save = dialog.getByRole('button', { name: 'Áp dụng cho 1 sản phẩm' });
    await choose('Nổi bật', 'Bật nổi bật');
    await choose('Trạng thái bán', 'Ngưng bán (ẩn khỏi cửa hàng)');
    expect(save).toBeDisabled();
    await choose('Trạng thái bán', 'Bán lại (hiện trên cửa hàng)');
    await choose('Trạng thái kho', 'Cách ly kiểm tra');
    await choose('Báo giá thu mua, trade và cầm cố', 'Không dùng');
    await user.click(save);
    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'Chưa cập nhật sản phẩm nào vì: #1 Mẫu 1: Hãy kiểm tra và lưu loại hàng',
    );
    expect(calls.at(-1)).toMatchObject({
      call: 'POST products/bulk',
      body: {
        items: [{ productId: 1, expectedUpdatedAt: row(1).updatedAt }],
        changes: { isArchived: false, inventoryStatus: 'quarantine', isServiceReference: false, isFeatured: true },
      },
    });
  });

  it('takes chosen products off sale after one question', async () => {
    const { calls, user } = openPage('/products', {
      ...list,
      'POST products/bulk': () => ({ body: { selectedCount: 1, updatedCount: 1 } }),
    });
    await user.click(await screen.findByRole('checkbox', { name: 'Chọn Mẫu 1' }));
    await user.click(screen.getByRole('button', { name: 'Ngưng bán' }));
    expect(calls.some(({ call }) => call === 'POST products/bulk')).toBe(false);
    await user.click(await screen.findByRole('button', { name: 'Ngưng bán 1 sản phẩm' }));
    expect(await screen.findByText('Đã ngưng bán 1 sản phẩm.')).toBeInTheDocument();
    expect(calls.find(({ call }) => call === 'POST products/bulk')?.body).toMatchObject({
      changes: { isArchived: true },
    });
    expect(screen.queryByRole('button', { name: 'Bán lại' })).not.toBeInTheDocument();
  });

  it('shows as many rows as chosen, also the next time', async () => {
    const { calls, user } = openPage('/products', list);
    await user.click(await screen.findByRole('combobox', { name: 'Số dòng mỗi trang' }));
    await user.click(await screen.findByRole('option', { name: 'Tất cả' }));
    const lastSearch = () => calls.filter(({ call }) => call === 'GET products').at(-1)?.search;
    await waitFor(() => {
      expect(lastSearch()).toContain('perPage=500');
    });
    cleanup();
    const again = openPage('/products', list);
    await screen.findByRole('link', { name: 'Mẫu 1' });
    expect(again.calls.find(({ call }) => call === 'GET products')?.search).toContain('perPage=500');
  });

  it('is the same list, at the same row, after a product; the menu opens the plain one', async () => {
    const { user, address } = openPage('/products?q=mẫu&state=active&page=2', { ...list, ...editor(product()) });
    await screen.findByRole('link', { name: 'Mẫu 1' });
    const table = () => screen.getByRole('region', { name: 'Danh sách sản phẩm' });
    table().scrollTop = 240;
    const before = address();
    // Anywhere in the row, here its last cell.
    await user.click(
      within(screen.getByRole('row', { name: /Mẫu 1/ }))
        .getAllByRole('cell')
        .at(-1)!,
    );
    await user.click(await screen.findByRole('link', { name: 'Về danh sách' }));
    await screen.findByRole('link', { name: 'Mẫu 1' });
    expect(address()).toBe(before);
    expect(table().scrollTop).toBe(240);

    await user.click(screen.getByRole('link', { name: 'Danh mục mô hình' }));
    await waitFor(() => {
      expect(address()).toBe('/products');
    });
  });

  it('lets staff look, not change many at once', async () => {
    openPage('/products', list, 'STAFF');
    expect(await screen.findByRole('link', { name: 'Mẫu 1' })).toHaveAttribute('href', '/products/1');
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });
});

describe('one product', () => {
  it('sends only the new price, with the list price that was on screen, and shows what the server made of it', async () => {
    let shown = product();
    const { calls, user } = openPage('/products/5', {
      ...editor(shown),
      'GET products/5': () => ({ body: shown }),
      'PATCH products/5': () => {
        shown = product({ sellingPriceVnd: 700_000, listPriceVnd: 777_778 });
        return { body: shown };
      },
    });
    const price = await screen.findByLabelText(/Giá bán thực S/);
    await user.clear(price);
    await user.type(price, '700000');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(await screen.findByText('Mọi thay đổi đã được lưu.')).toBeInTheDocument();
    expect(screen.getByText(/777\.778/)).toBeInTheDocument();
    expect(calls.find(({ call }) => call === 'PATCH products/5')?.body).toEqual({
      sellingPriceVnd: 700_000,
      expectedListPriceVnd: 555_556,
    });
  });

  it('keeps what was typed when the server refuses it', async () => {
    const { user } = openPage('/products/5', {
      ...editor(product()),
      'PATCH products/5': () => refusal(409, 'SKU_TAKEN'),
    });
    const sku = await screen.findByLabelText(/^SKU/);
    await user.clear(sku);
    await user.type(sku, 'MG-02');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Đã có sản phẩm khác dùng SKU này.');
    expect(sku).toHaveValue('MG-02');
  });

  it('asks before a hidden product goes on sale', async () => {
    const hidden = product({ isArchived: true, listingStatus: 'review' });
    const { calls, user } = openPage('/products/5', {
      ...editor(hidden),
      'PATCH products/5': () => ({ body: product() }),
    });
    await user.click(await screen.findByRole('switch', { name: 'Đang bán' }));
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(calls.some(({ call }) => call === 'PATCH products/5')).toBe(false);
    await user.click(await screen.findByRole('button', { name: 'Lưu và đăng bán' }));
    await waitFor(() => {
      expect(calls.find(({ call }) => call === 'PATCH products/5')?.body).toEqual({ isArchived: false });
    });
  });

  it('shows staff a product on sale without letting them change it', async () => {
    openPage('/products/5', editor(product()), 'STAFF');
    expect(await screen.findByText(/Chỉ quản trị viên sửa được/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Tên sản phẩm/)).toBeDisabled();
    for (const name of ['Lưu thay đổi', 'Ngừng bán', 'Điều chỉnh tồn kho', 'Lưu xác minh'])
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
  });

  it('asks before unsaved changes are left behind', async () => {
    const { user, address } = openPage('/products/5', editor(product()));
    await user.type(await screen.findByLabelText('Mã mẫu'), '-B');
    await user.click(screen.getByRole('link', { name: 'Về danh sách' }));
    await user.click(await screen.findByRole('button', { name: 'Ở lại' }));
    expect(address()).toBe('/products/5');
    expect(screen.getByLabelText('Mã mẫu')).toHaveValue('MG-01-B');
  });

  it('corrects the stock against the number on screen, with a reason', async () => {
    const { calls, user } = openPage('/products/5', {
      ...editor(product()),
      'POST stock-adjustments': () => ({
        body: { adjusted: [{ productId: 5, stock: 1, stockBefore: 3 }], skippedCount: 0 },
      }),
    });
    await user.click(await screen.findByRole('button', { name: 'Điều chỉnh tồn kho' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByLabelText(/Số lượng thực tế/), '1');
    await user.click(dialog.getByRole('button', { name: 'Lưu điều chỉnh' }));
    expect(dialog.getByRole('alert')).toHaveTextContent('Chọn lý do.');
    await user.click(dialog.getByRole('combobox', { name: /Lý do/ }));
    await user.click(await screen.findByRole('option', { name: 'Mất, thất lạc' }));
    await user.click(dialog.getByRole('button', { name: 'Lưu điều chỉnh' }));
    expect(await screen.findByText('Đã điều chỉnh tồn kho 1 sản phẩm.')).toBeInTheDocument();
    expect(calls.find(({ call }) => call === 'POST stock-adjustments')?.body).toEqual({
      items: [{ productId: 5, expectedStock: 3 }],
      correction: { mode: 'set', value: 1 },
      reason: 'lost',
      note: null,
    });
  });
});

describe('a new product', () => {
  it('opens the tab with the first wrong field', async () => {
    const { user } = openPage('/products/5', editor(product()));
    await user.click(await screen.findByRole('tab', { name: /Đóng gói/ }));
    const length = screen.getByLabelText(/^Dài/);
    await user.clear(length);
    await user.type(length, '-1');
    await user.click(screen.getByRole('tab', { name: 'Thông tin & ảnh' }));
    await user.click(screen.getByRole('button', { name: /^Lưu/ }));
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Đóng gói/ })).toHaveAttribute('aria-selected', 'true');
    });
    await waitFor(() => {
      expect(screen.getByLabelText(/^Dài/)).toHaveFocus();
    });
  });

  it('uploads the picture once and repeats a lost request with the same key', async () => {
    let attempts = 0;
    const { calls, user, address } = openPage('/products/create', {
      ...editor(product()),
      'POST products/pictures': () => ({ status: 201, body: ['https://media.example/a.png'] }),
      'POST products': () => {
        attempts += 1;
        if (attempts === 1) throw new TypeError('connection lost');
        return { status: 201, body: product() };
      },
    });
    await user.click(await screen.findByRole('button', { name: 'Tạo sản phẩm' }));
    expect(await screen.findByText('Vui lòng chọn ảnh chính.')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Tên sản phẩm/), 'MG Freedom');
    await user.type(screen.getByLabelText(/Thương hiệu/), 'Bandai');
    await user.type(screen.getByLabelText(/^SKU/), 'MG-01');
    await user.type(screen.getByLabelText(/Giá bán thực S/), '500000');
    await user.click(screen.getByRole('combobox', { name: /Loại mô hình/ }));
    await user.click(await screen.findByRole('option', { name: /Metal Build/ }));
    await user.upload(screen.getByLabelText('Thêm ảnh'), new File(['x'], 'a.png', { type: 'image/png' }));
    await user.click(screen.getByRole('button', { name: 'Tạo sản phẩm' }));
    expect(await screen.findByText(/Không kết nối được với máy chủ/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tạo sản phẩm' }));
    await waitFor(() => {
      expect(address()).toBe('/products/5');
    });
    expect(calls.filter(({ call }) => call === 'POST products/pictures')).toHaveLength(1);
    const [first, second] = calls.filter(({ call }) => call === 'POST products');
    expect(first?.requestKey).toBeTruthy();
    expect(second?.requestKey).toBe(first?.requestKey);
    expect(second?.body).toMatchObject({
      imageUrl: 'https://media.example/a.png',
      sellingPriceVnd: 500_000,
      modelKind: 'metal_build',
    });
  });
});

it('counts only what is on sale above the list, and not what is hidden', async () => {
  const totals = { averageDaysInStock: 0, brands: 1, inStock: 2, listValueVnd: 0, names: 2, outOfStock: 0 };
  openPage('/products', {
    'GET categories': () => ({ body: [] }),
    'GET products': () => ({ body: { items: [], page: 1, perPage: 20, total: 0 } }),
    'GET products/stats': () => ({
      body: {
        totals: { ...totals, stock: 67, models: 152, products: 155, costVnd: 1, sellingValueVnd: 2, withoutCost: 0 },
        brands: [],
        conditions: [],
      },
    }),
  });
  expect(await screen.findByText('152 mẫu · 155 sản phẩm đang bán')).toBeInTheDocument();
  expect(screen.getByText('67')).toBeInTheDocument();
});

it('keeps staff out of the stock report', async () => {
  const totals = { averageDaysInStock: 0, brands: 0, costVnd: 0, inStock: 0, listValueVnd: 0, models: 0, names: 0 };
  const { address } = openPage(
    '/products/report',
    {
      'GET products/stats': () => ({
        body: {
          totals: { ...totals, outOfStock: 0, products: 0, sellingValueVnd: 0, stock: 0, withoutCost: 0 },
          brands: [],
          conditions: [],
        },
      }),
    },
    'STAFF',
  );
  await waitFor(() => {
    expect(address()).toBe('/orders');
  });
});

it('shows lot costs, current listing price and the price recorded in a delivered order', async () => {
  const receivedAt = '2027-01-01T00:00:00.000Z';
  const { user } = openPage('/products/1', {
    ...editor(product({ id: 1, stock: 3, sellingPriceVnd: 1_500_000 })),
    'GET products/1/stock-lots': () => ({
      body: [
        { lotId: 2, receivedAt, quantity: 3, unitsLeft: 2, unitCostVnd: 700_000, reservedUnits: 1, orders: [] },
        {
          lotId: 3,
          receivedAt,
          quantity: 1,
          unitsLeft: 1,
          unitCostVnd: 800_000,
          reservedUnits: 0,
          orders: [{ orderId: 54, status: 'DELIVERED', quantity: 0, returned: 1, unitPriceVnd: 1_300_000 }],
        },
        {
          lotId: 1,
          receivedAt,
          quantity: 1,
          unitsLeft: 0,
          unitCostVnd: 900_000,
          reservedUnits: 0,
          orders: [{ orderId: 55, status: 'DELIVERED', quantity: 1, returned: 0, unitPriceVnd: 1_200_000 }],
        },
      ],
    }),
  });
  await user.click(await screen.findByRole('tab', { name: 'Bán hàng theo lô' }));
  const tab = await screen.findByRole('tabpanel', { name: 'Bán hàng theo lô' });
  expect(within(tab).getByText(/1\.500\.000/)).toBeInTheDocument();
  await user.click(within(tab).getByText('Lô #1'));
  expect(within(tab).getByRole('link', { name: 'Đơn #55' })).toHaveAttribute('href', '/orders/55');
  expect(within(tab).getByText(/1\.200\.000/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Xem phiếu nhập kho' })).toHaveAttribute('href', '/stock?productId=1');
  await user.click(within(tab).getByText('Lô #3'));
  const returned = within(tab).getByRole('link', { name: 'Đơn #54' }).closest('li');
  expect(returned).toHaveTextContent('Đã nhập trả toàn bộ');
  expect(returned).toHaveTextContent(/1\.300\.000/);
  expect(returned).not.toHaveTextContent('0 chiếc');
  await user.click(within(tab).getByRole('combobox', { name: 'Lọc lô hàng' }));
  await user.click(await screen.findByRole('option', { name: 'Có hàng đã bán' }));
  expect(within(tab).queryByText('Lô #3')).not.toBeInTheDocument();
  expect(within(tab).getByText('Lô #1')).toBeInTheDocument();
  await user.click(within(tab).getByRole('combobox', { name: 'Lọc lô hàng' }));
  await user.click(await screen.findByRole('option', { name: 'Còn hàng' }));
  expect(within(tab).queryByText('Lô #1')).not.toBeInTheDocument();
  expect(within(tab).getByText('Lô #2')).toBeInTheDocument();
});
