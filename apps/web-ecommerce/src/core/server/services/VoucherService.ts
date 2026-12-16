import { isRetiredTimedCoupon } from '../../../shared/retired-promotions';
import { Op, Transaction } from 'sequelize';
import VoucherClaimModel from '../database/client/models/VoucherClaim.Model';
import LoyaltyLedgerModel from '../database/client/models/LoyaltyLedger.Model';
import { evaluateCheckout, tierAtLeast } from '../../../shared/promotions';
import { buildVoucherTerms, termsSkus, TIER_NAMES, type VoucherTerms } from '../../../shared/voucher-terms';
import {
  appliedProfitVnd,
  DEFAULT_PROFIT_POLICY,
  evaluateStack,
  RANK_BENEFITS,
  rankBenefitFor,
  rankOptions,
  upsellAllowed,
  VOUCHER_RULE_VERSION,
  type MainVoucher,
  type ProfitPolicy,
  type RankBenefit,
  type StackLine,
} from '../../../shared/voucher-stack';
import { loyaltyBalances } from '../../../shared/loyalty-rules';
import { approvedVoucher, BENEFIT_MESSAGES, RANK_REFUSAL_MESSAGE } from './PromotionService';
import DatabaseProvider from '../database/Database.Provider';
import CouponModel from '../database/client/models/Coupon.Model';
import ProductModel, { isSellable } from '../database/client/models/Product.Model';
import UserModel from '../database/internal/models/User.Model';
import HttpError from '../../../shared/server/utils/HttpError';
import { formatVND } from '../../../shared/server/utils/utils';
import {
  listPriceForMemberPrice,
  memberPrice,
  STANDARD_MEMBER_PERCENT,
  VOUCHER_MAX_PERCENT,
  VOUCHER_MIN_PERCENT,
} from '../../../shared/pricing';
import { resaleCandidates } from '../../../shared/buyback-pricing';
import CartService, { normalizeCartItems, type CartLine } from './CartService';
import {
  assertCouponUsable,
  couponDiscount,
  freeshipTerms,
  couponVoucher,
  normalizeCouponCode,
  toStackLines,
  type PricedLine,
} from './CouponService';
import NotificationDispatchService from './NotificationDispatchService';
import PricingApprovalService, { type EffectivePricing } from './PricingApprovalService';
import CommercePolicyService from './CommercePolicyService';
import { emailVoucherExpiring } from './delivery/Messages';
const VN_OFFSET_MS = 7 * 3600_000;
export const REMINDER_HOURS = [72, 24] as const;

// Cart lines as the voucher rules see them: list price charged, quantity, SKU and actual cost (the approved cost
// profile and approved R from PricingApprovalService when given, else the receipt price).
export const couponPricingLines = (
  lines: CartLine[],
  products: Map<number, ProductModel>,
  pricing?: ReadonlyMap<number, EffectivePricing>,
): PricedLine[] =>
  lines
    .filter((line) => line.status === 'OK' && line.product)
    .map((line) => {
      const product = products.get(line.productId);
      const effective = pricing?.get(line.productId);
      return {
        productId: line.productId,
        sku: product?.sku ?? '',
        costVnd: effective?.costVnd ?? product?.importPrice ?? 0,
        ...(effective ? { priceApproved: effective.priceApproved } : {}),
        listPrice: line.product!.price,
        salePrice: line.product!.salePrice,
        managedSale: line.product!.managedSale,
        partnerId: line.product!.partnerId,
        quantity: line.quantity,
      };
    });

// The terms ("Chi tiết") of each coupon, keyed by coupon id, with the products its SKU limits name.
export const voucherTermsFor = async (coupons: CouponModel[]): Promise<Map<number, VoucherTerms>> => {
  const skus = termsSkus(coupons);
  const rows = skus.length ? await ProductModel.findAll({ where: { sku: skus }, attributes: ['id', 'name', 'sku'] }) : [];
  const bySku = new Map(rows.map((row) => [row.sku, { id: row.id, name: row.name }]));
  return new Map(coupons.map((coupon) => [coupon.id, buildVoucherTerms(coupon, bySku)]));
};

// Refusals thrown by the usability check whose message is not written for customers, by error code.
// The line of the voucher's terms (src/shared/voucher-terms.ts, VoucherTermsList) a refusal comes from, so the picker
// can point at the exact condition the cart fails. Codes come from the stack rules, the coupon rules and HttpErrors.
export type VoucherTermKey = 'minimum' | 'cart' | 'scope' | 'partner' | 'tier' | 'validity' | 'uses' | 'sale' | 'price';
export const reasonTerm = (code: string | null, reason: string): VoucherTermKey | null => {
  const key = (code ?? '').toUpperCase();
  if (key === 'MISSING_DATA' || key === 'MISSING_COST' || reason === BENEFIT_MESSAGES.MISSING_DATA) return 'price';
  if (['MINIMUM_ORDER', 'MINIMUM_ITEMS'].includes(key) || /tối thiểu|đơn hàng từ/.test(reason)) return 'minimum';
  if (key === 'CART_TYPE' || /loại giỏ hàng|loại sản phẩm/.test(reason)) return 'cart';
  if (['SKU_INELIGIBLE', 'NO_ELIGIBLE_ITEMS'].includes(key) || /không áp dụng cho sản phẩm trong giỏ|phạm vi áp dụng/.test(reason))
    return 'scope';
  if (key === 'BENEFIT_CONFLICT') return 'partner';
  if (key === 'VOUCHER_TIER') return 'tier';
  if (/hết hạn|chưa đến thời gian|ngừng áp dụng/.test(reason) || key === 'PROMOTION_RETIRED') return 'validity';
  if (['VOUCHER_BUDGET', 'REWARD_UNAVAILABLE', 'BUDGET_EXCEEDED'].includes(key) || /hết lượt|hết ngân sách/.test(reason))
    return 'uses';
  if (/PROFIT|MARGIN/.test(key) || key === 'VOUCHER_NOT_ELIGIBLE') return 'sale';
  return null;
};

