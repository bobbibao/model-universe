import { createRequire } from 'node:module';
import { buffer } from 'node:stream/consumers';
import { Injectable } from '@nestjs/common';
import bwipjs from 'bwip-js/node';
import PDFDocument from 'pdfkit';
import type { ILabelPrinter, ILabelSheet } from '../../application/labels/ports/label-printer.interface.js';
import type { IShippingOrigin, ViewConfig } from '../../domain/settings/delivery-setup.js';
import type { IParcelLabel, LabelSize } from '../../domain/labels/print-batch.js';

const require = createRequire(import.meta.url);
/** With all Vietnamese letters, which the fonts of a PDF reader do not have. */
const FONTS = {
  regular: require.resolve('@expo-google-fonts/be-vietnam-pro/400Regular/BeVietnamPro_400Regular.ttf'),
  bold: require.resolve('@expo-google-fonts/be-vietnam-pro/700Bold/BeVietnamPro_700Bold.ttf'),
} as const;

/** A PDF measures in points. */
const MM = 72 / 25.4;
const SHEETS: Readonly<
  Record<LabelSize, { readonly widthMm: number; readonly heightMm: number; readonly columns: number }>
> = {
  A6: { widthMm: 105, heightMm: 148, columns: 1 },
  '100x150': { widthMm: 100, heightMm: 150, columns: 1 },
  A4: { widthMm: 210, heightMm: 297, columns: 2 },
};
const PADDING = 12;
const FOOTER = 26;

const VIEW_TEXTS: Readonly<Record<ViewConfig, string>> = {
  '1': 'Cho xem hàng, không cho thử',
  '2': 'Cho thử hàng',
  '3': 'Không cho xem hàng',
};
const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

interface IArea {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
interface ITextStyle {
  readonly font?: keyof typeof FONTS;
  readonly size: number;
}

/** 0373498729 as 037****729, the way the carriers print it. */
const maskPhone = (phone: string): string => phone.replace(/^(\d{3})\d+(\d{3})$/, '$1****$2');

@Injectable()
export class PdfLabelPrinter implements ILabelPrinter {
  async toPdf({ title, size, labels, origin }: ILabelSheet): Promise<Buffer> {
    const { widthMm, heightMm, columns } = SHEETS[size];
    const [pageWidth, pageHeight] = [widthMm * MM, heightMm * MM];
    const [width, height] = [pageWidth / columns, pageHeight / columns];
    const document = new PDFDocument({
      size: [pageWidth, pageHeight],
      margin: 0,
      autoFirstPage: false,
      info: { Title: title },
    });
    for (const [name, file] of Object.entries(FONTS)) document.registerFont(name, file);
    const pdf = buffer(document);
    for (const [index, label] of labels.entries()) {
      const place = index % columns ** 2;
      if (place === 0) document.addPage();
      const area = { x: (place % columns) * width, y: Math.floor(place / columns) * height, width, height };
      await new LabelDrawing(document, area).draw(label, origin);
    }
    if (labels.length === 0) document.addPage().font('regular').fontSize(10).text('Không có nhãn nào.', 20, 20);
    document.end();
    return pdf;
  }
}

/** One label, from top to bottom. */
class LabelDrawing {
  private readonly left: number;
  private readonly width: number;
  private readonly bottom: number;
  private cursor: number;

  constructor(
    private readonly document: PDFKit.PDFDocument,
    private readonly area: IArea,
  ) {
    this.left = area.x + PADDING;
    this.width = area.width - PADDING * 2;
    this.bottom = area.y + area.height - PADDING - FOOTER;
    this.cursor = area.y + PADDING;
  }

  async draw(label: IParcelLabel, origin: IShippingOrigin | null): Promise<void> {
    // A real parcel travels under the label of its carrier, with the sorting code. This one is then the slip inside the
    // carton: it shows neither the phone number nor the address of the shop.
    const isSlip = label.mode === 'live' && label.trackingNumber !== null;
    const { x, y, width, height } = this.area;
    this.document
      .rect(x + 4, y + 4, width - 8, height - 8)
      .lineWidth(0.8)
      .stroke('#000')
      .fillColor('#000');
    this.drawHead(label, isSlip);
    if (label.carrierCode !== '') await this.drawCarrierCode(label.carrierCode);
    if (!isSlip)
      this.section(
        'NGƯỜI GỬI',
        [origin?.warehouseName ?? 'MODEL universe', joined(origin?.phone, origin?.address)],
        7.5,
      );
    const phone = isSlip ? maskPhone(label.phone) : label.phone;
    this.section('NGƯỜI NHẬN', [joined(label.recipientName, phone), label.address], 9);
    this.drawMoney(label.codAmountVnd);
    this.drawContents(label, origin);
    await this.drawFoot(label);
  }

