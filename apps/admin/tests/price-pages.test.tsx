import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { isWrite, refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { costRecord, pricePage, productPrices } from './price-fixtures';
import { openAdmin } from './render-admin';

const me = { 'GET me': () => ({ body: signedIn('ADMIN') }) };

describe('price tools', () => {
  const LIMITS = {
    ...{
      ruleVersion: 'v6.2',
      listPriceVnd: 1_111_111,
      memberPriceVnd: 1_000_000,
      voucherBuybackVnd: 800_000,
      standardProfitVnd: 172_000,
    },
    ...{ minimumProfitVnd: 137_600, minimumPaymentVnd: 964_480, maximumDiscountVnd: 146_631, maximumDiscountBps: 1319 },
    percents: [
      { percent: 8, discountVnd: 88_889, profitVnd: 194_222, isAllowed: true, stacksWith: ['BRONZE', 'SILVER'] },
      { percent: 25, discountVnd: 277_778, profitVnd: 10_933, isAllowed: false, stacksWith: [] },
    ],
  };

  it('asks for the limits and shows what the server answers', async () => {
    const calls = stubAdminApi({
      ...me,
      'GET coupons/calculator': () => ({
        body: {
          resaleCandidates: [],
          memberPrice: { listPriceVnd: 1_111_111, memberPriceVnd: 1_000_000 },
          limits: LIMITS,
        },
      }),
    });
    openAdmin('/pricing');
    await userEvent.click(await screen.findByRole('button', { name: 'Tính giá' }));
    expect(screen.getByText('Nhập giá thu hoặc giá bán thực.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/Giá bán thực S/), '1000000');
    expect(screen.queryByLabelText(/Giá vốn/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Tính giá' }));

    expect(await screen.findByText(/Giảm tối đa an toàn \(13,19%\)/)).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /^8%.*Đạt Đồng, Bạc$/ })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /^25%.*Không đạt/ })).toBeInTheDocument();
    expect(calls.find(({ call }) => call === 'GET coupons/calculator')?.search).toBe('?targetMemberVnd=1000000');
    await userEvent.type(screen.getByLabelText(/Giá bán thực S/), '0');
    expect(screen.queryByText(/Giảm tối đa an toàn/)).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/SKU sản phẩm/), 'PG-01');
    await userEvent.click(screen.getByRole('button', { name: 'Tính giá' }));
    expect(calls.at(-1)?.search).toBe('?targetMemberVnd=10000000&sku=PG-01');
    await userEvent.clear(screen.getByLabelText(/SKU sản phẩm/));
    expect(screen.queryByText(/Giảm tối đa an toàn/)).not.toBeInTheDocument();
  });

  it('tries a code on the goods in stock and says why some refuse it', async () => {
    stubAdminApi({
      ...me,
      'GET coupons/SALE10/simulation': () => ({
        body: {
          coupon: { id: 1, code: 'SALE10', discountPercent: 10, maxDiscountVnd: 50_000, budgetVnd: null },
          ...{ ruleVersion: 'v6.2', evaluated: 9, eligible: 3, stacking: 1, refusals: { MISSING_DATA: 6 } },
          ...{ averageDiscountVnd: 40_000, discountVnd: 120_000, profitVnd: 900_000, profitLossBps: 250 },
          ...{ betterThanStandard: 0, isFitForCatalogue: false, samples: [] },
        },
      }),
    });
    openAdmin('/pricing');
    await userEvent.type(await screen.findByLabelText(/Mã ưu đãi/), 'SALE10');
    await userEvent.click(screen.getByRole('button', { name: 'Tính thử' }));

    expect(await screen.findByText(/3\/9 sản phẩm còn hàng dùng được mã/)).toBeInTheDocument();
    expect(screen.getByText('Thiếu giá bán hoặc giá thu quy chuẩn: 6 sản phẩm')).toBeInTheDocument();
    expect(screen.getByText(/Không nên áp dụng cho toàn danh mục/)).toBeInTheDocument();
  });

  it('does not show an empty buyback note while typing and clears stale results on error', async () => {
    let calls = 0;
    stubAdminApi({
      ...me,
      'GET coupons/calculator': () => {
        calls += 1;
        if (calls === 1) {
          return {
            body: {
              resaleCandidates: [],
              memberPrice: { listPriceVnd: 1_111_111, memberPriceVnd: 1_000_000 },
              limits: null,
            },
          };
        }
        return { status: 500, body: { code: 'internal', message: '-' } };
      },
    });
    const user = userEvent.setup();
    openAdmin('/pricing');
    await user.type(await screen.findByLabelText(/Giá bán thực S/), '1000000');
    await user.click(screen.getByRole('button', { name: 'Tính giá' }));
    expect(await screen.findByText(/Giá web R là/)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Giá thu B/), '500000');
    expect(screen.queryByText('Không có S nào ứng với đúng giá thu này.')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tính giá' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Chưa thực hiện được/);
    expect(screen.queryByText(/Giá web R là/)).not.toBeInTheDocument();
  });
});

