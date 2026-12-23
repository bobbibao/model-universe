import {
  campaignDiscountVnd,
  DEFAULT_VOUCHER_POLICY,
  earnedPoints,
  evaluateCheckout,
  type IVoucherLine,
  type IVoucherPolicy,
  memberTier,
  parseVoucherPolicy,
  VOUCHER_RULE_VERSION,
} from '@mu/domain';
import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { type ISalePrice, PricingFacade } from '../../../../catalog/pricing/index.js';
import type { ISaleItem } from '../../../../catalog/products/index.js';
import {
  benefitSnapshot,
  type IBenefitContext,
  type ICartBenefits,
  publicRefusal,
} from '../../domain/cart-benefits.js';
import { type Coupon, type CouponSlot, couponNotFound, normalizeCouponCode } from '../../domain/coupon.entity.js';
import { isTrustedListPrice } from '../../domain/list-price.policy.js';
import { COUPON_REPOSITORY, type ICouponRepository } from '../ports/coupon.repository.interface.js';
import { type IPointLedger, POINT_LEDGER } from '../ports/point-ledger.interface.js';
import { type IShopRecords, SHOP_RECORDS } from '../ports/shop-records.interface.js';

export interface ICartLine {
  readonly item: Pick<ISaleItem, 'id' | 'sku' | 'partnerId' | 'listPriceVnd' | 'sellingPriceVnd' | 'importPriceVnd'>;
  readonly price: Pick<ISalePrice, 'salePriceVnd' | 'saleEventId'>;
  readonly quantity: number;
}

/** Only lines that can be bought. The codes are as the customer typed them. */
export interface ICartRequest {
  /** `null` before sign-in: codes for everybody still work, without a rank benefit. */
  readonly customerUserId: number | null;
  readonly lines: readonly ICartLine[];
  readonly couponCode: string | null;
  readonly freeshipCode: string | null;
  readonly shippingFeeVnd: number;
}

/** One main voucher, the rank benefit on top of it and one free-shipping code: rules v6.2, see `@mu/domain`. */
@Injectable()
export class BenefitCalculator {
  constructor(
    @Inject(COUPON_REPOSITORY) private readonly coupons: ICouponRepository,
    @Inject(POINT_LEDGER) private readonly points: IPointLedger,
    @Inject(SHOP_RECORDS) private readonly records: IShopRecords,
    private readonly pricing: PricingFacade,
  ) {}

