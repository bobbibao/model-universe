import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { isWrite, refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { costRecord, pricePage, productPrices } from './price-fixtures';
import { openAdmin } from './render-admin';

const me = { 'GET me': () => ({ body: signedIn('ADMIN') }) };

describe('price tools', () => {
  const LIMITS = {
    ...{ ruleVersion: 'v6.2', listPriceVnd: 1_111_111, memberPriceVnd: 1_000_000, standardProfitVnd: 272_000 },
    ...{ minimumProfitVnd: 217_600, minimumPaymentVnd: 943_360, maximumDiscountVnd: 167_751, maximumDiscountBps: 1509 },
    percents: [
      { percent: 8, discountVnd: 88_889, profitVnd: 294_222, isAllowed: true, stacksWith: ['BRONZE', 'SILVER'] },
      { percent: 25, discountVnd: 277_778, profitVnd: 110_933, isAllowed: false, stacksWith: [] },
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
    await userEvent.click(await screen.findByRole('button', { name: 'Tính' }));
    expect(screen.getByText('Nhập giá thu hoặc giá bán thực.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/Giá bán thực S/), '1000000');
    await userEvent.type(screen.getByLabelText(/Giá vốn C/), '700000');
    await userEvent.click(screen.getByRole('button', { name: 'Tính' }));

    expect(await screen.findByText(/Giảm tối đa an toàn \(15,09%\)/)).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /^8%.*Đạt Đồng, Bạc$/ })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /^25%.*Không đạt/ })).toBeInTheDocument();
    expect(calls.find(({ call }) => call === 'GET coupons/calculator')?.search).toBe(
      '?targetMemberVnd=1000000&unitCostVnd=700000',
    );
  });

  it('sends isBasket=true when the basket checkbox is ticked and shows resale candidates', async () => {
    const calls = stubAdminApi({
      ...me,
      'GET coupons/calculator': () => ({
        body: {
          resaleCandidates: [{ sellingPriceVnd: 1_200_000, marginVnd: 400_000 }],
          memberPrice: { listPriceVnd: 1_111_111, memberPriceVnd: 1_000_000 },
          limits: LIMITS,
        },
      }),
    });
    openAdmin('/pricing');
    await userEvent.type(await screen.findByLabelText(/Giá thu B/), '800000');
    await userEvent.type(screen.getByLabelText(/Giá bán thực S/), '1000000');
    await userEvent.type(screen.getByLabelText(/Giá vốn C/), '700000');
    await userEvent.click(screen.getByRole('checkbox', { name: /Giỏ từ hai sản phẩm/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Tính' }));

    expect(await screen.findByText('Giá bán thực S cho giá thu này')).toBeInTheDocument();
    expect(calls.find(({ call }) => call === 'GET coupons/calculator')?.search).toBe(
      '?buybackVnd=800000&targetMemberVnd=1000000&unitCostVnd=700000&isBasket=true',
    );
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
    await userEvent.type(await screen.findByLabelText(/Mã giảm giá/), 'SALE10');
    await userEvent.click(screen.getByRole('button', { name: 'Tính thử' }));

    expect(await screen.findByText(/3\/9 sản phẩm còn hàng dùng được mã/)).toBeInTheDocument();
    expect(screen.getByText('Thiếu giá hoặc giá vốn: 6 sản phẩm')).toBeInTheDocument();
    expect(screen.getByText(/Không nên áp dụng cho toàn danh mục/)).toBeInTheDocument();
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
    await userEvent.click(await screen.findByRole('combobox', { name: 'Cần xem' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Giá vốn chờ duyệt (2)' }));
    await waitFor(() => {
      expect(address()).toBe('/pricing/approvals?filter=pending');
    });
    await userEvent.type(screen.getByPlaceholderText('Tên hoặc SKU'), 'aerial');
    await waitFor(() => {
      expect(address()).toBe('/pricing/approvals?q=aerial&filter=pending');
    });
    expect(calls.findLast(({ call }) => call === 'GET pricing/products')?.search).toBe(
      '?page=1&perPage=30&q=aerial&filter=pending',
    );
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
});
