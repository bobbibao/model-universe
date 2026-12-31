import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { row } from './catalog-fixtures';
import { refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { orderOf } from './order-fixtures';
import { openAdmin } from './render-admin';
import { deliveryOf } from './shipping-fixtures';

type Answers = Parameters<typeof stubAdminApi>[0];

const AERIAL = row(3, { name: 'HG Aerial', sku: 'HG-AERIAL', stock: 8, partnerId: null, isArchived: false });
const OF_PARTNER = row(4, { name: 'MG Sazabi', sku: 'MU-P1', stock: 1, partnerId: 6, isArchived: false });
const CUSTOMER = { id: 12, name: 'An Nguyễn', email: 'an@shop.example', phone: '0900000001' };

const QUOTE = 'POST /api/v1/cart/quote';
const SELL = 'POST direct-sales';
const quoteOf = (priceVnd: number, stock: number) => (body: unknown) => {
  const { items } = body as { items: { productId: number; quantity: number }[] };
  const lines = items.map(({ productId, quantity }) => ({
    ...{ productId, quantity, availableStock: stock, status: quantity > stock ? 'INSUFFICIENT_STOCK' : 'OK' },
    lineTotalVnd: quantity > stock ? 0 : quantity * priceVnd,
    product: { id: productId, salePriceVnd: priceVnd },
  }));
  // Staff with a rank of their own: what they would pay is not what the customer pays.
  return { body: { lines, subtotalVnd: lines.reduce((sum, line) => sum + line.lineTotalVnd, 0), totalVnd: 1 } };
};

const openSale = (answers: Answers = {}) => {
  const calls = stubAdminApi({
    'GET me': () => ({ body: signedIn('STAFF') }),
    'GET products': () => ({ body: { items: [AERIAL, OF_PARTNER], page: 1, perPage: 10, total: 2 } }),
    'GET direct-sales/customers': () => ({ body: [CUSTOMER] }),
    'GET orders/21': () => ({ body: orderOf() }),
    'GET notifications/orders/21': () => ({ body: { alerts: [], customerNotices: [] } }),
    'GET orders/21/shipments': () => ({ body: deliveryOf() }),
    [QUOTE]: quoteOf(500_000, 8),
    [SELL]: () => ({ status: 201, body: { orderId: 21 } }),
    ...answers,
  });
  const sales = () => calls.filter(({ call }) => call === SELL).map(({ body }) => body as Record<string, unknown>);
  return { sales, user: userEvent.setup(), ...openAdmin('/orders/new') };
};

const pick = async (user: UserEvent, name: RegExp): Promise<void> => {
  await user.type(await screen.findByLabelText('Thêm mô hình'), 'mo hinh');
  await user.click(await screen.findByRole('button', { name }));
};
const choose = async (user: UserEvent, field: string, option: string): Promise<void> => {
  await user.click(screen.getByRole('combobox', { name: field }));
  await user.click(await screen.findByRole('option', { name: option }));
};
const totalReads = async (total: RegExp): Promise<void> => {
  const line = await screen.findByText(/^Tổng thanh toán/);
  await waitFor(() => {
    expect(line).toHaveTextContent(total);
  });
};
const pay = async (user: UserEvent, reference = 'PT-2026-0001'): Promise<void> => {
  await user.type(screen.getByLabelText(/^Mã phiếu thu/), reference);
  await user.click(await screen.findByLabelText(/^Tôi đã kiểm tra cửa hàng thực nhận đủ/));
};
const HAND_OVER = 'Thu tiền và hoàn tất bàn giao';

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('a sale at the counter', () => {
  it('sells to an account at the total of the server, and opens the order', async () => {
    const { sales, user, address } = openSale();
    await pick(user, /HG Aerial/);
    await user.click(screen.getByRole('button', { name: 'Thêm HG Aerial' }));
    await totalReads(/1\.000\.000/);

    await user.type(screen.getByLabelText(/^Tìm khách đã có tài khoản/), 'an@');
    await user.click(await screen.findByRole('button', { name: /An Nguyễn/ }));
    await pay(user);
    await user.click(screen.getByRole('button', { name: HAND_OVER }));

    await waitFor(() => {
      expect(address()).toBe('/orders/21');
    });
    expect(sales()).toEqual([
      {
        requestKey: expect.any(String) as string,
        ...{ channel: 'COUNTER', fulfillment: 'HANDOVER', customerUserId: 12, note: '' },
        recipient: { recipientName: 'An Nguyễn', phone: '0900000001', address: '', city: '' },
        ...{ items: [{ productId: 3, quantity: 2 }], expectedTotalVnd: 1_000_000 },
        payment: { method: 'CASH', externalReference: 'PT-2026-0001', isMoneyVerified: true },
      },
    ]);
  });

  it('clears stale customer results on search error and clears the error when emptied', async () => {
    let shouldFail = false;
    const { user } = openSale({
      'GET direct-sales/customers': () =>
        shouldFail ? { status: 500, body: { code: 'internal', message: 'error' } } : { body: [CUSTOMER] },
    });
    const searchBox = await screen.findByLabelText(/^Tìm khách đã có tài khoản/);
    await user.type(searchBox, 'an');
    expect(await screen.findByRole('button', { name: /An Nguyễn/ })).toBeInTheDocument();

    shouldFail = true;
    await user.clear(searchBox);
    await user.type(searchBox, 'zz');
    expect(await screen.findByText(/Chưa thực hiện được/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /An Nguyễn/ })).not.toBeInTheDocument();

    await user.clear(searchBox);
    expect(screen.queryByText(/Chưa thực hiện được/)).not.toBeInTheDocument();
  });

  it('offers no goods of a partner, and none that are not there', async () => {
    const { user } = openSale({ [QUOTE]: quoteOf(500_000, 1) });
    await pick(user, /HG Aerial/);
    await user.type(screen.getByLabelText('Thêm mô hình'), 'sazabi');
    expect(await screen.findByRole('button', { name: /MG Sazabi.*Hàng của đối tác/ })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Thêm HG Aerial' }));
    expect(await screen.findByText('Chỉ còn 1 chiếc.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: HAND_OVER })).toBeDisabled();
  });

  it('asks again who counted the money when the price changed, and keeps the key of the sale', async () => {
    let priceVnd = 500_000;
    const { sales, user, address } = openSale({
      [QUOTE]: (body) => quoteOf(priceVnd, 8)(body),
      [SELL]: () => {
        if (priceVnd === 600_000) return { status: 201, body: { orderId: 21 } };
        priceVnd = 600_000;
        return refusal(409, 'PRICE_CHANGED');
      },
    });
    await pick(user, /HG Aerial/);
    await totalReads(/500\.000/);
    await pay(user);
    await user.click(screen.getByRole('button', { name: HAND_OVER }));

    expect(await screen.findByText(/^Giá vừa thay đổi nên chưa tạo đơn/)).toBeInTheDocument();
    const check = await screen.findByLabelText(/thực nhận đủ 600\.000/);
    expect(check).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: HAND_OVER }));
    expect(sales()).toHaveLength(1);

    await user.click(check);
    await user.click(screen.getByRole('button', { name: HAND_OVER }));
    await waitFor(() => {
      expect(address()).toBe('/orders/21');
    });
    expect(sales().map(({ expectedTotalVnd }) => expectedTotalVnd)).toEqual([500_000, 600_000]);
    expect(new Set(sales().map(({ requestKey }) => requestKey)).size).toBe(1);
  });

  it('never makes a second order when the answer to the first got lost', async () => {
    let isLost = true;
    const { sales, user } = openSale({
      [SELL]: () => {
        if (!isLost) return refusal(409, 'REQUEST_KEY_REUSED');
        isLost = false;
        throw new TypeError('fetch failed');
      },
    });
    await pick(user, /HG Aerial/);
    await totalReads(/500\.000/);
    await pay(user);
    await user.click(screen.getByRole('button', { name: HAND_OVER }));
    expect(await screen.findByText(/^Không kết nối được với máy chủ/)).toBeInTheDocument();

    await user.type(screen.getByLabelText('Ghi chú đơn hàng'), 'Gói quà');
    await user.click(screen.getByRole('button', { name: HAND_OVER }));
    const alert = await screen.findByText(/^Lần gửi trước đã tạo một đơn/);
    expect(alert).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Đây là một đơn khác' }));
    await user.click(screen.getByRole('button', { name: HAND_OVER }));
    await waitFor(() => {
      expect(sales()).toHaveLength(3);
    });
    const [first, second, third] = sales().map(({ requestKey }) => requestKey);
    expect(second).toBe(first);
    expect(third).not.toBe(first);
  });
});