describe('price approvals', () => {
  const openRecords = async (name = 'HG Aerial') => {
    await userEvent.click(await screen.findByRole('button', { name: `Xem và duyệt ${name}` }));
    return screen.findByRole('dialog');
  };

  it('lets nobody approve what they proposed themselves', async () => {
    const costs = [costRecord({ id: 32, version: 2, proposedByUserId: 7 }), costRecord()];
    const calls = stubAdminApi({
      ...me,
      'GET pricing/products': () => ({ body: pricePage(productPrices({ costs })) }),
      'POST pricing/costs/31/approval': () => ({ body: costRecord({ status: 'APPROVED' }) }),
    });
    openAdmin('/pricing/approvals');
    const dialog = await openRecords();

    expect(within(dialog).queryByRole('button', { name: 'Duyệt giá vốn bản 2' })).not.toBeInTheDocument();
    expect(within(dialog).getByText(/Đề xuất của bạn/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Duyệt giá vốn bản 1' }));
    expect(await screen.findByText('Đã duyệt giá vốn bản 1.')).toBeInTheDocument();
    expect(calls.filter(({ call }) => isWrite(call))).toHaveLength(1);
  });

  it('proposes costs with a reason and one key', async () => {
    const calls = stubAdminApi({
      ...me,
      'GET pricing/products': () => ({ body: pricePage(productPrices()) }),
      'POST pricing/products/3/costs': () => ({ status: 201, body: costRecord() }),
    });
    openAdmin('/pricing/approvals');
    const dialog = await openRecords();
    const send = within(dialog).getByRole('button', { name: 'Gửi đề xuất' });
    await userEvent.click(send);
    expect(within(dialog).getByText('Hãy ghi lý do.')).toBeInTheDocument();
    // It gets the focus a frame later; whoever types elsewhere before that would write into it.
    await waitFor(() => {
      expect(within(dialog).getByLabelText(/Lý do/)).toHaveFocus();
    });
    await userEvent.clear(within(dialog).getByLabelText(/Đóng gói/));
    await userEvent.type(within(dialog).getByLabelText(/Đóng gói/), '12000');
    await userEvent.type(within(dialog).getByLabelText(/Lý do/), 'Phiếu nhập 7');
    await userEvent.click(send);

    expect(await screen.findByText(/Đã gửi đề xuất/)).toBeInTheDocument();
    const [sent] = calls.filter(({ call }) => isWrite(call));
    expect(sent?.body).toEqual({
      ...{ buyInVnd: 280_000, repairVnd: 0, packagingVnd: 12_000, handlingVnd: 0, shippingSubsidyVnd: 0 },
      ...{ fixedFeeVnd: 0, expectedReturnVnd: 0, reason: 'Phiếu nhập 7' },
    });
    expect(sent?.requestKey).toMatch(/^[\da-f-]{36}$/);
  });

  it('approves the selling price, and tells when the server refuses', async () => {
    const product = productPrices({ sellingPriceApprovedAt: null, isMismatched: true });
    stubAdminApi({
      ...me,
      'GET pricing/products': () => ({ body: pricePage(product) }),
      'POST pricing/products/3/selling-price/approval': () => refusal(409, 'NO_TARGET_PRICE'),
    });
    openAdmin('/pricing/approvals');
    const dialog = await openRecords();
    expect(within(dialog).getByRole('link', { name: 'mở sản phẩm' })).toHaveAttribute('href', '/products/3');
    await userEvent.click(within(dialog).getByRole('button', { name: /Duyệt S 420\.000/ }));
    expect(await within(dialog).findByText('Sản phẩm chưa có giá bán thực S.')).toBeInTheDocument();
  });

  it('keeps the filter and the search in the address', async () => {
    const calls = stubAdminApi({ ...me, 'GET pricing/products': () => ({ body: pricePage(productPrices()) }) });
    const { address } = openAdmin('/pricing/approvals');
    await userEvent.click(await screen.findByRole('link', { name: /Giá vốn chờ duyệt\s*2/ }));
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /Giá vốn chờ duyệt/ })).toHaveAttribute('aria-current', 'true');
    });
    expect(address()).toBe('/pricing/approvals?filter=pending');
    await userEvent.type(screen.getByPlaceholderText('Tên hoặc SKU'), 'aerial');
    await waitFor(() => {
      expect(address()).toBe('/pricing/approvals?q=aerial&filter=pending');
      expect(calls.findLast(({ call }) => call === 'GET pricing/products')?.search).toBe(
        '?page=1&perPage=10&q=aerial&filter=pending',
      );
    });
  });

  it('does not reopen the price modal after an approved item leaves a filtered list and reappears under all items', async () => {
    let listCalls = 0;
    const unapproved = productPrices({ sellingPriceApprovedAt: null });
    const approved = productPrices();
    stubAdminApi({
      ...me,
      'GET pricing/products': () => {
        listCalls += 1;
        if (listCalls === 1) return { body: pricePage(unapproved) };
        if (listCalls === 2) return { body: pricePage() };
        return { body: pricePage(approved) };
      },
      'POST pricing/products/3/selling-price/approval': () => ({ status: 204 }),
    });
    const user = userEvent.setup();
    openAdmin('/pricing/approvals?filter=sellingPriceUnapproved');

    const dialog = await openRecords();
    await user.click(within(dialog).getByRole('button', { name: /Duyệt S 420\.000/ }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('link', { name: /Tất cả sản phẩm/ }));
    expect(await screen.findByRole('button', { name: 'Xem và duyệt HG Aerial' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('promotion reconciliation', () => {
  it('leads to the orders and prices that do not add up', async () => {
    const orders = {
      ...{ orders: 9, withBenefits: 3, stackValid: 1, voucherOnly: 2, cancelled: 1 },
      ...{ voucherDiscountVnd: 100_000, rankDiscountVnd: 20_000, shippingDiscountVnd: 30_000 },
    };
    const points = {
      earned: 40,
      reversed: -4,
      redeemed: 10,
      availablePoints: 1200,
      membersInDebt: 1,
      reserveVnd: 9000,
    };
    const problems = { negativeProfitOrderIds: [5], doubleEarnedOrderIds: [6, 7], changedPriceProductIds: [3] };
    const report = { from: '', to: '', policyVersion: null, orders, points, problems };
    stubAdminApi({
      ...me,
      'GET loyalty/reconciliations': () => ({
        body: [{ id: 1, day: '2026-12-23', problemCount: 4, createdAt: '2026-12-23T18:00:00.000Z', report }],
      }),
    });
    openAdmin('/pricing/reconciliation');

    expect(await screen.findByText('4 vấn đề')).toBeInTheDocument();
    expect(screen.getAllByText(/150\.000/)).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'MU5' })).toHaveAttribute('href', '/orders/5');
    expect(screen.getByRole('link', { name: '1 sản phẩm đổi giá sau khi duyệt' })).toHaveAttribute(
      'href',
      '/pricing/approvals?filter=mismatched',
    );
  });

  it('keeps the page number in the address and returns to it on back navigation', async () => {
    const orders = {
      ...{ orders: 2, withBenefits: 1, stackValid: 0, voucherOnly: 1, cancelled: 0 },
      ...{ voucherDiscountVnd: 10_000, rankDiscountVnd: 0, shippingDiscountVnd: 0 },
    };
    const points = {
      earned: 10,
      reversed: 0,
      redeemed: 0,
      availablePoints: 100,
      membersInDebt: 0,
      reserveVnd: 1_000,
    };
    const rows = Array.from({ length: 12 }, (_, index) => {
      const dayNum = String(24 - index).padStart(2, '0');
      const day = `2026-12-${dayNum}`;
      return {
        id: index + 1,
        day,
        problemCount: index === 10 ? 1 : 0,
        createdAt: `${day}T18:00:00.000Z`,
        report: {
          from: '',
          to: '',
          policyVersion: null,
          orders,
          points,
          problems: {
            negativeProfitOrderIds: index === 10 ? [55] : [],
            doubleEarnedOrderIds: [],
            changedPriceProductIds: [],
          },
        },
      };
    });
    const calls = stubAdminApi({
      ...me,
      'GET loyalty/reconciliations': () => ({ body: rows }),
      'GET pricing/products': () => ({ body: pricePage() }),
    });
    const user = userEvent.setup();
    const { address, goBack } = openAdmin('/pricing/reconciliation');

    expect(await screen.findByText('15/12/2026')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'MU55' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Trang 2' }));
    expect(await screen.findByRole('link', { name: 'MU55' })).toBeInTheDocument();
    expect(address()).toBe('/pricing/reconciliation?page=2');
    expect(calls.filter(({ call }) => call === 'GET loyalty/reconciliations')).toHaveLength(1);

    await act(goBack);
    expect(address()).toBe('/pricing/reconciliation');
    expect(await screen.findByText('15/12/2026')).toBeInTheDocument();
  });
});
