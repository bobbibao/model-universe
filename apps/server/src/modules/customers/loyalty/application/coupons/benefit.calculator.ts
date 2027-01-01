import {
  campaignDiscountVnd,
  earnedPoints,
  evaluateCheckout,
  type ICheckoutBenefits,
  type IRankBenefit,
  type IVoucherLine,
  type IVoucherPolicy,
  memberTier,
  voucherBuybackVnd,
  VOUCHER_RULE_VERSION,
} from '@mu/domain';
import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { DomainError } from '#common/domain/domain.error.js';
import { ConflictError } from '#common/domain/errors.js';
import { type ISalePrice, PricingFacade } from '../../../../catalog/pricing/index.js';
import type { ISaleItem } from '../../../../catalog/products/index.js';
import {
  benefitSnapshot,
  type IBenefitContext,
  type ICartBenefits,
  publicRefusal,
} from '../../domain/coupons/cart-benefits.js';
import {
  type Coupon,
  type CouponSlot,
  couponNotFound,
  normalizeCouponCode,
} from '../../domain/coupons/coupon.entity.js';
import type { IVoucherResult } from '../../domain/coupons/voucher-choice.policy.js';
import { type IVoucherSimulation, simulateVoucher } from '../../domain/coupons/voucher-calculator.policy.js';
import { type IPriceEvidence, isTrustedListPrice } from '../../domain/coupons/list-price.policy.js';
import { COUPON_REPOSITORY, type ICouponRepository } from './coupon.repository.interface.js';
import { type IPointLedger, POINT_LEDGER } from '../points/point-ledger.interface.js';
import { type IShopRecords, SHOP_RECORDS } from './shop-records.interface.js';
import { readVoucherPolicy } from './read-voucher-policy.js';

type PricedGoods = Pick<ISaleItem, 'id' | 'listPriceVnd' | 'sellingPriceVnd'>;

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
  /** When the codes have to run; left out, now. */
  readonly at?: Date;
}

interface ICompareRequest extends Pick<ICartRequest, 'lines' | 'shippingFeeVnd'> {
  readonly customerUserId: number;
  /** Codes of this customer's wallet. */
  readonly coupons: readonly Coupon[];
}