describe('a sale on the phone', () => {
  it('needs where the goods go, and may be paid on delivery', async () => {
    const { sales, user, address } = openSale();
    await pick(user, /HG Aerial/);
    await choose(user, 'Nguồn đơn', 'Chat / điện thoại');
    await choose(user, 'Giao nhận', 'Giao hàng');
    await choose(user, 'Tiền thực nhận', 'Chưa thu, thu khi giao');
    await totalReads(/500\.000/);
    await user.click(screen.getByRole('button', { name: 'Tạo đơn giao hàng' }));
    expect(await screen.findByText('Nhập địa chỉ giao hàng.')).toBeInTheDocument();
    expect(sales()).toHaveLength(0);

    await user.type(screen.getByLabelText(/^Tên người nhận/), 'Hoa Trần');
    await user.type(screen.getByLabelText(/^Số điện thoại/), '0900 000 003');
    await user.type(screen.getByLabelText(/^Địa chỉ giao hàng/), '5 Đường Thử');
    await user.type(screen.getByLabelText(/^Tỉnh/), 'Đà Nẵng');
    await user.click(screen.getByRole('button', { name: 'Tạo đơn giao hàng' }));
    await waitFor(() => {
      expect(address()).toBe('/orders/21');
    });
    expect(sales()[0]).toMatchObject({
      ...{ channel: 'ASSISTED', fulfillment: 'DELIVERY', customerUserId: null, payment: null },
      recipient: { recipientName: 'Hoa Trần', phone: '0900 000 003', address: '5 Đường Thử', city: 'Đà Nẵng' },
    });
  });

  it('takes the money first again when the goods are handed over after all', async () => {
    const { user } = openSale();
    await pick(user, /HG Aerial/);
    await choose(user, 'Giao nhận', 'Giao hàng');
    await choose(user, 'Tiền thực nhận', 'Chưa thu, thu khi giao');
    expect(screen.queryByLabelText(/^Mã phiếu thu/)).not.toBeInTheDocument();
    await choose(user, 'Giao nhận', 'Bàn giao ngay tại cửa hàng');
    expect(within(screen.getByRole('combobox', { name: 'Tiền thực nhận' })).getByText('Tiền mặt')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Mã phiếu thu/)).toBeInTheDocument();
  });
});