const CUSTOMER_REASONS: Record<string, string> = {
  BENEFIT_CONFLICT: 'Mã chỉ áp dụng cho sản phẩm do shop bán; sản phẩm ký gửi hoặc của đối tác không được tính.',
  REWARD_UNAVAILABLE: 'Mã này đang được giữ cho một đơn khác hoặc đã được dùng.',
  NOT_FOUND: 'Mã này không thuộc tài khoản của bạn.',
};

export const assertVoucherBudget = (coupon: CouponModel, discountVnd: number) => {
  if (coupon.budgetVnd !== null && coupon.budgetVnd !== undefined && coupon.budgetUsedVnd + discountVnd > coupon.budgetVnd)
    throw HttpError.conflict('Chương trình khuyến mãi không còn đủ ngân sách cho đơn này.', 'VOUCHER_BUDGET');
};

// End of the current month in Vietnam, as an instant.
export const MEMBER_CODE_TITLE = 'Ưu đãi thành viên';
export const MEMBER_CODE_DESCRIPTION =
  'Mã dành cho mọi thành viên, tự có sẵn trong ví và dùng được cho mọi đơn hàng, không giới hạn số lần.';
export const memberCodeFor = (userId: number) => `MEMBER-${userId}`;

export const endOfVnMonth = (now: Date) => {
  const local = new Date(now.getTime() + VN_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 1) - VN_OFFSET_MS - 1);
};
export const vnMonthKey = (now: Date) => new Date(now.getTime() + VN_OFFSET_MS).toISOString().slice(2, 7).replace('-', '');

const walletFields = [
  'id', 'code', 'title', 'description', 'discountPercent', 'fixedAmountVnd', 'maxDiscountVnd', 'minOrderVnd', 'startDate',
  'expirationDate', 'kind', 'source', 'cartType', 'profitGuard', 'eligibleSkus', 'excludedSkus', 'usageLimit', 'usageCount',
  'usedAt', 'reservedOrderId', 'benefitType', 'maxShippingVnd', 'minTier',
] as const;

// The customer's voucher wallet, the monthly member code, best-voucher selection, add-on suggestions that unlock a
// better voucher, expiry reminders, and the admin pricing calculator/simulation (docs/business/pricing-voucher-specification.md).
export default class VoucherService {
  private cart = new CartService();
  private pricing = new PricingApprovalService();
  private policies = new CommercePolicyService();

  private now() {
    return new Date();
  }

  private async activeTemplate(transaction?: Transaction) {
    const now = this.now();
    return CouponModel.findOne({
      where: { kind: 'member_template', isActive: true, startDate: { [Op.lte]: now }, expirationDate: { [Op.gte]: now } },
      order: [['id', 'DESC']],
      transaction,
    });
  }

  // Usable codes the customer may choose from: their own (member, loyalty) and the public ones, valid now, plus the
  // shared codes they typed (`typed`, e.g. a code from a post), which are not listed until someone enters them.
  private async usable(userId: number, typed: string[] = []) {
    const now = this.now();
    const rows = await CouponModel.findAll({
      where: {
        isActive: true,
        startDate: { [Op.lte]: now },
        expirationDate: { [Op.gte]: now },
        kind: { [Op.ne]: 'member_template' },
        // Own codes, public codes, and voucher drops the customer saved.
        [Op.or]: [
          { ownerUserId: userId },
          { isPublic: true, ownerUserId: null, requiresClaim: false },
          {
            requiresClaim: true,
            id: (await VoucherClaimModel.findAll({ where: { userId }, attributes: ['couponId'] })).map((claim) => claim.couponId),
          },
          ...(typed.length ? [{ code: typed, ownerUserId: null, requiresClaim: false }] : []),
        ],
      },
      order: [['expirationDate', 'ASC'], ['id', 'ASC']],
    });
    return rows.filter(
      (coupon) =>
        !isRetiredTimedCoupon(coupon.code) &&
        !coupon.usedAt &&
        !coupon.reservedOrderId &&
        (coupon.usageLimit === null || coupon.usageLimit === undefined || coupon.usageCount < coupon.usageLimit) &&
        (coupon.budgetVnd === null || coupon.budgetVnd === undefined || coupon.budgetUsedVnd < coupon.budgetVnd),
    );
  }

