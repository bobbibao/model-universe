import { ICON_PATHS } from '@mu/ui';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Gift } from '../src/features/gifts/utils/gift';
import { row } from './catalog-fixtures';
import { isWrite, refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

type Answers = Parameters<typeof stubAdminApi>[0];

const giftOf = (values: Partial<Gift> = {}): Gift => ({
  id: 1,
  name: 'Móc khóa Gundam',
  imageUrl: 'https://media.example/keychain.png',
  minOrderVnd: 0,
  productIds: [],
  products: [],
  ...{ itemTypes: [], modelKinds: [], brandNames: [], categoryIds: [] },
  isPerItem: false,
  isActive: true,
  stock: 10,
  givenCount: 3,
  ...values,
});

const openGifts = (answers: Answers = {}, role: 'ADMIN' | 'STAFF' = 'ADMIN') => {
  const calls = stubAdminApi({
    'GET me': () => ({ body: signedIn(role) }),
    'POST agent/server/threads/search': () => ({ body: [] }),
    'GET gifts': () => ({ body: [giftOf()] }),
    'GET /api/v1/products/filters': () => ({ body: { brandNames: ['Bandai', 'Motor Nuclear'] } }),
    'GET categories': () => ({ body: [{ id: 4, name: 'HG 1/144' }] }),
    ...answers,
  });
  return { calls, user: userEvent.setup(), ...openAdmin('/gifts') };
};

const openGiftForm = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  await user.click(await screen.findByRole('button', { name }));
  const heading = screen.getByRole('heading', { name: /^(Thêm quà tặng kèm|Sửa quà tặng:)/ });
  await waitFor(() => {
    expect(heading).toHaveFocus();
  });
};

