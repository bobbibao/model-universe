import type { IShippingOrigin } from '../../../domain/settings/delivery-setup.js';
import type { IParcelLabel, LabelSize } from '../../../domain/labels/print-batch.js';

export interface ILabelSheet {
  readonly title: string;
  readonly size: LabelSize;
  readonly labels: readonly IParcelLabel[];
  /** The sender. */
  readonly origin: IShippingOrigin | null;
}

export interface ILabelPrinter {
  toPdf(sheet: ILabelSheet): Promise<Buffer>;
}

export const LABEL_PRINTER = Symbol('LABEL_PRINTER');
