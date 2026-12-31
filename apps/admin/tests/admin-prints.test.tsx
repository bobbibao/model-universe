import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { reportRows } from '../src/features/reports/utils/report-file';
import { customerRows, placedOrderRows } from '../src/features/reports/utils/statistics-file';
import { toCsv } from '../src/lib/utils/csv';
import { signedIn, stubAdminApi } from './fake-admin-api';
import { orderOf } from './order-fixtures';
import { openAdmin } from './render-admin';
import { customerStatistics, placedOrders, reportOf, summaryOf } from './report-fixtures';
import { deliveryOf, waybillOf } from './shipping-fixtures';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('admin prints and exports parity', () => {
  it('shows all 5 batch actions and current batch panel after creating a print batch', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'open',
      vi.fn(() => ({ location: { replace: vi.fn() }, close: vi.fn() })),
    );
    stubAdminApi({
      'GET me': () => ({ body: signedIn('STAFF') }),
      'GET shipping/print-queue': () => ({
        body: {
          labels: [
            {
              shipmentId: 11,
              orderId: 21,
              orderCode: 'MU21',
              mode: 'simulate',
              carrierName: 'GHN',
              carrierCode: '',
              trackingNumber: 'SIM11',
              parcelIndex: 1,
              parcelCount: 1,
              cartonCode: 'VUA',
              weightGram: 1500,
              recipientName: 'An Nguyễn',
              phone: '0900000001',
              address: '1 Đường Thử',
              codAmountVnd: 0,
              note: null,
              items: [{ name: 'HG Aerial', quantity: 1 }],
              printedAt: null,
              printCount: 0,
              createdAt: '2026-12-24T03:00:00.000Z',
            },
          ],
          ordersWithoutWaybill: [],
          counts: { unprinted: 1, printed: 0 },
        },
      }),
      'GET shipping/print-batches': () => ({ body: [] }),
      'POST shipping/print-batches': () => ({
        body: { id: 99, size: 'A6', labelCount: 1, reprintCount: 0 },
      }),
    });

    openAdmin('/shipping/print');
    const headers = (await screen.findAllByRole('columnheader')).map((cell) => cell.textContent.trim());
    expect(headers.slice(1, 4)).toEqual(['Đơn', 'Vận chuyển', 'Người nhận']);

    await user.click(screen.getByRole('button', { name: 'In 1 nhãn' }));
    expect(await screen.findByRole('heading', { name: 'Đợt in #99 · 1 nhãn' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'In nhãn đợt 99' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tải PDF của đợt 99' })).toHaveAttribute(
      'href',
      '/api/v1/admin/shipping/print-batches/99/labels.pdf',
    );
    expect(screen.getByRole('link', { name: 'Xem PDF của đợt 99' })).toHaveAttribute(
      'href',
      '/api/v1/admin/shipping/print-batches/99/labels.pdf',
    );
    expect(screen.getByRole('link', { name: 'Tải danh sách của đợt 99' })).toHaveAttribute(
      'href',
      '/api/v1/admin/shipping/print-batches/99/orders.csv',
    );
    expect(screen.getByRole('button', { name: 'Nhãn gốc nhà vận chuyển cho đợt 99' })).toBeInTheDocument();
  });

  it('shows carrier-named label button, reprint label wording, and Print Center shortcut on order waybills', async () => {
    stubAdminApi({
      'GET me': () => ({ body: signedIn('STAFF') }),
      'GET orders/21': () => ({ body: orderOf({ id: 21 }) }),
      'GET notifications/orders/21': () => ({ body: { alerts: [], customerNotices: [] } }),
      'GET orders/21/shipments': () => ({
        body: deliveryOf({
          shipments: [
            waybillOf({ id: 1, mode: 'live', carrierName: 'GHN', printedAt: null }),
            waybillOf({ id: 2, mode: 'simulate', carrierName: 'GHTK', printedAt: '2026-12-24T04:00:00.000Z' }),
          ],
        }),
      }),
    });

    openAdmin('/orders/21');
    expect(await screen.findByRole('button', { name: 'In tem GHN' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'In lại phiếu giao hàng' })).toBeInTheDocument();
    expect(screen.getByText(/Dán tem lên kiện trước khi người lấy hàng tới nhận/)).toBeInTheDocument();
    const printLinks = screen.getAllByRole('link', { name: 'In nhiều đơn cùng lúc' });
    expect(printLinks[0]).toHaveAttribute('href', '/shipping/print');
  });

  it('includes shop-funded promo, separate aging table, processing averages, and full customer columns in exports', () => {
    const biz = toCsv(
      reportRows(
        reportOf({
          current: summaryOf({ netRevenueVnd: 3_315_000 }),
          previous: summaryOf({ netRevenueVnd: 3_000_000 }),
        }),
      ),
    );
    expect(biz).toContain('Doanh thu thuần\t3315000\t3000000\t10.5');
    expect(biz).toContain('Shop tài trợ (xác nhận từ snapshot)\t437000');
    expect(biz).toContain('Lâu chưa nhập thêm\tTồn kho\tLần nhập gần nhất');

    const orders = toCsv(placedOrderRows(placedOrders));
    expect(orders).toContain('Thời gian xử lý trung bình\tGiá trị');
    expect(orders).toContain('Giao hàng trung bình (ngày)\t2.5');

    const customers = toCsv(customerRows(customerStatistics, customerStatistics.customers));
    expect(customers).toContain('Mã\tKhách\tEmail\tĐiện thoại\tGiới tính\tĐăng ký bằng');
    expect(customers).toContain('Điểm thành viên trong kỳ\tĐiểm');
    expect(customers).toContain('Khu vực đặt hàng\tSố đơn\tTiền hàng (VND)');
  });
});