  // Every customer account always holds one member code (`MEMBER-<user id>`): issued automatically, usable on every
  // order without a usage limit, valid as long as the member template is (ensureStandingOffers renews it). Its terms
  // follow the template, so an admin edit of the member offer reaches every member. Staff accounts get none.
  async ensureMemberCode(userId: number) {
    const user = await UserModel.findByPk(userId);
    if (!user?.isActive || user.role !== 'USER') return null;
    const template = await this.activeTemplate();
    const code = memberCodeFor(userId);
    const current = await CouponModel.findOne({ where: { code } });
    if (!template) {
      if (current?.isActive) await current.update({ isActive: false });
      return null;
    }
    const terms = {
      title: MEMBER_CODE_TITLE,
      description: MEMBER_CODE_DESCRIPTION,
      discountPercent: template.discountPercent,
      usageLimit: null,
      expirationDate: template.expirationDate,
      isActive: true,
      minOrderVnd: template.minOrderVnd,
      templateId: template.id,
      profitGuard: template.profitGuard,
      maxDiscountVnd: template.maxDiscountVnd ?? null,
      eligibleSkus: template.eligibleSkus ?? null,
      excludedSkus: template.excludedSkus ?? null,
      cartType: template.cartType,
    };
    const differs = (row: CouponModel) =>
      (Object.keys(terms) as (keyof typeof terms)[]).some((key) => {
        const value = row.get(key) as unknown, wanted = terms[key] as unknown;
        return value instanceof Date || wanted instanceof Date
          ? new Date(value as Date).getTime() !== new Date(wanted as Date).getTime()
          : JSON.stringify(value ?? null) !== JSON.stringify(wanted ?? null);
      });
    if (current && !differs(current)) return current;
    return DatabaseProvider.getInstance().transaction(async (transaction) => {
      // One writer per member: concurrent first visits issue the code once.
      await UserModel.findByPk(userId, { transaction, lock: transaction.LOCK.UPDATE });
      const row = await CouponModel.findOne({ where: { code }, transaction });
      if (row) {
        if (differs(row)) await row.update(terms, { transaction });
        return row;
      }
      const now = this.now();
      // The member code replaces the earlier monthly codes; one 10% member code is listed, not two.
      await CouponModel.update(
        { isActive: false },
        { where: { ownerUserId: userId, kind: 'member', code: { [Op.ne]: code }, isActive: true }, transaction },
      );
      return CouponModel.create(
        {
          ...terms,
          code,
          startDate: now,
          source: 'member',
          kind: 'member',
          ownerUserId: userId,
          policySnapshot: { ruleVersion: VOUCHER_RULE_VERSION, templateId: template.id, issuedAt: now.toISOString() },
        },
        { transaction },
      );
    });
  }

  async wallet(userId: number) {
    const user = await UserModel.findByPk(userId);
    if (!user?.isActive) throw HttpError.forbidden();
    // Match issuance eligibility: staff can browse the storefront without receiving customer-only codes.
    const member = await this.ensureMemberCode(userId);
    const coupons = await this.usable(userId);
    return {
      ruleVersion: VOUCHER_RULE_VERSION,
      vouchers: coupons.map((coupon) => {
        const plain = coupon.get({ plain: true }) as Record<string, unknown>;
        return Object.fromEntries(walletFields.map((field) => [field, plain[field] ?? null]));
      }),
      // The member code is always held, so there is nothing to claim (kept for clients that still read it).
      monthly: member
        ? {
            available: false,
            code: member.code,
            discountPercent: member.discountPercent,
            minOrderVnd: member.minOrderVnd,
            maxDiscountVnd: member.maxDiscountVnd ?? null,
            expiresAt: new Date(member.expirationDate).toISOString(),
          }
        : null,
    };
  }

  // Kept for older clients: the member code is issued automatically; this only refuses staff accounts and reports
  // when no member offer runs.
  async claimMonthly(userId: number) {
    const user = await UserModel.findByPk(userId);
    if (!user?.isActive) throw HttpError.forbidden();
    if (user.role !== 'USER')
      throw new HttpError(403, 'Use a customer account to receive member vouchers.', undefined, 'MEMBER_CUSTOMER_ACCOUNT_REQUIRED');
    if (!(await this.ensureMemberCode(userId)))
      throw HttpError.conflict('No member voucher is offered now.', 'MEMBER_VOUCHER_UNAVAILABLE');
    return this.wallet(userId);
  }

  private async pricedCart(rawItems: unknown) {
    const { lines, products } = await this.cart.resolveLines(normalizeCartItems(rawItems));
    const { policy, pricing } = await this.pricing.context(products.values());
    return { lines, products, policy, pricing, priced: couponPricingLines(lines, products, pricing) };
  }

  // The customer's rank benefit (from lifetime points), which tops up one main voucher.
  private async rank(userId: number) {
    return rankBenefitFor((await this.balances(userId)).lifetime);
  }

  private async balances(userId: number) {
    return loyaltyBalances(await LoyaltyLedgerModel.findAll({ where: { userId } }));
  }

