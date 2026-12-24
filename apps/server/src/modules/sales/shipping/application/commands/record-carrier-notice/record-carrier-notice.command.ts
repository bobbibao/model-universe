import { Command } from '@nestjs/cqrs';
import type { ICarrierNotice } from '../../ports/carrier-gateway.interface.js';

/** The carrier called; answers whether it was about a waybill of the shop. */
export class RecordCarrierNoticeCommand extends Command<boolean> {
  constructor(readonly notice: ICarrierNotice) {
    super();
  }
}