  /** With a transaction the codes stay locked until it ends. Throws when a code cannot be used at all. */
  async calculate(request: ICartRequest, transaction?: ITransaction): Promise<ICartBenefits> {
    const { customerUserId, shippingFeeVnd } = request;
    const shopLines = request.lines.filter(({ item }) => item.partnerId === null);
    const subtotalVnd = shopLines.reduce((sum, { price, quantity }) => sum + price.salePriceVnd * quantity, 0);
    const codes = {
      discount: normalizeCouponCode(request.couponCode ?? ''),
      freeship: normalizeCouponCode(request.freeshipCode ?? ''),
    };
    const isMember = customerUserId !== null && (codes.discount || codes.freeship) !== '';
    const tier = memberTier(isMember ? await this.points.lifetimePoints(customerUserId, transaction) : 0);
    const find = async (slot: CouponSlot): Promise<Coupon | null> => {
      if (!codes[slot]) return null;
      const coupon = await (transaction ? this.coupons.lock(codes[slot], transaction) : this.coupons.find(codes[slot]));
      if (!coupon) throw couponNotFound();
      const { id, isClaimRequired } = coupon.props;
      const hasClaimed =
        isClaimRequired && customerUserId !== null && (await this.coupons.hasClaimed(id, customerUserId, transaction));
      coupon.assertUsable(slot, subtotalVnd, { userId: customerUserId, tier, hasClaimed }, new Date());
      return coupon;
    };
    // One after the other: orders with the same two codes lock them in the same order.
    const voucher = await find('discount');
    const freeship = await find('freeship');

    const { policy, version } = await this.voucherPolicy(transaction);
    const costs = await this.pricing.unitCosts(
      shopLines.map(({ item }) => item),
      transaction,
    );
    const rank = voucher?.isCampaignCode === false ? tier.benefit : null;
    const benefits = evaluateCheckout({
      lines: await this.voucherLines(shopLines, costs, policy, transaction),
      voucher: voucher?.isCampaignCode === false ? voucher.voucher : null,
      campaignDiscountVnd: voucher?.isCampaignCode ? this.campaignDiscount(voucher, shopLines, costs) : null,
      rank,
      freeShipping: freeship?.freeShipping ?? null,
      shippingFeeVnd,
      policy,
    });
    const context: IBenefitContext = {
      voucher,
      freeship,
      tier,
      rank,
      policyVersion: version,
      subtotalVnd,
      productIds: shopLines.map(({ item }) => item.id),
    };
    const discountVnd = benefits.voucherDiscountVnd + benefits.rankDiscountVnd;
    return {
      couponCode: voucher?.props.code ?? null,
      voucherDiscountVnd: benefits.voucherDiscountVnd,
      voucherRefusal: publicRefusal(benefits.voucherRefusal),
      rank,
      rankDiscountVnd: benefits.rankDiscountVnd,
      rankRefusal: publicRefusal(benefits.rankRefusal),
      freeshipCode: freeship?.props.code ?? null,
      shippingDiscountVnd: benefits.shippingDiscountVnd,
      freeshipRefusal: publicRefusal(benefits.freeShippingRefusal),
      discountVnd,
      earnedPoints: earnedPoints(subtotalVnd - discountVnd),
      ruleVersion: VOUCHER_RULE_VERSION,
      policyVersion: version,
      snapshot: benefitSnapshot(benefits, context),
    };
  }

  private async voucherLines(
    lines: readonly ICartLine[],
    costs: ReadonlyMap<number, number>,
    policy: IVoucherPolicy,
    transaction?: ITransaction,
  ): Promise<IVoucherLine[]> {
    const approvals = await this.records.findPriceApprovals(
      lines.map(({ item }) => item.id),
      transaction,
    );
    return lines.map(({ item, price, quantity }) => {
      const evidence = {
        ...item,
        ...(approvals.get(item.id) ?? { isListPriceVerified: false, approvedPriceVnd: null }),
      };
      return {
        sku: item.sku,
        quantity,
        listPriceVnd: isTrustedListPrice(evidence, policy.pricingApproval) ? price.salePriceVnd : null,
        regularPriceVnd: price.saleEventId === null ? price.salePriceVnd : item.listPriceVnd,
        unitCostVnd: costs.get(item.id) ?? 0,
        isShopOwned: true,
      };
    });
  }

  private campaignDiscount(coupon: Coupon, lines: readonly ICartLine[], costs: ReadonlyMap<number, number>): number {
    const discountVnd = campaignDiscountVnd(
      coupon.props.discountPercent,
      lines.map(({ item, price, quantity }) => ({
        productId: item.id,
        quantity,
        listPriceVnd: item.listPriceVnd,
        salePriceVnd: price.salePriceVnd,
        isInSaleEvent: price.saleEventId !== null,
        unitCostVnd: costs.get(item.id) ?? 0,
      })),
    );
    if (discountVnd === null)
      throw new ConflictError('The code does not apply to this cart.', { reason: 'VOUCHER_NOT_ELIGIBLE' });
    return discountVnd;
  }

  /** A record is checked when it is approved; checking again keeps one changed by hand from loosening the guard. */
  private async voucherPolicy(transaction?: ITransaction) {
    const record = await this.records.findVoucherPolicy(transaction);
    if (!record) return { policy: DEFAULT_VOUCHER_POLICY, version: null };
    try {
      return { policy: parseVoucherPolicy(record.settings), version: record.version };
    } catch {
      return { policy: DEFAULT_VOUCHER_POLICY, version: record.version };
    }
  }
}