  // One owned or public code on these lines under the checkout rules (src/shared/promotions.ts): its own discount, the
  // rank benefit it would carry, or why it does not apply.
  private evaluateCode(
    coupon: CouponModel,
    priced: PricedLine[],
    rank: RankBenefit | null,
    shippingFeeVnd: number,
    userId: number,
    policy: ProfitPolicy,
  ) {
    const shopSubtotal = priced.reduce((sum, line) => sum + (line.partnerId ? 0 : line.salePrice * line.quantity), 0);
    const freeship = coupon.benefitType === 'freeship';
    assertCouponUsable(coupon, shopSubtotal, userId);
    const approved = approvedVoucher(coupon);
    return evaluateCheckout({
      lines: toStackLines(priced),
      voucher: freeship || approved ? null : couponVoucher(coupon),
      approvedVoucher: !freeship && approved ? { code: coupon.code, discountVnd: couponDiscount(coupon, priced) } : null,
      rank: freeship || approved ? null : rank,
      freeship: freeship ? freeshipTerms(coupon) : null,
      shippingFeeVnd,
      policy,
    });
  }

  // Every usable voucher evaluated on the cart with the checkout rules: its state (VOUCHER_INVALID, VOUCHER_ONLY_VALID,
  // STACK_VALID), what it takes off, the rank benefit it carries, and the public reason when it does not apply. The best
  // discount code (the customer pays least; ties: fewer points spent, then the earlier expiry) and the best
  // free-shipping code (against the quoted shipping fee) are proposed.
  async evaluateCart(userId: number, rawItems: unknown, shippingFeeVnd = 0, rawTyped: unknown = []) {
    const { priced, policy } = await this.pricedCart(rawItems);
    const typed = (Array.isArray(rawTyped) ? rawTyped : [])
      .filter((code): code is string => typeof code === 'string')
      .map((code) => normalizeCouponCode(code))
      .filter(Boolean)
      .slice(0, 5);
    await this.ensureMemberCode(userId);
    const coupons = await this.usable(userId, typed);
    const balances = await this.balances(userId);
    const rank = rankBenefitFor(balances.lifetime);
    const terms = await voucherTermsFor(coupons);
    // What the code's own scope adds up to: shop products inside its SKU limits, at the price charged (as the rules).
    const scopedSubtotal = (coupon: CouponModel) =>
      priced
        .filter(
          (line) =>
            !line.partnerId &&
            (!coupon.eligibleSkus?.length || coupon.eligibleSkus.includes(line.sku ?? '')) &&
            !coupon.excludedSkus?.includes(line.sku ?? ''),
        )
        .reduce((sum, line) => sum + line.salePrice * line.quantity, 0);
    // Shop products in the cart whose price data the profit guard cannot use yet (no approved price or no cost): every
    // code is refused for such a cart, so the reason names them.
    const unpricedIds = priced
      .filter((line) => !line.partnerId && (line.priceApproved === false || !(line.costVnd && line.costVnd > 0)))
      .map((line) => line.productId)
      .filter((id): id is number => !!id);
    const unpricedNames = unpricedIds.length
      ? (await ProductModel.findAll({ where: { id: unpricedIds }, attributes: ['name'] })).map((product) => product.name)
      : [];
    const MISSING = BENEFIT_MESSAGES.MISSING_DATA;
    // The specific reason a code does not apply, in the customer's words, with what would make it apply.
    const explain = (coupon: CouponModel, refusal: string | null, fallback: string) => {
      if ((refusal === 'MISSING_DATA' || fallback === MISSING) && unpricedNames.length)
        return `${unpricedNames.join(', ')} chưa được shop cập nhật đủ thông tin giá nên tạm chưa dùng mã được cho giỏ này. Bỏ sản phẩm này ra khỏi giỏ để dùng mã cho các sản phẩm còn lại, hoặc nhắn shop để được hỗ trợ.`;
      const subtotal = scopedSubtotal(coupon);
      if (refusal === 'MINIMUM_ORDER' || (coupon.minOrderVnd > 0 && subtotal < coupon.minOrderVnd)) {
        const scoped = !!(coupon.eligibleSkus?.length || coupon.excludedSkus?.length);
        return `Mua thêm ${formatVND(Math.max(0, coupon.minOrderVnd - subtotal))} ${scoped ? 'sản phẩm thuộc phạm vi áp dụng' : 'sản phẩm của shop'} để dùng mã (đơn tối thiểu ${formatVND(coupon.minOrderVnd)}).`;
      }
      if (refusal === 'CART_TYPE')
        return coupon.cartType === 'single'
          ? 'Mã chỉ áp dụng khi giỏ có đúng 1 loại sản phẩm được áp dụng.'
          : 'Mã chỉ áp dụng khi giỏ có từ 2 loại sản phẩm được áp dụng khác nhau trở lên.';
      if (refusal === 'SKU_INELIGIBLE' && (coupon.eligibleSkus?.length || coupon.excludedSkus?.length))
        return 'Giỏ hàng chưa có sản phẩm nào thuộc phạm vi áp dụng của mã. Xem thể lệ để biết sản phẩm được áp dụng.';
      return fallback;
    };
    const options = coupons.map((coupon) => {
      const freeship = coupon.benefitType === 'freeship';
      let discountVnd = 0,
        rankDiscountVnd = 0,
        reason: string | null = null,
        reasonCode: string | null = null,
        rankReason: string | null = null,
        status: string | null = null;
      try {
        if (!tierAtLeast(balances.tier.name, coupon.minTier))
          throw HttpError.conflict(
            `Mã dành cho hạng ${TIER_NAMES[coupon.minTier!] ?? coupon.minTier} trở lên (hạng của bạn: ${TIER_NAMES[balances.tier.name] ?? balances.tier.name}).`,
            'VOUCHER_TIER',
          );
        const result = this.evaluateCode(coupon, priced, rank, shippingFeeVnd, userId, policy);
        const refusal = freeship ? result.freeshipRefusal : result.voucherRefusal;
        if (refusal) {
          reason = explain(coupon, refusal, BENEFIT_MESSAGES[refusal]);
          reasonCode = refusal;
          status = 'VOUCHER_INVALID';
        } else {
          discountVnd = freeship ? result.shippingDiscountVnd : result.voucherDiscountVnd;
          rankDiscountVnd = result.rankDiscountVnd;
          status = freeship ? null : (result.evaluation?.status ?? 'VOUCHER_ONLY_VALID');
          if (rank && !freeship && result.rankRefusal) rankReason = RANK_REFUSAL_MESSAGE;
        }
      } catch (error) {
        const code = (error as HttpError).code;
        reasonCode = code ?? (error as Error).message;
        reason =
          (code && CUSTOMER_REASONS[code]) ||
          (code === 'VOUCHER_TIER' ? (error as Error).message : explain(coupon, null, (error as Error).message));
        status = freeship ? null : 'VOUCHER_INVALID';
      }
      return {
        code: coupon.code,
        title: coupon.title,
        benefitType: coupon.benefitType,
        source: coupon.source,
        discountPercent: coupon.discountPercent,
        fixedAmountVnd: coupon.fixedAmountVnd || null,
        maxDiscountVnd: coupon.maxDiscountVnd ?? null,
        maxShippingVnd: coupon.maxShippingVnd ?? null,
        minOrderVnd: coupon.minOrderVnd,
        expiresAt: coupon.expirationDate,
        status,
        discountVnd,
        rankDiscountVnd,
        rankReason,
        eligible: !reason && discountVnd + rankDiscountVnd > 0,
        reason: reason ?? (discountVnd + rankDiscountVnd > 0 ? null : 'Mã chưa giảm được gì cho giỏ hàng hiện tại.'),
        // Which line of the code's terms the cart fails (the picker highlights it), or null.
        reasonTerm: reason ? reasonTerm(reasonCode, reason) : null,
        terms: terms.get(coupon.id)!,
      };
    });
    const best = options
      .filter((option) => option.eligible && option.benefitType !== 'freeship')
      .sort(
        (a, b) =>
          b.discountVnd + b.rankDiscountVnd - (a.discountVnd + a.rankDiscountVnd) ||
          Number(a.source === 'loyalty') - Number(b.source === 'loyalty') ||
          new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime(),
      )[0] ?? null;
    const bestFreeship =
      options
        .filter((option) => option.eligible && option.benefitType === 'freeship')
        .sort((a, b) => b.discountVnd - a.discountVnd)[0] ?? null;
    return {
      ruleVersion: VOUCHER_RULE_VERSION,
      rank: rank ? { code: rank.code, tier: rank.tier, bps: rank.bps, capVnd: rank.capVnd } : null,
      options,
      best,
      bestFreeship,
    };
  }

