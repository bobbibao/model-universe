import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { isWrite, refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';
import { bookedOrder, costType, expenseOf } from './report-fixtures';

const PERIOD = 'from=2026-12-01&to=2026-12-24';
const pageOf = (items: readonly unknown[]) => ({ body: { items, total: items.length, page: 1, perPage: 20 } });
const books = {
  'GET me': () => ({ body: signedIn('ADMIN') }),
  'GET finance/cost-types': () => ({
    body: [
      costType(),
      costType({ id: 2, name: 'Phí giao', basis: 'PARCEL', unit: 'kiện', category: 'SHIPPING' }),
      costType({ id: 3, name: 'Đóng gói đơn', basis: 'ORDER', unit: 'đơn' }),
      costType({ id: 4, name: 'Loại cũ', isActive: false }),
    ],
  }),
  'GET finance/expenses': () => pageOf([expenseOf()]),
  'GET finance/orders': () => pageOf([bookedOrder()]),
};

const choose = async (field: RegExp, option: RegExp): Promise<void> => {
  await userEvent.click(screen.getByRole('combobox', { name: field }));
  await userEvent.click(await screen.findByRole('option', { name: option }));
};

describe('expenses', () => {
  const openForm = async () => {
    await userEvent.click(await screen.findByRole('button', { name: 'Ghi nhận chi phí' }));
    return screen.findByRole('dialog');
  };
  const submit = (dialog: HTMLElement) =>
    userEvent.click(within(dialog).getByRole('button', { name: 'Ghi nhận chi phí' }));

  it('records a cost with the version of its type and one key', async () => {
    const calls = stubAdminApi({
      ...books,
      'POST finance/expenses': () => ({ body: { id: 12, amountVnd: 20_000 } }),
    });
    openAdmin(`/finance?${PERIOD}`);
    const dialog = await openForm();
    await choose(/Loại chi phí/, /Thùng carton/);
    await userEvent.type(within(dialog).getByLabelText(/Mã đơn hàng/), 'MU5');
    await userEvent.clear(within(dialog).getByLabelText(/Lượng dùng/));
    await userEvent.type(within(dialog).getByLabelText(/Lượng dùng/), '2,5');
    await userEvent.type(within(dialog).getByLabelText(/Chứng từ/), 'Phiếu mua 01');
    await submit(dialog);

    expect(await screen.findByText(/Đã ghi nhận chi phí 20\.000/)).toBeInTheDocument();
    const [sent] = calls.filter(({ call }) => call === 'POST finance/expenses');
    expect(sent?.body).toMatchObject({
      ...{ costTypeId: 1, expectedTypeVersion: 3, quantity: 2.5, unitCostVnd: 8_000, orderId: 5, note: 'Phiếu mua 01' },
    });
    expect(sent?.requestKey).toMatch(/^[\da-f-]{36}$/);
  });

  it.each([
    [/Đóng gói đơn/, null, 'Loại này tính theo đơn, cần mã đơn.'],
    [/Phí giao/, '1,5', 'Nhập số lớn hơn 0, tối đa 3 số lẻ.'],
    [/Thùng carton/, '0', 'Nhập số lớn hơn 0, tối đa 3 số lẻ.'],
  ])('does not send %s with the quantity %s', async (type, quantity, said) => {
    const calls = stubAdminApi(books);
    openAdmin(`/finance?${PERIOD}`);
    const dialog = await openForm();
    await choose(/Loại chi phí/, type);
    if (quantity) {
      await userEvent.clear(within(dialog).getByLabelText(/Lượng dùng/));
      await userEvent.type(within(dialog).getByLabelText(/Lượng dùng/), quantity);
    }
    await userEvent.type(within(dialog).getByLabelText(/Chứng từ/), 'Phiếu mua 01');
    await submit(dialog);

    expect(await within(dialog).findByText(said)).toBeInTheDocument();
    expect(calls.some(({ call }) => isWrite(call))).toBe(false);
  });

  it('offers no retired type, and keeps the form when the server refuses', async () => {
    stubAdminApi({ ...books, 'POST finance/expenses': () => refusal(409, 'COST_TYPE_CHANGED') });
    openAdmin(`/finance?${PERIOD}`);
    const dialog = await openForm();
    await userEvent.click(screen.getByRole('combobox', { name: /Loại chi phí/ }));
    expect(screen.queryByRole('option', { name: /Loại cũ/ })).not.toBeInTheDocument();
    await userEvent.click(await screen.findByRole('option', { name: /Thùng carton/ }));
    await userEvent.type(within(dialog).getByLabelText(/Chứng từ/), 'Phiếu mua 01');
    await submit(dialog);

    expect(await within(dialog).findByText(/Loại chi phí vừa thay đổi/)).toBeInTheDocument();
  });

  it('narrows the book by kind, payment and person', async () => {
    const calls = stubAdminApi(books);
    const { address } = openAdmin(`/finance?${PERIOD}`);
    await screen.findByRole('button', { name: 'Ghi nhận chi phí' });
    await choose(/Nhóm chi/, /Nhập hàng/);
    await choose(/Lọc theo cách trả tiền/, /Tiền mặt/);
    await choose(/Người ghi/, /Tôi ghi/);
    await waitFor(() => {
      expect(address()).toBe(`/finance?${PERIOD}&group=PURCHASE&method=CASH&by=7`);
    });
    const { search } = calls.filter(({ call }) => call === 'GET finance/expenses').at(-1) ?? {};
    expect(search).toContain('group=PURCHASE&paymentMethod=CASH&recordedByUserId=7');
  });

  it('corrects an entry with an opposite one, once', async () => {
    const calls = stubAdminApi({
      ...books,
      'GET finance/expenses': () =>
        pageOf([
          expenseOf({ id: 13, reversesId: 12, amountVnd: -20_000 }),
          expenseOf({ id: 12, isReversed: true }),
          expenseOf(),
        ]),
      'POST finance/expenses/11/reverse': () => ({ body: { id: 14 } }),
    });
    openAdmin(`/finance?${PERIOD}`);
    const buttons = await screen.findAllByRole('button', { name: /Đảo khoản/ });
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual(['Đảo khoản #11']);
    await userEvent.click(screen.getByRole('button', { name: 'Đảo khoản #11' }));
    await userEvent.type(await screen.findByLabelText(/Lý do điều chỉnh/), 'Nhập sai');
    await userEvent.click(screen.getByRole('button', { name: 'Đảo khoản này' }));

    expect(await screen.findByText('Đã đảo chi phí #11.')).toBeInTheDocument();
    const [sent] = calls.filter(({ call }) => call === 'POST finance/expenses/11/reverse');
    expect(sent).toMatchObject({ body: { note: 'Nhập sai' }, requestKey: expect.any(String) as string });
  });

  it('returns focus to the button that opened an expense or reversal dialog', async () => {
    stubAdminApi(books);
    const user = userEvent.setup();
    openAdmin(`/finance?${PERIOD}`);

    const addButton = await screen.findByRole('button', { name: 'Ghi nhận chi phí' });
    await user.click(addButton);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(addButton).toHaveFocus();
    });

    const reverseButton = screen.getByRole('button', { name: 'Đảo khoản #11' });
    await user.click(reverseButton);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(reverseButton).toHaveFocus();
    });
  });
});

