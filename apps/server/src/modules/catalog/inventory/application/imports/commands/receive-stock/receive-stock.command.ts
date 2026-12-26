import { Command } from '@nestjs/cqrs';
import type { IStockImportLine } from '../../../../domain/imports/stock-import.js';

/** Answers with the id of the receipt; the same key of the same person is the same receipt. */
export class ReceiveStockCommand extends Command<number> {
  constructor(
    readonly receipt: {
      readonly supplierId: number;
      readonly note: string | null;
      /** Each product once. */
      readonly items: readonly IStockImportLine[];
    },
    readonly createdByUserId: number,
    readonly requestKey: string,
  ) {
    super();
  }
}