  // Add-on suggestions: in-stock shop products that let a voucher the customer owns save more, only when the larger
  // basket passes the same profit checks on its own standard profit and leaves the shop at least the profit of the
  // current cart with its best option (BR-014). Never adds anything to the cart.
  async suggestAddOns(userId: number, rawItems: unknown) {
    const { lines, products, priced, policy } = await this.pricedCart(rawItems);
    const shopLines = priced.filter((line) => !line.partnerId);
    if (!shopLines.length || lines.some((line) => line.status !== 'OK')) return { suggestions: [] };
    const coupons = (await this.usable(userId)).filter(
      (coupon) => coupon.benefitType !== 'freeship' && !approvedVoucher(coupon),
    );
    if (!coupons.length) return { suggestions: [] };
    const rank = await this.rank(userId);
    const vouchers = coupons.map((coupon) => couponVoucher(coupon));
    const bestOn = (cart: PricedLine[]) => rankOptions({ lines: toStackLines(cart), vouchers, rank, policy })[0] ?? null;
    const saving = (option: ReturnType<typeof bestOn>) =>
      option ? option.evaluation.primaryDiscountVnd + option.evaluation.rankDiscountVnd : 0;
    const current = bestOn(shopLines);
    const currentSaving = saving(current);
    // The profit of the cart as it is: with its best option, or at the list price when no code applies.
    const originalProfit = current
      ? appliedProfitVnd(current.evaluation)
      : evaluateStack({
          lines: toStackLines(shopLines),
          voucher: { code: '', kind: 'FIXED', amountVnd: 0 },
          rank: null,
          policy,
        }).plainProfitVnd;
    const inCart = new Set(shopLines.map((line) => line.productId));
    const cartProducts = [...inCart].map((id) => products.get(id as number)).filter(Boolean) as ProductModel[];
    const brands = new Set(cartProducts.map((product) => product.brandName));
    const candidates = (
      await ProductModel.findAll({
        where: { id: { [Op.notIn]: [...inCart] }, partnerId: null, stock: { [Op.gt]: 0 }, importPrice: { [Op.gt]: 0 } },
        order: [
          ['sold', 'DESC'],
          ['id', 'ASC'],
        ],
        limit: 200,
      })
    ).filter(isSellable);
    const pricing = await this.cart.resolveLines(
      candidates.map((product) => ({ productId: product.id, quantity: 1 })),
    );
    const candidatePricing = (await this.pricing.context(candidates)).pricing;
    const regularNow = shopLines.reduce((sum, item) => sum + item.salePrice * item.quantity, 0);
    const suggestions = [];
    for (const line of pricing.lines) {
      if (line.status !== 'OK' || !line.product) continue;
      const product = pricing.products.get(line.productId)!;
      const addOn: PricedLine = {
        productId: product.id,
        sku: product.sku,
        listPrice: product.price,
        salePrice: line.product.salePrice,
        managedSale: line.product.managedSale,
        quantity: 1,
        costVnd: candidatePricing.get(product.id)!.costVnd,
        priceApproved: candidatePricing.get(product.id)!.priceApproved,
      };
      const unlocked = bestOn([...shopLines, addOn]);
      if (!unlocked) continue;
      const unlockedSaving = saving(unlocked);
      // A voucher the current cart could not use, or one that now saves more than before.
      const unlocks = unlocked.voucher.code !== current?.voucher.code || unlockedSaving > currentSaving;
      if (!unlocks || !upsellAllowed(originalProfit, unlocked.evaluation)) continue;
      const coupon = coupons.find((item) => item.code === unlocked.voucher.code)!;
      const compatible = brands.has(product.brandName);
      suggestions.push({
        product: {
          id: product.id,
          name: product.name,
          imageUrl: product.imageUrl,
          priceVnd: addOn.salePrice,
          brandName: product.brandName,
          scale: product.scale ?? null,
        },
        compatible: !!compatible,
        currentVoucher: current ? { code: current.voucher.code, discountVnd: currentSaving } : null,
        unlockedVoucher: {
          code: coupon.code,
          title: coupon.title,
          discountPercent: coupon.discountPercent,
          maxDiscountVnd: coupon.maxDiscountVnd ?? null,
          discountVnd: unlockedSaving,
          rankDiscountVnd: unlocked.evaluation.rankDiscountVnd,
        },
        currentCartPayableVnd: regularNow - currentSaving,
        newCartPayableVnd: regularNow + addOn.salePrice - unlockedSaving,
        additionalPaymentVnd: addOn.salePrice - (unlockedSaving - currentSaving),
        extraDiscountVnd: unlockedSaving - currentSaving,
        incrementalProfitVnd: appliedProfitVnd(unlocked.evaluation) - originalProfit,
      });
    }
    // Ranking: compatible first, then extra shop profit, then the smallest extra spend.
    suggestions.sort(
      (a, b) =>
        Number(b.compatible) - Number(a.compatible) ||
        b.incrementalProfitVnd - a.incrementalProfitVnd ||
        a.additionalPaymentVnd - b.additionalPaymentVnd,
    );
    return { suggestions: suggestions.slice(0, 3) };
  }

