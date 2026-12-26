import PDFDocument from 'pdfkit';
import { expect, it, vi } from 'vitest';
import type { IParcelLabel, LabelSize } from '#modules/sales/shipping/domain/labels/print-batch.js';
import { PdfLabelPrinter } from '#modules/sales/shipping/infrastructure/labels/pdf-label.printer.js';

const label: IParcelLabel = {
  shipmentId: 1,
  orderId: 901,
  orderCode: 'MU901',
  mode: 'live',
  carrierName: 'SPX Express',
  carrierCode: 'SPXVN0123456789',
  trackingNumber: 'S1',
  parcelIndex: 1,
  parcelCount: 2,
  cartonCode: 'M',
  weightGram: 3600,
  recipientName: 'Nguyễn Văn Ánh',
  phone: '0900000000',
  address: '12 Kim Mã, Phường Kim Mã, Quận Ba Đình, Thành phố Hà Nội',
  codAmountVnd: 800_000,
  note: 'Gọi trước khi giao',
  items: [{ name: 'RX-78-2 Gundam', quantity: 1 }],
  printedAt: null,
  printCount: 0,
  createdAt: new Date('2026-10-18T01:00:00Z'),
};
const pagesOf = async (size: LabelSize, labels: readonly IParcelLabel[]) => {
  const pdf = await new PdfLabelPrinter().toPdf({ title: 'Nhãn', size, labels, origin: null });
  return pdf.toString('latin1').match(/\/Type \/Page\b/g)?.length;
};

it('puts one label on a sheet, four on a sheet of A4, and says so when there is none', async () => {
  const labels = Array.from({ length: 5 }, () => label);
  expect([await pagesOf('A6', labels), await pagesOf('A4', labels), await pagesOf('A6', [])]).toEqual([5, 2, 1]);
});

it('cuts a long order instead of spilling onto the next label', async () => {
  const items = Array.from({ length: 60 }, (_, index) => ({
    name: `Mô hình số ${index} với một cái tên rất dài`,
    quantity: 1,
  }));
  expect(await pagesOf('A6', [{ ...label, items }])).toBe(1);
});

it('leaves out a weight that nobody knows', async () => {
  const write = vi.spyOn(PDFDocument.prototype, 'text');
  await pagesOf('A6', [label, { ...label, weightGram: 0 }]);
  const titles = write.mock.calls.map(([text]) => String(text)).filter((text) => text.startsWith('ĐƠN MU901'));
  expect(titles.map((text) => text.includes('kg'))).toEqual([true, false]);
  write.mockRestore();
});