interface IChosenCodes {
  readonly voucher: Coupon | null;
  readonly freeship: Coupon | null;
  readonly rank: IRankBenefit | null;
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
    const { customerUserId, shippingFeeVnd, at = new Date() } = request;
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
      coupon.assertUsable(slot, subtotalVnd, { userId: customerUserId, tier, hasClaimed }, at);
      return coupon;
    };
    // One after the other: orders with the same two codes lock them in the same order.
    const voucher = await find('discount');
    const freeship = await find('freeship');

    const goods = await this.goodsOf(shopLines, voucher?.isCampaignCode ?? false, transaction);
    const rank = voucher?.isCampaignCode === false ? tier.benefit : null;
    const benefits = this.evaluate(goods, { voucher, freeship, rank, shippingFeeVnd });
    const context: IBenefitContext = {
      voucher,
      freeship,
      tier,
      rank,
      policyVersion: goods.policyVersion,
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
      policyVersion: goods.policyVersion,
      snapshot: benefitSnapshot(benefits, context),
    };
  }

  /** Each code alone on the same cart, in the order of `coupons`. A code that cannot be used has its refusal. */
  async compare({ customerUserId, coupons, shippingFeeVnd, ...cart }: ICompareRequest) {
    const shopLines = cart.lines.filter(({ item }) => item.partnerId === null);
    const subtotalVnd = shopLines.reduce((sum, { price, quantity }) => sum + price.salePriceVnd * quantity, 0);
    const tier = memberTier(await this.points.lifetimePoints(customerUserId));
    const goods = await this.goodsOf(
      shopLines,
      coupons.some((coupon) => coupon.isCampaignCode),
    );
    const now = new Date();
    const resultOf = (coupon: Coupon): IVoucherResult => {
      const slot = coupon.props.benefitType;
      const refused = (refusal: string) => ({ coupon, refusal, discountVnd: 0, rankDiscountVnd: 0, rankRefusal: null });
      try {
        coupon.assertUsable(slot, subtotalVnd, { userId: customerUserId, tier, hasClaimed: true }, now);
        const isDiscount = slot === 'discount';
        const rank = isDiscount && !coupon.isCampaignCode ? tier.benefit : null;
        const codes = isDiscount ? { voucher: coupon, freeship: null } : { voucher: null, freeship: coupon };
        const benefits = this.evaluate(goods, { ...codes, rank, shippingFeeVnd });
        const refusal = publicRefusal(isDiscount ? benefits.voucherRefusal : benefits.freeShippingRefusal);
        if (refusal) return refused(refusal);
        const discountVnd = isDiscount ? benefits.voucherDiscountVnd : benefits.shippingDiscountVnd;
        const { rankDiscountVnd } = benefits;
        if (discountVnd + rankDiscountVnd <= 0) return refused('NO_DISCOUNT');
        coupon.assertBudget(discountVnd);
        return { coupon, refusal, discountVnd, rankDiscountVnd, rankRefusal: publicRefusal(benefits.rankRefusal) };
      } catch (error) {
        if (error instanceof DomainError) return refused(error.reason ?? 'NOT_FOR_THIS_CART');
        throw error;
      }
    };
    return {
      results: coupons.map(resultOf),
      rank: tier.benefit,
      unpricedProductIds: shopLines.flatMap(({ item }, index) => {
        const line = goods.voucherLines[index];
        return line?.listPriceVnd && line.voucherBuybackVnd !== null ? [] : item.id;
      }),
    };
  }

  /** Products whose price the shop does not stand for, by id: a cart with one of them takes no code of the shop. */
  async listUntrustedPrices(items: readonly PricedGoods[]): Promise<ReadonlySet<number>> {
    const [{ policy }, evidenceOf] = await Promise.all([
      readVoucherPolicy(this.records),
      this.evidence(items.map(({ id }) => id)),
    ]);
    const untrusted = items.filter((item) => !isTrustedListPrice(evidenceOf(item), policy.pricingApproval));
    return new Set(untrusted.map(({ id }) => id));
  }

  /** The code on each line alone, for the admin. */
  async simulate(
    coupon: Coupon,
    shopLines: readonly (ICartLine & { readonly item: Pick<ISaleItem, 'name'> })[],
  ): Promise<IVoucherSimulation> {
    const { voucherLines, policy } = await this.goodsOf(shopLines, false);
    const goods = shopLines.flatMap(({ item: { name } }, index) => {
      const line = voucherLines[index];
      return line ? { name, line } : [];
    });
    return simulateVoucher(coupon.voucher, goods, policy);
  }

  private async goodsOf(shopLines: readonly ICartLine[], hasCampaign: boolean, transaction?: ITransaction) {
    const { policy, version: policyVersion } = await readVoucherPolicy(this.records, transaction);
    // Only agent codes in a sale event use accounting costs, under a different rule from vouchers.
    const campaignCosts =
      hasCampaign && shopLines.some(({ price }) => price.saleEventId !== null)
        ? await this.pricing.unitCosts(
            shopLines.map(({ item }) => item),
            transaction,
          )
        : new Map<number, number>();
    const voucherLines = await this.voucherLines(shopLines, policy, transaction);
    return { shopLines, voucherLines, campaignCosts, policy, policyVersion };
  }

  private evaluate(
    { shopLines, voucherLines, campaignCosts, policy }: Awaited<ReturnType<BenefitCalculator['goodsOf']>>,
    { voucher, freeship, rank, shippingFeeVnd }: IChosenCodes,
  ): ICheckoutBenefits {
    return evaluateCheckout({
      lines: voucherLines,
      voucher: voucher?.isCampaignCode === false ? voucher.voucher : null,
      campaignDiscountVnd: voucher?.isCampaignCode ? this.campaignDiscount(voucher, shopLines, campaignCosts) : null,
      rank,
      freeShipping: freeship?.freeShipping ?? null,
      shippingFeeVnd,
      policy,
    });
  }

  private async voucherLines(
    lines: readonly ICartLine[],
    policy: IVoucherPolicy,
    transaction?: ITransaction,
  ): Promise<IVoucherLine[]> {
    const evidenceOf = await this.evidence(
      lines.map(({ item }) => item.id),
      transaction,
    );
    return lines.map(({ item, price, quantity }) => {
      return {
        sku: item.sku,
        quantity,
        listPriceVnd: isTrustedListPrice(evidenceOf(item), policy.pricingApproval) ? price.salePriceVnd : null,
        regularPriceVnd: price.saleEventId === null ? price.salePriceVnd : item.listPriceVnd,
        voucherBuybackVnd: voucherBuybackVnd(item.listPriceVnd, item.sku, policy),
        isShopOwned: true,
      };
    });
  }

  private async evidence(productIds: readonly number[], transaction?: ITransaction) {
    const approvals = await this.records.findPriceApprovals(productIds, transaction);
    return (item: PricedGoods): IPriceEvidence => ({
      ...item,
      ...(approvals.get(item.id) ?? { isListPriceVerified: false, approvedPriceVnd: null }),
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
}