  // Reminders 72 h and 24 h before an owned voucher expires (website + email), once each; never for used codes.
  async runExpiryReminders(now = new Date()) {
    const horizon = new Date(now.getTime() + REMINDER_HOURS[0] * 3600_000);
    const rows = await CouponModel.findAll({
      where: {
        ownerUserId: { [Op.ne]: null },
        isActive: true,
        usedAt: null,
        reservedOrderId: null,
        expirationDate: { [Op.gt]: now, [Op.lte]: horizon },
      },
      limit: 500,
      order: [['id', 'ASC']],
    });
    const notices = new NotificationDispatchService();
    let created = 0;
    for (const candidate of rows) {
      await DatabaseProvider.getInstance().transaction(async (transaction) => {
        const coupon = await CouponModel.findByPk(candidate.id, { transaction, lock: transaction.LOCK.UPDATE });
        if (!coupon || coupon.usedAt || coupon.reservedOrderId || (coupon.usageLimit && coupon.usageCount >= coupon.usageLimit)) return;
        const hoursLeft = (new Date(coupon.expirationDate).getTime() - now.getTime()) / 3600_000;
        const due = REMINDER_HOURS.filter((hours) => hoursLeft <= hours && !(coupon.remindersSent || []).includes(hours));
        if (!due.length) return;
        const user = await UserModel.findByPk(coupon.ownerUserId!, { transaction });
        if (!user?.isActive) return;
        const hours = Math.min(...due);
        const description = coupon.maxDiscountVnd
          ? `Giảm ${coupon.discountPercent}%, tối đa ${formatVND(coupon.maxDiscountVnd)}`
          : coupon.fixedAmountVnd
            ? `Giảm ${formatVND(coupon.fixedAmountVnd)}`
            : `Giảm ${coupon.discountPercent}%`;
        const expireAt = new Date(coupon.expirationDate).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
        await notices.notifyCustomer(
          {
            userId: user.id,
            kind: 'voucher_expiring',
            entityId: coupon.id,
            dedupeKey: `voucher-expiry:${coupon.id}:${hours}`,
            details: { code: coupon.code, description, expiresAt: new Date(coupon.expirationDate).toISOString(), hours },
            email: emailVoucherExpiring(`${user.lastName} ${user.firstName}`.trim(), coupon.code, description, expireAt),
          },
          transaction,
        );
        // Both thresholds are settled once the nearer one is sent (a 24 h reminder replaces a missed 72 h one).
        await coupon.update({ remindersSent: [...new Set([...(coupon.remindersSent || []), ...due])] }, { transaction });
        created++;
      });
    }
    if (created) notices.dispatchSoon();
    return created;
  }

