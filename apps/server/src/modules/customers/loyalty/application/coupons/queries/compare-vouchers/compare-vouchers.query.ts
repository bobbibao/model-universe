import type { IRankBenefit } from '@mu/domain';
import { Query } from '@nestjs/cqrs';
import type { IVoucherResult } from '../../../../domain/coupons/voucher-choice.policy.js';
import type { IVoucherView } from '../voucher.view.js';

interface IVoucherOption extends IVoucherView, Omit<IVoucherResult, 'coupon'> {
  /** What the cart needs more to reach the minimum of the code. */
  readonly missingVnd: number;
}

export interface IVoucherComparison {
  readonly ruleVersion: string;
  /** The benefit of the member's tier, on top of a main voucher. */
  readonly rank: IRankBenefit | null;
  readonly options: readonly IVoucherOption[];
  /** The codes the shop proposes. */
  readonly bestCode: string | null;
  readonly bestFreeshipCode: string | null;
  /** The shop lacks a price or standard buyback of these, so most codes refuse the whole cart. */
  readonly unpricedProductIds: readonly number[];
}

export interface IVoucherCart {
  readonly items: readonly { readonly productId: number; readonly quantity: number }[];
  readonly shippingFeeVnd: number;
  /** Codes the customer typed; they appear only when they exist. */
  readonly codes: readonly string[];
}

/** What every code the customer can choose does for this cart. */
export class CompareVouchersQuery extends Query<IVoucherComparison> {
  constructor(
    readonly userId: number,
    readonly cart: IVoucherCart,
  ) {
    super();
  }
}