const pauseNextRequest = () => {
  const fetch = globalThis.fetch;
  let resume: () => void;
  const paused = new Promise<void>((resolve) => {
    resume = resolve;
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(fetch).mockImplementationOnce(async (...args) => {
      await paused;
      return fetch(...args);
    }),
  );
  return () => {
    resume();
  };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('gifts admin page', () => {
  it('shows conditions, statuses, pictures and quiet icon fallback', async () => {
    openGifts({
      'GET gifts': () => ({
        body: [
          giftOf({ id: 1, name: 'Sticker Logo', imageUrl: null, minOrderVnd: 0, stock: 8, isActive: true }),
          giftOf({
            id: 2,
            name: 'Kẹp trưng bày',
            imageUrl: 'https://media.example/stand.png',
            minOrderVnd: 500_000,
            stock: 0,
            isActive: true,
          }),
          giftOf({
            id: 3,
            name: 'Huy hiệu kim loại',
            imageUrl: null,
            minOrderVnd: 0,
            productIds: [11, 12, 13],
            products: [
              { id: 11, name: 'HG Aerial', imageUrl: '' },
              { id: 12, name: 'MG Freedom', imageUrl: '' },
              { id: 13, name: 'RG Nu', imageUrl: '' },
            ],
            isPerItem: true,
            stock: 5,
            isActive: false,
          }),
        ],
      }),
    });

    expect(await screen.findByText('Sticker Logo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tên quà tặng' })).toHaveClass('min-h-7', 'max-sm:min-h-11');
    expect(screen.getByText('Mọi đơn hàng')).toBeInTheDocument();
    expect(screen.getByText('Đang tặng')).toBeInTheDocument();

    expect(screen.getByText('Kẹp trưng bày')).toBeInTheDocument();
    expect(screen.getByText(/Đơn từ 500\.000\s₫/)).toBeInTheDocument();
    expect(screen.getByText('Hết quà')).toBeInTheDocument();

    expect(screen.getByText('Huy hiệu kim loại')).toBeInTheDocument();
    expect(screen.getByText('Kèm 3 sản phẩm, mỗi chiếc một quà')).toBeInTheDocument();
    expect(screen.getByText('Đã tắt')).toBeInTheDocument();

    const rows = screen.getAllByRole('row');
    const picture = within(rows[1]!).getAllByRole('cell')[0]!;
    expect(picture.querySelector('svg path')).toHaveAttribute('d', ICON_PATHS.gift);
    expect(picture.querySelector('img')).toBeNull();
    expect(within(rows[2]!).getByRole('presentation')).toHaveAttribute('src', 'https://media.example/stand.png');
  });

  it('keeps Enter in product search from creating an unrestricted gift', async () => {
    const { user, calls } = openGifts();
    await openGiftForm(user, 'Thêm quà tặng');
    await user.type(screen.getByLabelText(/Tên quà tặng/), 'Sticker');
    await user.type(screen.getByLabelText(/Tồn kho ban đầu/), '5');
    await user.type(screen.getByRole('searchbox', { name: /Sản phẩm áp dụng/ }), 'HG{Enter}');
    expect(calls.filter(({ call }) => call === 'POST gifts')).toHaveLength(0);
  });

  it('keeps the draft until the admin confirms switching gifts or opening stock', async () => {
    const { user } = openGifts({
      'GET gifts': () => ({ body: [giftOf(), giftOf({ id: 2, name: 'Sticker' })] }),
    });
    await openGiftForm(user, 'Sửa Móc khóa Gundam');
    await user.type(screen.getByLabelText(/Tên quà tặng/), ' mới');
    await user.click(screen.getByRole('button', { name: 'Sửa Sticker' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Tiếp tục sửa' }));
    expect(screen.getByLabelText(/Tên quà tặng/)).toHaveValue('Móc khóa Gundam mới');
    await user.click(screen.getByRole('button', { name: 'Đổi tồn kho Sticker' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Bỏ thay đổi' }));
    expect(await screen.findByRole('dialog')).toHaveTextContent('Sticker');
    expect(screen.queryByLabelText(/Tên quà tặng/)).not.toBeInTheDocument();
  });

  it('rejects pasted initial stock without rewriting it', async () => {
    const { user, calls } = openGifts();
    await openGiftForm(user, 'Thêm quà tặng');
    await user.type(screen.getByLabelText(/Tên quà tặng/), 'Sticker');
    const stock = screen.getByLabelText(/Tồn kho ban đầu/);
    for (const text of ['-5', '1.5', '1000000']) {
      await user.clear(stock);
      await user.paste(text);
      await user.click(screen.getByRole('button', { name: 'Lưu quà tặng' }));
      expect(stock).toHaveValue(text);
      expect(stock).toBeInvalid();
    }
    expect(calls.filter(({ call }) => call === 'POST gifts')).toHaveLength(0);
  });

  it('shows the minimum order limit before uploading a picture', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:gift' }));
    const { user, calls } = openGifts();
    await openGiftForm(user, 'Sửa Móc khóa Gundam');
    await user.upload(screen.getByLabelText('Đổi ảnh quà tặng'), new File(['img'], 'gift.png', { type: 'image/png' }));
    const amount = screen.getByLabelText(/Giá trị đơn tối thiểu/);
    await user.type(amount, '3000000000');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(amount).toBeInvalid();
    expect(amount).toHaveAccessibleDescription(/2\.147\.483\.647/);
    expect(calls.some(({ call }) => call === 'POST products/pictures' || call === 'PUT gifts/1')).toBe(false);
  });

  it('adds matching shop products in one action without duplicates or partner goods', async () => {
    const items = [row(1), row(2), row(3, { partnerId: 4 }), row(4)];
    const { user, calls } = openGifts({
      'GET gifts': () => ({ body: [giftOf({ productIds: [1] })] }),
      'GET products': () => ({ body: { items, total: items.length } }),
      'PUT gifts/1': () => ({ body: giftOf({ productIds: [1, 2, 4] }) }),
    });
    await openGiftForm(user, 'Sửa Móc khóa Gundam');
    await user.type(screen.getByRole('searchbox', { name: /Sản phẩm áp dụng/ }), 'Mẫu');
    await user.click(await screen.findByRole('button', { name: 'Chọn cả 2 sản phẩm phù hợp' }));
    expect(screen.getByRole('button', { name: 'Bỏ Mẫu 4' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => {
      expect(calls.find(({ call }) => call === 'PUT gifts/1')?.body).toMatchObject({ productIds: [1, 2, 4] });
    });
  });

  it('never presents a partial search page as the full bulk selection', async () => {
    const { user } = openGifts({
      'GET products': () => ({ body: { items: [row(1), row(2)], total: 501 } }),
    });
    await openGiftForm(user, 'Thêm quà tặng');
    await user.type(screen.getByRole('searchbox', { name: /Sản phẩm áp dụng/ }), 'Mẫu');
    expect(await screen.findByText(/Hãy thu hẹp tìm kiếm/)).toBeVisible();
    expect(screen.queryByRole('button', { name: /Chọn cả/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Mẫu 1/ })).toBeEnabled();
  });

  it('points to the picker when the selection exceeds 500 products', async () => {
    const productIds = Array.from({ length: 500 }, (_, index) => index + 1);
    const { user, calls } = openGifts({
      'GET gifts': () => ({ body: [giftOf({ productIds })] }),
      'GET products': () => ({ body: { items: [row(501, { name: 'HG Aerial', partnerId: null })] } }),
    });
    await openGiftForm(user, 'Sửa Móc khóa Gundam');
    const search = screen.getByLabelText(/Sản phẩm áp dụng \(tùy chọn\)/);
    await user.type(search, 'HG');
    await user.click(await screen.findByText('HG Aerial'));
    await user.click(screen.getByText('Lưu thay đổi'));
    expect(search).toBeInvalid();
    expect(search).toHaveAccessibleDescription(/500 sản phẩm/);
    expect(calls.some(({ call }) => call === 'PUT gifts/1')).toBe(false);
  });

  it('explains a product refusal and keeps the selection for review', async () => {
    const { user } = openGifts({
      'GET gifts': () => ({ body: [giftOf({ productIds: [8] })] }),
      'PUT gifts/1': () => refusal(400, 'GIFT_PRODUCT_INVALID'),
    });
    await openGiftForm(user, 'Sửa Móc khóa Gundam');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/cửa hàng.*xem lại.*sản phẩm/i);
    expect(screen.getByRole('button', { name: 'Bỏ Sản phẩm #8' })).toBeEnabled();
  });

  it('adds a gift with picture upload, shop-only product picker, initial stock and idempotency key', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:gift', revokeObjectURL: () => undefined }));
    const gifts: Gift[] = [];
    const { calls, user } = openGifts({
      'GET gifts': () => ({ body: gifts }),
      'GET products': () => ({
        body: {
          items: [
            row(10, { name: 'HG Aerial', sku: 'HG-10', partnerId: null }),
            row(11, { name: 'PG Unicorn Đối tác', sku: 'PG-11', partnerId: 4 }),
          ],
          page: 1,
          perPage: 10,
          total: 2,
        },
      }),
      'POST products/pictures': () => ({ status: 201, body: ['https://media.example/uploaded-gift.png'] }),
      'POST gifts': (body) => {
        const created = giftOf({
          id: 9,
          ...(body as Omit<Gift, 'id' | 'givenCount' | 'products'>),
          givenCount: 0,
          products: [{ id: 10, name: 'HG Aerial', imageUrl: '/uploads/a.webp' }],
        });
        gifts.push(created);
        return { status: 201, body: created };
      },
    });

    await openGiftForm(user, 'Thêm quà tặng');
    await user.click(screen.getByRole('button', { name: 'Lưu quà tặng' }));
    expect(await screen.findByText('Nhập tên quà tặng.')).toBeInTheDocument();
    expect(calls.filter(({ call }) => call === 'POST gifts')).toHaveLength(0);

    await user.type(screen.getByLabelText(/Tên quà tặng/), '  Móc khóa RX-78  ');
    await user.type(screen.getByLabelText(/Tồn kho ban đầu/), '25');
    await user.upload(
      screen.getByLabelText('Chọn ảnh quà tặng'),
      new File(['img'], 'keychain.png', { type: 'image/png' }),
    );
    await user.type(screen.getByLabelText(/Giá trị đơn tối thiểu/), '300000');

    await user.type(screen.getByRole('searchbox', { name: /Sản phẩm áp dụng/ }), 'HG');
    expect(await screen.findByRole('button', { name: /PG Unicorn Đối tác/ })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /HG Aerial/ }));
    await user.click(screen.getByRole('switch', { name: 'Tặng theo từng chiếc' }));

    const resume = pauseNextRequest();
    await user.click(screen.getByRole('button', { name: 'Lưu quà tặng' }));
    expect(screen.getByLabelText(/Tên quà tặng/)).toBeDisabled();
    expect(screen.getByLabelText(/Tồn kho ban đầu/)).toBeDisabled();
    expect(screen.getByLabelText(/Giá trị đơn tối thiểu/)).toBeDisabled();
    expect(screen.getByRole('searchbox', { name: /Sản phẩm áp dụng/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Bỏ HG Aerial' })).toBeDisabled();
    resume();

    expect(await screen.findByText('Móc khóa RX-78')).toBeInTheDocument();
    expect(screen.getByText(/Đơn từ 300\.000\s₫ và kèm 1 sản phẩm, mỗi chiếc một quà/)).toBeInTheDocument();

    const addCall = calls.find(({ call }) => call === 'POST gifts');
    expect(addCall?.requestKey).toMatch(/\S+/);
    expect(addCall?.body).toEqual({
      name: 'Móc khóa RX-78',
      imageUrl: 'https://media.example/uploaded-gift.png',
      minOrderVnd: 300_000,
      productIds: [10],
      ...{ itemTypes: [], modelKinds: [], brandNames: [], categoryIds: [] },
      isPerItem: true,
      isActive: true,
      stock: 25,
    });
  });

  it('edits a gift terms without ever sending stock', async () => {
    let current = giftOf({
      id: 4,
      name: 'Móc khóa cũ',
      imageUrl: 'https://media.example/old.png',
      minOrderVnd: 200_000,
      productIds: [10],
      products: [{ id: 10, name: 'HG Aerial', imageUrl: '/uploads/a.webp' }],
      isPerItem: false,
      isActive: true,
      stock: 15,
    });
    const { calls, user } = openGifts({
      'GET gifts': () => ({ body: [current] }),
      'PUT gifts/4': (body) => {
        current = { ...current, ...(body as Partial<Gift>), products: [] };
        return { body: current };
      },
    });

    await openGiftForm(user, 'Sửa Móc khóa cũ');
    expect(screen.queryByLabelText(/Tồn kho ban đầu/)).not.toBeInTheDocument();

    const nameInput = screen.getByLabelText(/Tên quà tặng/);
    await user.clear(nameInput);
    await user.type(nameInput, 'Móc khóa mới');
    await user.click(screen.getByRole('button', { name: 'Bỏ ảnh' }));
    await user.click(screen.getByRole('button', { name: 'Bỏ HG Aerial' }));
    await user.click(screen.getByRole('switch', { name: 'Đang tặng' }));
    const resume = pauseNextRequest();
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    for (const name of ['Thêm quà tặng', 'Sửa Móc khóa cũ', 'Đổi tồn kho Móc khóa cũ', 'Xóa Móc khóa cũ']) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }
    resume();

    expect(await screen.findByText('Móc khóa mới')).toBeInTheDocument();
    expect(screen.getByText('Đã tắt')).toBeInTheDocument();

    const editCall = calls.find(({ call }) => call === 'PUT gifts/4');
    expect(editCall?.body).toEqual({
      name: 'Móc khóa mới',
      imageUrl: null,
      minOrderVnd: 200_000,
      productIds: [],
      ...{ itemTypes: [], modelKinds: [], brandNames: [], categoryIds: [] },
      isPerItem: false,
      isActive: false,
    });
    expect(editCall?.body).not.toHaveProperty('stock');
  });

  it('gives a gift to groups of models, which keep the brand that is gone', async () => {
    let current = giftOf({ brandNames: ['Hãng cũ'] });
    const { calls, user } = openGifts({
      'GET gifts': () => ({ body: [current] }),
      'PUT gifts/1': (body) => {
        current = { ...current, ...(body as Partial<Gift>) };
        return { body: current };
      },
    });
    expect(await screen.findByText('Kèm hãng Hãng cũ')).toBeInTheDocument();
    await openGiftForm(user, 'Sửa Móc khóa Gundam');
    await user.click(await screen.findByRole('checkbox', { name: 'Motor Nuclear' }));
    await user.click(screen.getByRole('checkbox', { name: 'Hãng cũ' }));
    await user.click(screen.getByRole('checkbox', { name: 'Hàng 2hand' }));
    await user.click(screen.getByRole('checkbox', { name: 'HG 1/144' }));
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(await screen.findByText('Kèm Hàng 2hand, hãng Motor Nuclear, 1 danh mục')).toBeInTheDocument();
    expect(calls.find(({ call }) => call === 'PUT gifts/1')?.body).toMatchObject({
      ...{ itemTypes: ['preowned'], modelKinds: [], brandNames: ['Motor Nuclear'], categoryIds: [4], productIds: [] },
    });
  });

  it('rejects malformed adjustments and deductions over 100,000 even when there is enough stock', async () => {
    const { user, calls } = openGifts({
      'GET gifts': () => ({ body: [giftOf({ stock: 120_000 })] }),
    });
    await user.click(await screen.findByRole('button', { name: 'Đổi tồn kho Móc khóa Gundam' }));
    await user.click(screen.getByRole('combobox', { name: 'Thao tác' }));
    await user.click(await screen.findByRole('option', { name: 'Trừ hao hụt (-)' }));
    const quantity = screen.getByLabelText(/Số lượng/);
    const save = screen.getByRole('button', { name: 'Lưu tồn kho' });
    for (const text of ['1.5', '-5', '1000000', '100001']) {
      await user.clear(quantity);
      await user.paste(text);
      await user.click(save);
      expect(quantity).toHaveValue(text);
      expect(quantity).toBeInvalid();
    }
    expect(calls.some(({ call }) => call === 'POST gifts/1/stock')).toBe(false);
  });

  it('locks the quantity while saving a balance that exceeds 100,000', async () => {
    let stock = 99_999;
    const { user, calls } = openGifts({
      'GET gifts': () => ({ body: [giftOf({ stock })] }),
      'POST gifts/1/stock': () => {
        stock = 100_001;
        return { body: giftOf({ stock }) };
      },
    });
    await user.click(await screen.findByRole('button', { name: 'Đổi tồn kho Móc khóa Gundam' }));
    const quantity = screen.getByLabelText(/Số lượng/);
    await user.type(quantity, '2');
    expect(screen.getByText('99.999 → 100.001')).toBeInTheDocument();
    const resume = pauseNextRequest();
    await user.click(screen.getByRole('button', { name: 'Lưu tồn kho' }));
    expect(quantity).toBeDisabled();
    resume();
    expect(await screen.findByText('100.001')).toBeInTheDocument();
    expect(calls.find(({ call }) => call === 'POST gifts/1/stock')?.body).toEqual({ change: 2 });
  });

  it('refreshes a refused subtraction and checks the same quantity against the latest balance', async () => {
    let stock = 5;
    const { user, calls } = openGifts({
      'GET gifts': () => ({ body: [giftOf({ stock })] }),
      'POST gifts/1/stock': () => {
        stock = 2;
        return refusal(409, 'GIFT_STOCK_TOO_LOW');
      },
    });
    await user.click(await screen.findByRole('button', { name: 'Đổi tồn kho Móc khóa Gundam' }));
    await user.click(screen.getByRole('combobox', { name: 'Thao tác' }));
    await user.click(await screen.findByRole('option', { name: 'Trừ hao hụt (-)' }));
    await user.type(screen.getByLabelText(/Số lượng/), '4');
    const save = screen.getByRole('button', { name: 'Lưu tồn kho' });
    await user.click(save);
    expect(screen.getByText('2 → -2')).toBeInTheDocument();
    expect(screen.getByLabelText(/Số lượng/)).toHaveValue('4');
    await user.click(save);
    expect(screen.getByText('Số lượng trừ vượt quá tồn kho hiện tại.')).toBeInTheDocument();
    expect(calls.filter(({ call }) => call === 'POST gifts/1/stock')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    await user.click(screen.getByRole('button', { name: 'Đổi tồn kho Móc khóa Gundam' }));
    expect(within(screen.getByRole('dialog')).getByText('2')).toBeInTheDocument();
  });

  it('hides stale rows on a failed refresh and retries only the read', async () => {
    let stock = 10;
    let shouldFail = false;
    const { user, calls } = openGifts({
      'GET gifts': () => (shouldFail ? { status: 500 } : { body: [giftOf({ stock })] }),
      'POST gifts/1/stock': () => {
        stock = 15;
        shouldFail = true;
        return { body: giftOf({ stock }) };
      },
    });
    await user.click(await screen.findByRole('button', { name: 'Đổi tồn kho Móc khóa Gundam' }));
    await user.type(screen.getByLabelText(/Số lượng/), '5');
    await user.click(screen.getByRole('button', { name: 'Lưu tồn kho' }));
    expect(calls.filter(({ call }) => call === 'GET gifts')).toHaveLength(2);
    const retry = within(screen.getByRole('alert')).getByRole('button', { name: 'Thử lại' });
    expect(screen.queryByRole('button', { name: 'Đổi tồn kho Móc khóa Gundam' })).not.toBeInTheDocument();
    shouldFail = false;
    await user.click(retry);
    expect(await screen.findByText('15')).toBeInTheDocument();
    expect(calls.filter(({ call }) => call === 'POST gifts/1/stock')).toHaveLength(1);
  });

  it('changes stock with an idempotency key and shows Vietnamese refusal on GIFT_STOCK_TOO_LOW', async () => {
    let current = giftOf({ id: 7, name: 'Sticker bộ', stock: 5 });
    let shouldFailNext = true;
    let shouldFailRefresh = false;
    const { calls, user } = openGifts({
      'GET gifts': () => (shouldFailRefresh ? { status: 500 } : { body: [current] }),
      'POST gifts/7/stock': (body) => {
        const { change } = body as { change: number };
        if (shouldFailNext) {
          shouldFailNext = false;
          shouldFailRefresh = true;
          return refusal(409, 'GIFT_STOCK_TOO_LOW');
        }
        current = { ...current, stock: current.stock + change };
        return { body: current };
      },
    });

    await user.click(await screen.findByRole('button', { name: 'Đổi tồn kho Sticker bộ' }));
    const dialog = await screen.findByRole('dialog');

    await user.click(within(dialog).getByRole('combobox', { name: 'Thao tác' }));
    await user.click(await screen.findByRole('option', { name: 'Trừ hao hụt (-)' }));
    await user.type(within(dialog).getByLabelText(/Số lượng/), '4');
    expect(within(dialog).getByText('5 → 1')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Lưu tồn kho' }));
    expect(await within(dialog).findByText(/Không đủ quà trong kho/)).toBeInTheDocument();
    expect(within(dialog).queryByText('5 → 1')).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Lưu tồn kho' })).toBeDisabled();
    shouldFailRefresh = false;
    await user.click(within(dialog).getByRole('button', { name: 'Thử lại' }));
    expect(await within(dialog).findByText('5 → 1')).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/Số lượng/)).toHaveValue('4');

    // Retrying the exact same stock change keeps the same Idempotency-Key.
    await user.click(within(dialog).getByRole('button', { name: 'Lưu tồn kho' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    const stockCalls = calls.filter(({ call }) => call === 'POST gifts/7/stock');
    expect(stockCalls).toHaveLength(2);
    expect(stockCalls[0]?.body).toEqual({ change: -4 });
    expect(stockCalls[0]?.requestKey).toMatch(/\S+/);
    expect(stockCalls[1]?.requestKey).toBe(stockCalls[0]?.requestKey);
    expect(within(screen.getAllByRole('row')[1]!).getByText('1')).toBeInTheDocument();
  });

  it('deletes a gift only after confirmation', async () => {
    let gifts = [giftOf({ id: 3, name: 'Túi vải mini' })];
    const { calls, user } = openGifts({
      'GET gifts': () => ({ body: gifts }),
      'DELETE gifts/3': () => {
        gifts = [];
        return { status: 204 };
      },
    });

    await user.click(await screen.findByRole('button', { name: 'Xóa Túi vải mini' }));
    expect(await screen.findByText('Xóa quà tặng Túi vải mini?')).toBeInTheDocument();
    expect(screen.getByText(/đơn hàng đã nhận quà này vẫn giữ nguyên/i)).toBeInTheDocument();
    expect(calls.filter(({ call }) => call === 'DELETE gifts/3')).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Xóa quà tặng' }));
    expect(
      await screen.findByText('Chưa có quà tặng kèm nào. Bấm "Thêm quà tặng" để tạo quà tự động kèm theo đơn hàng.'),
    ).toBeInTheDocument();
    expect(calls.filter(({ call }) => call === 'DELETE gifts/3')).toHaveLength(1);
  });

  it('shows empty state when there are no gifts', async () => {
    openGifts({ 'GET gifts': () => ({ body: [] }) });
    expect(
      await screen.findByText('Chưa có quà tặng kèm nào. Bấm "Thêm quà tặng" để tạo quà tự động kèm theo đơn hàng.'),
    ).toBeInTheDocument();
  });

  it('shows LoadProblem with retry on load failure without faking an empty list', async () => {
    let shouldFail = true;
    const { user } = openGifts({
      'GET gifts': () =>
        shouldFail
          ? { status: 500, body: { error: 'internal', code: 'internal' } }
          : { body: [giftOf({ id: 1, name: 'Móc khóa sau khi thử lại' })] },
    });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Chưa thực hiện được/);
    expect(screen.queryByText(/^Chưa có quà tặng kèm nào\./)).not.toBeInTheDocument();

    shouldFail = false;
    await user.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Móc khóa sau khi thử lại')).toBeInTheDocument();
  });

  it('refuses staff by redirecting away from /gifts without loading or writing gifts', async () => {
    const { address, calls } = openGifts(
      {
        'GET orders': () => ({ body: { items: [], page: 1, perPage: 20, total: 0 } }),
        'GET orders/stats': () => ({
          body: {
            toConfirm: 0,
            processing: 0,
            shipping: 0,
            receivableVnd: 0,
            unpaidOrders: 0,
            cancellationRequests: 0,
          },
        }),
      },
      'STAFF',
    );

    await waitFor(() => {
      expect(address()).toBe('/orders');
    });
    const nav = await screen.findByRole('navigation', { name: 'Điều hướng nhân viên' });
    expect(within(nav).queryByRole('link', { name: 'Quà tặng kèm' })).not.toBeInTheDocument();
    expect(calls.filter(({ call }) => call === 'GET gifts')).toHaveLength(0);
    expect(calls.filter(({ call }) => isWrite(call))).toHaveLength(0);
  });

  it('shows forbidden message without retry when the server refuses with 403', async () => {
    openGifts({ 'GET gifts': () => refusal(403, 'FORBIDDEN') });

    expect(await screen.findByRole('alert')).toHaveTextContent(/Bạn không có quyền thực hiện việc này/);
    expect(screen.queryByRole('button', { name: 'Thử lại' })).not.toBeInTheDocument();
    expect(screen.queryByText(/^Chưa có quà tặng kèm nào\./)).not.toBeInTheDocument();
  });
});