  // Admin calculator: every number the rules use for one product. Under v6.2 the list price is the test assumption
  // R = ROUND(S / 0.9) (never a published price by itself), the standard profit L10 includes the point reserve, and each
  // percentage is checked alone (≥ 80% of L10, 50,000 VND, 5%) and with each rank benefit (≥ 75%).
  async calculate(data: Record<string, unknown>) {
    const whole = (value: unknown, field: string, min = 0) => {
      if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > 2_000_000_000)
        throw HttpError.badRequest(`Provide ${field} as whole VND.`);
      return value;
    };
    const result: Record<string, unknown> = { ruleVersion: VOUCHER_RULE_VERSION };
    if (data.buybackVnd !== undefined)
      result.resaleCandidates = resaleCandidates(whole(data.buybackVnd, 'the buyback price', 1));
    if (data.targetMemberVnd !== undefined) {
      const targetMemberVnd = whole(data.targetMemberVnd, 'the target member price', 1);
      const listPriceVnd = listPriceForMemberPrice(targetMemberVnd);
      result.memberPrice = {
        targetMemberVnd,
        listPriceVnd,
        memberPriceVnd: memberPrice(listPriceVnd),
        percent: STANDARD_MEMBER_PERCENT,
      };
      if (data.costVnd !== undefined)
        result.limits = voucherLimitsV62(
          listPriceVnd,
          whole(data.costVnd, 'the cost', 1),
          (await this.policies.voucherPolicy()).policy,
        );
    }
    if (data.listPriceVnd !== undefined) {
      const listPriceVnd = whole(data.listPriceVnd, 'the list price', 1);
      result.fromList = { listPriceVnd, memberPriceVnd: memberPrice(listPriceVnd) };
    }
    return result;
  }

  // Simulates a voucher on every shop-owned product in stock as a single-product cart, alone and with the highest rank
  // benefit (Diamond), under the checkout rules v6.2.
  // Takes the coupon's ID or its code, since admins know codes like SALE10 rather than row IDs.
  async simulate(couponIdOrCode: number | string) {
    const coupon =
      typeof couponIdOrCode === 'number'
        ? await CouponModel.findByPk(couponIdOrCode)
        : await CouponModel.findOne({ where: { code: couponIdOrCode.trim().toUpperCase() } });
    if (!coupon) throw HttpError.badRequest('No promo code has this code or ID.');
    const voucher = { ...couponVoucher(coupon), minimumOrderVnd: 0 };
    const diamond = RANK_BENEFITS[RANK_BENEFITS.length - 1];
    const products = (
      await ProductModel.findAll({
        where: { partnerId: null, stock: { [Op.gt]: 0 } },
        limit: 2000,
        order: [['id', 'ASC']],
      })
    ).filter(isSellable);
    const { lines } = await this.cart.resolveLines(
      products.map((product) => ({ productId: product.id, quantity: 1 })),
    );
    const byId = new Map(products.map((product) => [product.id, product]));
    const { policy, pricing } = await this.pricing.context(products);
    let eligible = 0,
      stacking = 0,
      discountTotal = 0,
      profitTotal = 0,
      baselineTotal = 0,
      betterThanStandard = 0;
    const refusals: Record<string, number> = {};
    const samples: Record<string, unknown>[] = [];
    for (const line of lines) {
      if (line.status !== 'OK' || !line.product) continue;
      const product = byId.get(line.productId)!;
      const stackLines = toStackLines([
        {
          productId: product.id,
          sku: product.sku,
          listPrice: product.price,
          salePrice: line.product.salePrice,
          managedSale: line.product.managedSale,
          quantity: 1,
          costVnd: pricing.get(product.id)!.costVnd,
          priceApproved: pricing.get(product.id)!.priceApproved,
        },
      ]);
      const evaluation = evaluateStack({ lines: stackLines, voucher, rank: diamond, policy });
      const standard = evaluateStack({ lines: stackLines, voucher: MEMBER10_VOUCHER, rank: null, policy });
      if (evaluation.status === 'VOUCHER_INVALID') {
        refusals[evaluation.reason!] = (refusals[evaluation.reason!] || 0) + 1;
        continue;
      }
      eligible++;
      if (evaluation.status === 'STACK_VALID') stacking++;
      discountTotal += evaluation.primaryDiscountVnd;
      profitTotal += evaluation.plainProfitVnd;
      baselineTotal += evaluation.standardProfitVnd;
      if (evaluation.payableVnd + evaluation.rankDiscountVnd < standard.payableVnd) betterThanStandard++;
      if (samples.length < 10)
        samples.push({
          sku: product.sku,
          name: product.name,
          priceVnd: line.product.salePrice,
          costVnd: pricing.get(product.id)!.costVnd,
          discountVnd: evaluation.primaryDiscountVnd,
          profitVnd: evaluation.plainProfitVnd,
          lossBasisPoints:
            evaluation.standardProfitVnd > 0
              ? Math.max(
                  0,
                  Math.round(
                    ((evaluation.standardProfitVnd - evaluation.plainProfitVnd) * 10_000) / evaluation.standardProfitVnd,
                  ),
                )
              : 10_000,
          stacksWithDiamond: evaluation.status === 'STACK_VALID',
        });
    }
    const evaluated = eligible + Object.values(refusals).reduce((sum, value) => sum + value, 0);
    return {
      ruleVersion: VOUCHER_RULE_VERSION,
      coupon: {
        id: coupon.id,
        code: coupon.code,
        discountPercent: coupon.discountPercent,
        maxDiscountVnd: coupon.maxDiscountVnd ?? null,
      },
      evaluated,
      eligible,
      ineligible: evaluated - eligible,
      stackingWithDiamond: stacking,
      refusals,
      averageDiscountVnd: eligible ? Math.round(discountTotal / eligible) : 0,
      totalDiscountIfEachSoldOnceVnd: discountTotal,
      profitAfterDiscountVnd: profitTotal,
      profitLossBasisPoints: baselineTotal > 0 ? Math.round(((baselineTotal - profitTotal) * 10_000) / baselineTotal) : 0,
      betterThanStandardCount: betterThanStandard,
      budgetVnd: coupon.budgetVnd ?? null,
      // Do not offer a high voucher catalog-wide when most products cannot meet its conditions.
      recommendCatalogWide: evaluated > 0 && eligible * 2 >= evaluated,
      samples,
    };
  }
}

