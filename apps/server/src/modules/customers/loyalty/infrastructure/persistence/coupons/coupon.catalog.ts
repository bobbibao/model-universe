import { isDeepStrictEqual } from 'node:util';
import { VOUCHER_RULE_VERSION } from '@mu/domain';
import { Injectable } from '@nestjs/common';
import { Op, QueryTypes, UniqueConstraintError, type WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IPage } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { containsPattern } from '#database/folded-search.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  ICouponCatalog,
  ICouponSearch,
  IExpiringVoucher,
} from '../../../application/coupons/coupon-catalog.interface.js';
import type { ICouponRecord, ICouponTerms } from '../../../domain/coupons/coupon-terms.policy.js';
import { type IMemberCode, memberCodeOf } from '../../../domain/coupons/member-code.js';
import { CouponModel } from './coupon.model.js';

const toColumns = ({
  startsAt,
  expiresAt,
  isClaimRequired,
  isProfitGuarded,
  eligibleSkus,
  excludedSkus,
  ...same
}: ICouponTerms) => ({
  ...same,
  startDate: startsAt,
  expirationDate: expiresAt,
  requiresClaim: isClaimRequired,
  profitGuard: isProfitGuarded,
  eligibleSkus: eligibleSkus && [...eligibleSkus],
  excludedSkus: excludedSkus && [...excludedSkus],
});

const toRecord = (row: CouponModel): ICouponRecord => ({
  id: row.id as number,
  code: row.code,
  title: row.title,
  description: row.description,
  kind: row.kind,
  source: row.source,
  ownerUserId: row.ownerUserId,
  isActive: row.isActive,
  startsAt: row.startDate,
  expiresAt: row.expirationDate,
  benefitType: row.benefitType,
  discountPercent: row.discountPercent,
  fixedAmountVnd: row.fixedAmountVnd,
  maxDiscountVnd: row.maxDiscountVnd,
  maxShippingVnd: row.maxShippingVnd,
  minOrderVnd: row.minOrderVnd,
  cartType: row.cartType,
  eligibleSkus: row.eligibleSkus,
  excludedSkus: row.excludedSkus,
  minTier: row.minTier,
  isClaimRequired: row.requiresClaim,
  claimLimit: row.claimLimit,
  claimedCount: row.claimedCount,
  isPublic: row.isPublic,
  isProfitGuarded: row.profitGuard,
  usageLimit: row.usageLimit,
  usageCount: row.usageCount,
  budgetVnd: row.budgetVnd,
  budgetUsedVnd: row.budgetUsedVnd,
  usedAt: row.usedAt,
  createdAt: row.createdAt as Date,
});

const toMemberColumns = ({ expiresAt, isProfitGuarded, eligibleSkus, excludedSkus, ...same }: IMemberCode) => ({
  ...same,
  expirationDate: expiresAt,
  profitGuard: isProfitGuarded,
  eligibleSkus: eligibleSkus && [...eligibleSkus],
  excludedSkus: excludedSkus && [...excludedSkus],
  usageLimit: null,
  isActive: true,
});

const pick = (row: CouponModel, columns: object): object =>
  Object.fromEntries(Object.keys(columns).map((key) => [key, row.get(key) ?? null]));

const inState = (status: ICouponSearch['status'], now: Date): WhereOptions => {
  if (status === 'active') return { isActive: true, startDate: { [Op.lte]: now }, expirationDate: { [Op.gte]: now } };
  if (status === 'expired') return { expirationDate: { [Op.lt]: now } };
  return status === 'inactive' ? { isActive: false } : {};
};

const COLUMNS = { startsAt: 'startDate', expiresAt: 'expirationDate' } as const;

const refuseTakenCode = (error: unknown): never => {
  if (error instanceof UniqueConstraintError)
    throw new ConflictError('Another coupon has this code.', { reason: 'COUPON_CODE_TAKEN' });
  throw error;
};

@Injectable()
export class CouponCatalog implements ICouponCatalog {
  constructor(private readonly sequelize: Sequelize) {}

