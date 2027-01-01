import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { CouponSlot } from '../../domain/coupons/coupon.entity.js';
import type { ICouponRecord, ICouponTerms } from '../../domain/coupons/coupon-terms.policy.js';
import type { IMemberCode } from '../../domain/coupons/member-code.js';

export const COUPON_SORTS = ['id', 'code', 'discountPercent', 'usageCount', 'startsAt', 'expiresAt'] as const;

export interface ICouponSearch extends IPageRequest {
  /** Part of the code or title. */
  readonly search: string;
  /** `active`: usable now. */
  readonly status: 'active' | 'expired' | 'inactive' | null;
  readonly benefitType: CouponSlot | null;
  /** `false`: only the codes that belong to a member; `null`: both. */
  readonly isForEverybody: boolean | null;
  readonly sort: (typeof COUPON_SORTS)[number];
  readonly direction: 'asc' | 'desc';
}

/** A voucher of one member that ends soon. */
export interface IExpiringVoucher extends Pick<
  ICouponRecord,
  'code' | 'expiresAt' | 'discountPercent' | 'fixedAmountVnd' | 'maxDiscountVnd' | 'maxShippingVnd'
> {
  readonly couponId: number;
  readonly userId: number;
  readonly hours: 24 | 72;
}

/** The codes as an admin manages them. */
export interface ICouponCatalog {
  search(search: ICouponSearch): Promise<IPage<ICouponRecord>>;
  /** Nobody else uses or changes it until the transaction ends. */
  lock(id: number, transaction: ITransaction): Promise<ICouponRecord | null>;
  /** `ConflictError` when another coupon has the code. */
  add(terms: ICouponTerms, transaction: ITransaction): Promise<ICouponRecord>;
  /** The same for a changed code. */
  change(id: number, terms: ICouponTerms, transaction: ITransaction): Promise<ICouponRecord>;
  remove(id: number, transaction: ITransaction): Promise<void>;
  /** Whether members hold a code made from this template. */
  hasIssuedFrom(templateId: number, transaction: ITransaction): Promise<boolean>;
  /** Adds an offer the shop does not have and stops what it replaces; one that exists keeps its terms. */
  addMissing(terms: ICouponTerms, replaced: readonly string[]): Promise<void>;
  /** The running member offer; the newest one when there are several. */
  findMemberTemplate(now: Date): Promise<ICouponRecord | null>;
  /** The member has this code, and no older member code. Writes only what is different. */
  saveMemberCode(userId: number, terms: IMemberCode): Promise<void>;
  stopMemberCode(userId: number): Promise<void>;
  /**
   * Unused vouchers of members that end within 72 or 24 hours, each answered once per limit. The nearer limit settles
   * the other one.
   */
  takeExpiring(now: Date, limit: number, transaction: ITransaction): Promise<IExpiringVoucher[]>;
  /** Active codes among these that end too soon end later. */
  extend(codes: readonly string[], dates: { readonly endingBefore: Date; readonly until: Date }): Promise<void>;
}

export const COUPON_CATALOG = Symbol('COUPON_CATALOG');