describe('planned expenses', () => {
  const planned = {
    ...{
      id: 6,
      costTypeId: 1,
      orderId: null,
      name: 'Thùng carton',
      category: 'PACKAGING',
      unit: 'thùng',
      quantity: 10,
    },
    ...{ unitCostVnd: 8_000, amountVnd: 80_000, plannedOn: '2026-12-28', documentCode: 'HD-9', note: 'Đợt cuối năm' },
    ...{ recordedByUserId: 7, version: 1 },
  };
  const waiting = { ...books, 'GET finance/expense-drafts': () => ({ body: [planned] }) };

  it('enters the books on the day it is paid', async () => {
    const calls = stubAdminApi({
      ...waiting,
      'POST finance/expense-drafts/6/pay': () => ({ body: expenseOf() }),
    });
    openAdmin('/finance?tab=planned');
    await userEvent.click(await screen.findByRole('button', { name: 'Đã trả Thùng carton' }));
    await choose(/Cách trả tiền/, /Tiền mặt/);
    await userEvent.click(screen.getByRole('button', { name: 'Đã trả khoản này' }));
    expect(await screen.findByText('Đã đưa Thùng carton vào sổ chi phí.')).toBeInTheDocument();
    expect(calls.find(({ call }) => isWrite(call))?.body).toMatchObject({
      ...{ expectedVersion: 1, paymentMethod: 'CASH', bankReference: null },
    });
  });

  it('is written down without a payment', async () => {
    const calls = stubAdminApi({ ...waiting, 'POST finance/expense-drafts': () => ({ body: planned }) });
    openAdmin('/finance?tab=planned');
    await userEvent.click(await screen.findByRole('button', { name: 'Ghi khoản chờ thanh toán' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByLabelText(/Cách trả tiền/)).not.toBeInTheDocument();
    await choose(/Loại chi phí/, /Thùng carton/);
    await userEvent.type(within(dialog).getByLabelText(/Chứng từ hoặc nội dung/), 'Đợt cuối năm');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Ghi khoản chờ thanh toán' }));
    expect(await screen.findByText(/Đã ghi khoản chờ thanh toán 80\.000/)).toBeInTheDocument();
    const sent = calls.find(({ call }) => isWrite(call));
    expect(sent?.body).toMatchObject({ costTypeId: 1, note: 'Đợt cuối năm' });
    expect(sent?.body).not.toHaveProperty('paymentMethod');
  });

  it('is dropped after a question', async () => {
    const calls = stubAdminApi({
      ...waiting,
      'POST finance/expense-drafts/6/remove': () => ({ body: { removed: true } }),
    });
    openAdmin('/finance?tab=planned');
    await userEvent.click(await screen.findByRole('button', { name: 'Bỏ Thùng carton' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Bỏ khoản này' }));
    expect(await screen.findByText('Đã bỏ Thùng carton.')).toBeInTheDocument();
    expect(calls.find(({ call }) => isWrite(call))?.body).toEqual({ expectedVersion: 1 });
  });
});

describe('cost types', () => {
  it('saves a change against the version on the screen', async () => {
    const calls = stubAdminApi({ ...books, 'PUT finance/cost-types/1': () => refusal(409, 'COST_TYPE_CHANGED') });
    openAdmin('/finance?tab=types');
    await userEvent.click(await screen.findByRole('button', { name: 'Sửa Thùng carton' }));
    const price = await screen.findByLabelText(/Đơn giá thường dùng/);
    await userEvent.clear(price);
    await userEvent.type(price, '9000');
    await userEvent.click(screen.getByRole('button', { name: 'Lưu loại chi phí' }));

    expect(await screen.findByText(/Loại chi phí vừa thay đổi/)).toBeInTheDocument();
    const [sent] = calls.filter(({ call }) => call.startsWith('PUT'));
    expect(sent?.body).toMatchObject({ name: 'Thùng carton', unitCostVnd: 9_000, expectedVersion: 3 });
  });

  it('asks before it removes one', async () => {
    const calls = stubAdminApi({ ...books, 'POST finance/cost-types/1/remove': () => ({ body: costType() }) });
    openAdmin('/finance?tab=types');
    await userEvent.click(await screen.findByRole('button', { name: 'Xóa Thùng carton' }));
    expect(calls.some(({ call }) => isWrite(call))).toBe(false);
    await userEvent.click(await screen.findByRole('button', { name: 'Xóa' }));

    expect(await screen.findByText('Đã xóa Thùng carton khỏi danh mục.')).toBeInTheDocument();
    expect(calls.find(({ call }) => isWrite(call))?.body).toEqual({ expectedVersion: 3 });
  });

  it('returns focus to the button that opened a cost type modal or removal dialog', async () => {
    stubAdminApi(books);
    const user = userEvent.setup();
    openAdmin('/finance?tab=types');

    const editButton = await screen.findByRole('button', { name: 'Sửa Thùng carton' });
    await user.click(editButton);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(editButton).toHaveFocus();
    });

    const removeButton = screen.getByRole('button', { name: 'Xóa Thùng carton' });
    await user.click(removeButton);
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Giữ lại' }));
    await waitFor(() => {
      expect(removeButton).toHaveFocus();
    });
  });
});

describe('order costs', () => {
  const detail = { ...bookedOrder(), expenses: [], shipments: [], reviews: [] };

  it('does not confirm costs with a line left empty, and saves an unknown cost as unknown', async () => {
    const calls = stubAdminApi({
      ...books,
      'GET finance/orders/5': () => ({ body: detail }),
      'POST finance/orders/5/reviews': () => ({ body: {} }),
    });
    openAdmin(`/finance?tab=orders&${PERIOD}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Đối soát MU5' }));
    await userEvent.type(await screen.findByLabelText(/Căn cứ đối soát/), 'Phiếu nhập 7');
    const reviewed = screen.getByRole('checkbox', { name: /Tôi đã kiểm tra giá vốn/ });
    const save = screen.getByRole('button', { name: 'Lưu đối soát' });
    await userEvent.click(reviewed);
    await userEvent.click(save);
    expect(screen.getByText('Trước hết hãy nhập giá vốn cho những dòng chưa có.')).toBeInTheDocument();
    expect(screen.queryByText('Hãy đánh dấu xác nhận.')).not.toBeInTheDocument();
    expect(calls.some(({ call }) => isWrite(call))).toBe(false);

    await userEvent.click(reviewed);
    await userEvent.click(save);
    expect(await screen.findByText('Đã lưu đối soát đơn MU5.')).toBeInTheDocument();
    expect(calls.find(({ call }) => isWrite(call))?.body).toEqual({
      ...{ expectedVersion: 0, costsReviewed: false, note: 'Phiếu nhập 7' },
      items: [{ orderItemId: 51, unitCostVnd: null }],
    });
  });

  it('leaves the cost to the stock, which knows what the units were bought for', async () => {
    const items = detail.items.map((line) => ({ ...line, stockCostVnd: 1_700_000 }));
    const calls = stubAdminApi({
      ...books,
      'GET finance/orders/5': () => ({ body: { ...detail, items } }),
      'POST finance/orders/5/reviews': () => ({ body: {} }),
    });
    openAdmin(`/finance?tab=orders&${PERIOD}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Đối soát MU5' }));
    expect(await screen.findByText(/Giá vốn theo lô nhập kho/)).toHaveTextContent(/1\.700\.000.*cho 2 chiếc/);
    await userEvent.type(screen.getByLabelText(/Căn cứ đối soát/), 'Đã ghi phí giao');
    await userEvent.click(screen.getByRole('checkbox', { name: /Tôi đã kiểm tra giá vốn/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Lưu đối soát' }));
    expect(await screen.findByText('Đã lưu đối soát đơn MU5.')).toBeInTheDocument();
    expect(calls.find(({ call }) => isWrite(call))?.body).toMatchObject({
      costsReviewed: true,
      items: [{ orderItemId: 51, unitCostVnd: null }],
    });
  });

  it('asks for a new confirmation after a cost changed', async () => {
    const review = {
      ...{ version: 2, costsReviewed: true, note: 'Lần 2', reviewedByUserId: 7 },
      ...{ createdAt: '2026-12-11T03:00:00.000Z', items: [{ orderItemId: 51, unitCostVnd: 400_000 }] },
    };
    stubAdminApi({ ...books, 'GET finance/orders/5': () => ({ body: { ...detail, review, reviews: [review] } }) });
    openAdmin(`/finance?tab=orders&${PERIOD}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Đối soát MU5' }));
    const reviewed = await screen.findByRole('checkbox', { name: /Tôi đã kiểm tra giá vốn/ });
    expect(reviewed).toBeChecked();
    await userEvent.type(screen.getByLabelText(/Giá vốn một chiếc/), '1');
    expect(reviewed).not.toBeChecked();
  });

  it('lets staff retry when loading an order review fails', async () => {
    let tries = 0;
    stubAdminApi({
      ...books,
      'GET finance/orders/5': () => {
        tries += 1;
        return tries === 1 ? refusal(500, 'INTERNAL') : { body: detail };
      },
    });
    openAdmin(`/finance?tab=orders&${PERIOD}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Đối soát MU5' }));
    const dialog = await screen.findByRole('dialog');
    const retry = await within(dialog).findByRole('button', { name: 'Thử lại' });
    await userEvent.click(retry);
    expect(await within(dialog).findByLabelText(/Căn cứ đối soát/)).toBeInTheDocument();
  });

  it('goes back to the tab before', async () => {
    stubAdminApi(books);
    const { address, goBack } = openAdmin(`/finance?tab=expenses&${PERIOD}`);
    await userEvent.click(await screen.findByRole('tab', { name: 'Đối soát đơn hàng' }));
    await screen.findByRole('searchbox', { name: 'Tìm đơn để đối soát' });
    await act(goBack);
    expect(address()).toBe(`/finance?tab=expenses&${PERIOD}`);
  });

  it('searches within the period', async () => {
    const calls = stubAdminApi(books);
    const { address } = openAdmin(`/finance?tab=orders&${PERIOD}`);
    const search = await screen.findByRole('searchbox', { name: 'Tìm đơn để đối soát' });
    const orderLink = screen.getByRole('link', { name: 'MU5' });
    expect(orderLink.parentElement).toHaveClass('relative', 'max-sm:min-h-11');
    expect(orderLink).toHaveClass('after:absolute', 'after:inset-0');
    expect(orderLink.parentElement).not.toHaveClass('min-h-11');
    await userEvent.type(search, 'MU5{Enter}');
    await waitFor(() => {
      expect(address()).toBe(`/finance?tab=orders&${PERIOD}&q=MU5`);
    });
    expect(calls.findLast(({ call }) => call === 'GET finance/orders')?.search).toContain('q=MU5');
  });

  it('returns focus to the review button after closing the order review dialog', async () => {
    stubAdminApi({ ...books, 'GET finance/orders/5': () => ({ body: detail }) });
    const user = userEvent.setup();
    openAdmin(`/finance?tab=orders&${PERIOD}`);

    const reviewButton = await screen.findByRole('button', { name: 'Đối soát MU5' });
    await user.click(reviewButton);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(reviewButton).toHaveFocus();
    });
  });
});

describe('differences', () => {
  it('says what each side holds, and leads to the record', async () => {
    stubAdminApi({
      ...books,
      'GET finance/differences': () => ({
        body: [
          { kind: 'order_deposit', recordId: 5, productId: null, expected: 90_000, actual: 0 },
          { kind: 'hold_deposit', recordId: 14, productId: null, expected: 200_000, actual: 100_000 },
          { kind: 'product_stock', recordId: 3, productId: 3, expected: 4, actual: 5 },
        ],
      }),
    });
    openAdmin('/finance?tab=differences');

    const money = await screen.findByRole('region', { name: 'Tiền trả trước của đơn' });
    expect(money).toHaveTextContent(/Đơn ghi 90\.000\s₫ · Sổ thanh toán 0\s₫/);
    expect(within(money).getByRole('link', { name: 'MU5' })).toHaveAttribute('href', '/orders/5');
    const hold = screen.getByRole('region', { name: 'Tiền cọc giữ hàng' });
    expect(within(hold).getByRole('link', { name: 'Phiếu giữ #14' })).toHaveAttribute('href', '/reservations/14');
    const stock = screen.getByRole('region', { name: 'Tồn kho của sản phẩm' });
    expect(stock).toHaveTextContent('Theo sổ kho 4 chiếc · Đang ghi 5 chiếc');
  });

  it('says so when everything agrees', async () => {
    stubAdminApi({ ...books, 'GET finance/differences': () => ({ body: [] }) });
    openAdmin('/finance?tab=differences');
    expect(await screen.findByText(/đang khớp nhau/)).toBeInTheDocument();
  });
});