  async search(asked: ICouponSearch): Promise<IPage<ICouponRecord>> {
    const { status, benefitType, isForEverybody, sort, direction, page, perPage } = asked;
    const text = asked.search.trim();
    const pattern = { [Op.iLike]: containsPattern(text) };
    const column = sort === 'startsAt' || sort === 'expiresAt' ? COLUMNS[sort] : sort;
    const { rows, count: total } = await CouponModel.findAndCountAll({
      where: {
        [Op.and]: [
          inState(status, new Date()),
          text ? { [Op.or]: [{ code: pattern }, { title: pattern }] } : {},
          benefitType ? { benefitType } : {},
          isForEverybody === null ? {} : { ownerUserId: { [isForEverybody ? Op.is : Op.not]: null } },
        ],
      },
      order: [
        [column, direction],
        ['id', direction],
      ],
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    return { items: rows.map(toRecord), page, perPage, total };
  }

  async lock(id: number, transaction: ITransaction): Promise<ICouponRecord | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await CouponModel.findByPk(id, { transaction: inTransaction, lock: inTransaction.LOCK.UPDATE });
    return row && toRecord(row);
  }

  async add(terms: ICouponTerms, transaction: ITransaction): Promise<ICouponRecord> {
    const row = await CouponModel.create(
      { ...toColumns(terms), source: 'admin' },
      { transaction: toSequelizeTransaction(transaction) },
    ).catch(refuseTakenCode);
    return toRecord(row);
  }

  async change(id: number, terms: ICouponTerms, transaction: ITransaction): Promise<ICouponRecord> {
    const [, [row]] = await CouponModel.update(toColumns(terms), {
      where: { id },
      returning: true,
      transaction: toSequelizeTransaction(transaction),
    }).catch(refuseTakenCode);
    if (!row) throw new NotFoundError('The code was not found.');
    return toRecord(row);
  }

  async remove(id: number, transaction: ITransaction): Promise<void> {
    await CouponModel.destroy({ where: { id }, transaction: toSequelizeTransaction(transaction) });
  }

  async hasIssuedFrom(templateId: number, transaction: ITransaction): Promise<boolean> {
    return (await CouponModel.count({ where: { templateId }, transaction: toSequelizeTransaction(transaction) })) > 0;
  }

  async addMissing(terms: ICouponTerms, replaced: readonly string[]): Promise<void> {
    await this.sequelize.transaction(async (transaction) => {
      const [row] = await CouponModel.bulkCreate([{ ...toColumns(terms), source: 'admin' }], {
        ignoreDuplicates: true,
        returning: true,
        transaction,
      });
      // Without an id the shop had the code already.
      if (row?.id && replaced.length > 0)
        await CouponModel.update({ isActive: false }, { where: { code: [...replaced], isActive: true }, transaction });
    });
  }

  async findMemberTemplate(now: Date): Promise<ICouponRecord | null> {
    const row = await CouponModel.findOne({
      where: { [Op.and]: [{ kind: 'member_template' }, inState('active', now)] },
      order: [['id', 'DESC']],
    });
    return row && toRecord(row);
  }

  async saveMemberCode(userId: number, terms: IMemberCode): Promise<void> {
    const code = memberCodeOf(userId);
    const columns = toMemberColumns(terms);
    const current = await CouponModel.findOne({ where: { code } });
    if (current && isDeepStrictEqual(pick(current, columns), columns)) return;
    await this.sequelize.transaction(async (transaction) => {
      await CouponModel.bulkCreate(
        [
          {
            ...columns,
            code,
            startDate: new Date(),
            source: 'member',
            kind: 'member',
            ownerUserId: userId,
            policySnapshot: { ruleVersion: VOUCHER_RULE_VERSION, templateId: terms.templateId },
          },
        ],
        {
          conflictAttributes: ['code'],
          updateOnDuplicate: [...(Object.keys(columns) as (keyof typeof columns)[]), 'updatedAt'],
          transaction,
        },
      );
      await CouponModel.update(
        { isActive: false },
        { where: { ownerUserId: userId, kind: 'member', code: { [Op.ne]: code }, isActive: true }, transaction },
      );
    });
  }

  async stopMemberCode(userId: number): Promise<void> {
    await CouponModel.update({ isActive: false }, { where: { code: memberCodeOf(userId), isActive: true } });
  }

  takeExpiring(now: Date, limit: number, transaction: ITransaction): Promise<IExpiringVoucher[]> {
    return this.sequelize.query<IExpiringVoucher>(
      `WITH due AS (
         SELECT id, CASE WHEN expiration_date <= :now::timestamptz + interval '24 hours' THEN 24 ELSE 72 END AS hours
           FROM loyalty.coupon
          WHERE owner_user_id IS NOT NULL AND is_active AND used_at IS NULL
            AND reserved_order_id IS NULL AND reserved_hold_id IS NULL
            AND (usage_limit IS NULL OR usage_count < usage_limit)
            AND expiration_date > :now AND expiration_date <= :now::timestamptz + interval '72 hours'
            AND NOT COALESCE(reminders_sent, '[]') @>
                    CASE WHEN expiration_date <= :now::timestamptz + interval '24 hours' THEN '24' ELSE '72' END::jsonb
          ORDER BY id LIMIT :limit FOR UPDATE SKIP LOCKED)
       UPDATE loyalty.coupon SET reminders_sent = CASE due.hours WHEN 24 THEN '[72, 24]' ELSE '[72]' END::jsonb
         FROM due WHERE coupon.id = due.id
       RETURNING coupon.id AS "couponId", owner_user_id AS "userId", code, due.hours, expiration_date AS "expiresAt",
                 discount_percent AS "discountPercent", fixed_amount_vnd AS "fixedAmountVnd",
                 max_discount_vnd AS "maxDiscountVnd", max_shipping_vnd AS "maxShippingVnd"`,
      { replacements: { now, limit }, type: QueryTypes.SELECT, transaction: toSequelizeTransaction(transaction) },
    );
  }

  async extend(
    codes: readonly string[],
    { endingBefore, until }: { readonly endingBefore: Date; readonly until: Date },
  ): Promise<void> {
    await CouponModel.update(
      { expirationDate: until },
      { where: { code: [...codes], isActive: true, expirationDate: { [Op.lt]: endingBefore } } },
    );
  }
}