const MEMBER10_VOUCHER: MainVoucher = { code: 'MEMBER10', kind: 'PERCENT', bps: 1000 };

// The safe range of a percentage voucher on one product at list price R and cost C (v6.2): the standard profit, the
// least the customer may pay so the voucher passes alone, and every 8–25% rate alone and with each rank benefit.
export const voucherLimitsV62 = (listPriceVnd: number, costVnd: number, policy: ProfitPolicy = DEFAULT_PROFIT_POLICY) => {
  const lines: StackLine[] = [{ sku: 'CALC', quantity: 1, listPriceVnd, unitCostVnd: costVnd, shopOwned: true }];
  const atDiscount = (discountVnd: number) =>
    evaluateStack({ lines, voucher: { code: 'CALC', kind: 'FIXED', amountVnd: discountVnd }, rank: null, policy });
  const base = atDiscount(0);
  // The largest fixed discount that still passes alone (profit falls as the discount grows, so a binary search works).
  let low = 0,
    high = listPriceVnd;
  if (atDiscount(0).status === 'VOUCHER_INVALID') high = -1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (atDiscount(middle).status === 'VOUCHER_INVALID') high = middle - 1;
    else low = middle;
  }
  const maximumSafeDiscountVnd = Math.max(0, high);
  const percents = Array.from(
    { length: VOUCHER_MAX_PERCENT - VOUCHER_MIN_PERCENT + 1 },
    (_, index) => VOUCHER_MIN_PERCENT + index,
  );
  return {
    ruleVersion: VOUCHER_RULE_VERSION,
    listPriceVnd,
    memberPriceVnd: memberPrice(listPriceVnd),
    baselineProfitVnd: base.standardProfitVnd,
    minimumProfitVnd: Math.max(Math.ceil((base.standardProfitVnd * policy.keepPlainBps) / 10_000), policy.minimumProfitVnd),
    minimumPaymentVnd: high < 0 ? listPriceVnd : listPriceVnd - maximumSafeDiscountVnd,
    maximumSafeDiscountVnd,
    maximumSafeBasisPoints: listPriceVnd > 0 ? Math.floor((maximumSafeDiscountVnd * 10_000) / listPriceVnd) : 0,
    percents: percents.map((percent) => {
      const voucher: MainVoucher = { code: 'CALC', kind: 'PERCENT', bps: percent * 100 };
      const alone = evaluateStack({ lines, voucher, rank: null, policy });
      return {
        percent,
        discountVnd: alone.primaryDiscountVnd || Math.round((listPriceVnd * percent) / 100),
        profitVnd: alone.plainProfitVnd,
        allowed: alone.status !== 'VOUCHER_INVALID',
        // The ranks whose benefit may be added on top of this rate.
        stacksWith: RANK_BENEFITS.filter(
          (rank) => evaluateStack({ lines, voucher, rank, policy }).status === 'STACK_VALID',
        ).map((rank) => rank.tier),
      };
    }),
  };
};
