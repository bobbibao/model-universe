import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IPeriod } from '#common/domain/period.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IDaySpins,
  IPrizeWins,
  IWheelRepository,
} from '../../../application/points/wheel.repository.interface.js';
import type { IWheelPrize, IWheelPrizeTerms } from '../../../domain/points/wheel.policy.js';
import { WheelPrizeModel } from './wheel-prize.model.js';

const ORDER: [string, string][] = [['id', 'ASC']];
const SPINS = `loyalty.loyalty_ledger WHERE kind = 'wheel' AND created_at >= :startsAt AND created_at < :endsAt`;

const toPrize = ({ id, label, weight, prize, validDays, isActive }: WheelPrizeModel): IWheelPrize => ({
  id: id as number,
  label,
  weight,
  prize,
  validDays,
  isActive,
});

/** Reads orders for what came of the vouchers, and never writes them. */
@Injectable()
export class WheelRepository implements IWheelRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async list(transaction?: ITransaction): Promise<IWheelPrize[]> {
    const inTransaction = transaction ? toSequelizeTransaction(transaction) : null;
    return (await WheelPrizeModel.findAll({ order: ORDER, transaction: inTransaction })).map(toPrize);
  }

  async lock(transaction: ITransaction): Promise<IWheelPrize[]> {
    const inTransaction = toSequelizeTransaction(transaction);
    const lock = inTransaction.LOCK.UPDATE;
    return (await WheelPrizeModel.findAll({ order: ORDER, transaction: inTransaction, lock })).map(toPrize);
  }

  async add(terms: IWheelPrizeTerms, transaction: ITransaction): Promise<IWheelPrize> {
    return toPrize(await WheelPrizeModel.create({ ...terms }, { transaction: toSequelizeTransaction(transaction) }));
  }

  async change({ id, ...terms }: IWheelPrize, transaction: ITransaction): Promise<void> {
    await WheelPrizeModel.update(terms, { where: { id }, transaction: toSequelizeTransaction(transaction) });
  }

  async remove(id: number, transaction: ITransaction): Promise<void> {
    await WheelPrizeModel.destroy({ where: { id }, transaction: toSequelizeTransaction(transaction) });
  }

  listWins(period: IPeriod): Promise<IPrizeWins[]> {
    return this.select<IPrizeWins>(
      `WITH spin AS (
         SELECT substr(reason, strpos(reason, ': ') + 2) AS label, details->'prize'->>'kind' AS prize_kind,
                balance_delta, details->>'couponCode' AS code
           FROM ${SPINS}
       ), used AS (
         SELECT o.coupon_code AS code, sum(o.total_vnd) AS revenue_vnd,
                sum(CASE WHEN c.benefit_type = 'freeship' THEN o.shipping_discount_vnd
                         ELSE coalesce((o.benefit_snapshot->'voucher'->>'discountVnd')::bigint, 0) END) AS discount_vnd
           FROM orders."order" o
           JOIN loyalty.coupon c ON c.code = o.coupon_code
          WHERE o.status <> 'CANCELLED' AND o.coupon_code IN (SELECT code FROM spin)
          GROUP BY o.coupon_code
       )
       SELECT spin.label, spin.prize_kind AS kind, count(*)::int AS wins, sum(spin.balance_delta)::int AS points,
              count(spin.code)::int AS vouchers, count(used.code)::int AS "usedVouchers",
              coalesce(sum(used.discount_vnd), 0)::float8 AS "discountVnd",
              coalesce(sum(used.revenue_vnd), 0)::float8 AS "revenueVnd"
         FROM spin LEFT JOIN used ON used.code = spin.code
        GROUP BY spin.label, spin.prize_kind
        ORDER BY wins DESC, spin.label`,
      period,
    );
  }

  listDays(period: IPeriod): Promise<IDaySpins[]> {
    return this.select<IDaySpins>(
      `SELECT to_char(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS day, count(*)::int AS spins
         FROM ${SPINS} GROUP BY 1`,
      period,
    );
  }

  async countPlayers(period: IPeriod): Promise<number> {
    const [row] = await this.select<{ players: number }>(
      `SELECT count(DISTINCT user_id)::int AS players FROM ${SPINS}`,
      period,
    );
    return row?.players ?? 0;
  }

  private select<T extends object>(query: string, { startsAt, endsAt }: IPeriod): Promise<T[]> {
    return this.sequelize.query<T>(query, { replacements: { startsAt, endsAt }, type: QueryTypes.SELECT });
  }
}
