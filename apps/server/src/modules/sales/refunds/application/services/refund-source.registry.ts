import { Injectable } from '@nestjs/common';
import { UnavailableError } from '#common/domain/errors.js';
import type { RefundPurpose } from '../../domain/refund.entity.js';
import type { IRefundSource } from '../ports/refund-source.interface.js';
import { OrderRefundSource } from './order-refund.source.js';

@Injectable()
export class RefundSourceRegistry {
  private readonly sources = new Map<RefundPurpose, IRefundSource>();

  constructor(orders: OrderRefundSource) {
    this.register(orders);
  }

  register(source: IRefundSource): void {
    if (this.sources.has(source.purpose)) throw new Error(`The refund ${source.purpose} is already registered.`);
    this.sources.set(source.purpose, source);
  }

  /** The registered ones of these. */
  among<P extends RefundPurpose>(purposes: readonly P[]): P[] {
    return purposes.filter((purpose) => this.sources.has(purpose));
  }

  source(purpose: RefundPurpose): IRefundSource {
    const source = this.sources.get(purpose);
    if (!source) throw new UnavailableError(`No module records refunds of type ${purpose}.`);
    return source;
  }
}