  private drawHead({ carrierName, mode, parcelIndex, parcelCount }: IParcelLabel, isSlip: boolean): void {
    this.document.font('bold').fontSize(15);
    this.document.text(carrierName, this.left, this.cursor, { width: this.width * 0.7, height: 18, ellipsis: true });
    // Large, to match labels to cartons at a glance.
    if (parcelCount > 1) {
      const at = { width: this.width * 0.3, align: 'right' } as const;
      this.document.text(`KIỆN ${parcelIndex}/${parcelCount}`, this.left + this.width * 0.7, this.cursor, at);
    }
    this.cursor += 20;
    if (isSlip) this.write('PHIẾU ĐÓNG GÓI · DÁN TEM HÃNG RIÊNG', { font: 'bold', size: 8 });
    if (mode === 'simulate') this.write('MÔ PHỎNG – KHÔNG GỬI', { font: 'bold', size: 8 });
    this.cursor += 2;
  }

  private async drawCarrierCode(code: string): Promise<void> {
    const bars = await bwipjs.toBuffer({ bcid: 'code128', text: code, scale: 3, height: 12, includetext: false });
    this.document.image(bars, this.left, this.cursor, { width: this.width, height: 46 });
    this.cursor += 49;
    this.document.font('bold').fontSize(11).text(code, this.left, this.cursor, { width: this.width, align: 'center' });
    this.cursor += 16;
  }

  /** The line the courier looks for. */
  private drawMoney(codAmountVnd: number): void {
    this.rule();
    const text = codAmountVnd > 0 ? `THU HỘ: ${vnd.format(codAmountVnd)}` : 'ĐÃ THANH TOÁN – KHÔNG THU TIỀN';
    this.write(text, { font: 'bold', size: 13 });
    this.cursor += 4;
  }

  private drawContents(label: IParcelLabel, origin: IShippingOrigin | null): void {
    const title = joined(
      `ĐƠN ${label.orderCode}`,
      label.parcelCount > 1 && `Kiện ${label.parcelIndex}/${label.parcelCount}`,
      label.weightGram > 0 && `${(label.weightGram / 1000).toFixed(1)} kg`,
      label.cartonCode && `THÙNG ${label.cartonCode}`,
    );
    // The goods come last: a long list is cut at the foot, what the courier has to know is not.
    const lines = [
      origin && VIEW_TEXTS[origin.viewConfig],
      label.note && `Ghi chú: ${label.note}`,
      label.items.map(({ name, quantity }) => `${quantity} × ${name}`).join('\n'),
    ];
    this.section(title, lines, 7.5);
  }

  private async drawFoot({ orderCode, trackingNumber }: IParcelLabel): Promise<void> {
    const bars = await bwipjs.toBuffer({ bcid: 'code128', text: orderCode, scale: 2, height: 6 });
    this.document.image(bars, this.left, this.bottom, { width: this.width * 0.5, height: 20 });
    if (trackingNumber === null) return;
    const at = { width: this.width * 0.48, align: 'right' } as const;
    this.document.font('regular').fontSize(6.5);
    this.document.text(`SuperAI ${trackingNumber}`, this.left + this.width * 0.52, this.bottom + 6, at);
  }

  private section(title: string, lines: readonly (string | null)[], size: number): void {
    this.rule();
    this.write(title, { font: 'bold', size: 7.5 });
    for (const [index, line] of lines.filter(Boolean).entries())
      this.write(line ?? '', index === 0 ? { font: 'bold', size: size + 1 } : { size });
    this.cursor += 3;
  }

  private rule(): void {
    this.document
      .moveTo(this.left, this.cursor)
      .lineTo(this.left + this.width, this.cursor)
      .lineWidth(0.5)
      .stroke('#000');
    this.cursor += 4;
  }

  /** Cuts what would run into the foot: a long order must not spill onto the next label. */
  private write(text: string, { font = 'regular', size }: ITextStyle): void {
    const height = this.bottom - this.cursor;
    this.document.font(font).fontSize(size);
    if (height < this.document.currentLineHeight(true)) return;
    this.document.text(text, this.left, this.cursor, { width: this.width, height, ellipsis: true });
    this.cursor = this.document.y + 1;
  }
}

const joined = (...parts: readonly (string | null | undefined | false)[]): string => parts.filter(Boolean).join(' · ');
