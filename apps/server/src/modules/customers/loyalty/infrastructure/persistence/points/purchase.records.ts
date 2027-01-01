import { equivalentReferences } from '@mu/domain';
import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { type IClaim, websiteOrderIds } from '../../../domain/rewards/claim.entity.js';
import { PoliciesFacade } from '../../../../../operations/policies/index.js';
import type {
  IHeldPurchase,
  IPointsPolicyRecord,
  IPurchaseRecords,
  IRecordedPurchase,
} from '../../../application/points/purchase-records.interface.js';
import type { IPurchase, IUnrewardedPurchase } from '../../../domain/points/order-points.policy.js';

const DELIVERED_AT = 'coalesce(purchase.delivered_at, purchase.updated_at)';
const IS_COMPLETED = `(purchase.status = 'DELIVERED' AND purchase.payment_status = 'PAID')`;
const HAS_NO_POINTS = `NOT EXISTS (SELECT 1 FROM loyalty.loyalty_ledger entry
  WHERE entry.source_reference = 'order:' || purchase.id)`;
const PAID = 'greatest(purchase.subtotal_vnd - purchase.discount_vnd, 0)';
const IS_DISPUTED = `EXISTS (SELECT 1 FROM returns.return_request request
  WHERE request.order_id = purchase.id AND request.status <> 'REJECTED'
    AND ((request.status = 'REQUESTED' AND request.resolution_status IS NULL)
      OR request.resolution_status IN ('pending', 'offered', 'accepted', 'rejected')))`;

/**
 * Reads orders, transfers, shipments, refunds and returns without modifying them. Orders will call loyalty at checkout,
 * so loyalty cannot call orders.
 */
@Injectable()
export class PurchaseRecords implements IPurchaseRecords {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly policies: PoliciesFacade,
  ) {}

  async findPointsPolicy(transaction?: ITransaction): Promise<IPointsPolicyRecord | null> {
    const policy = await this.policies.findLatest('loyalty', transaction);
    const firstApprovedAt = policy && (await this.policies.firstApprovedAt('loyalty', transaction));
    return firstApprovedAt && { ...policy, firstApprovedAt };
  }

  async recordedPurchases(claims: readonly IClaim[], transaction?: ITransaction): Promise<IRecordedPurchase[]> {
    // Older claims and staff verification have a single reference whose type is unknown.
    const inputs = claims.map(
      ({ id, orderCode, transactionReference, transferCode, trackingCode, verifiedReference }) => {
        const generic = [
          transactionReference.startsWith('FILE:') ? null : transactionReference,
          verifiedReference,
        ].filter((code): code is string => Boolean(code) && code !== transferCode && code !== trackingCode);
        return {
          id,
          orders: websiteOrderIds(orderCode ? [...generic, orderCode] : generic),
          transfers: (transferCode ? [...generic, transferCode] : generic).flatMap(equivalentReferences),
          shipments: trackingCode ? [...generic, trackingCode] : generic,
        };
      },
    );
    if (!inputs.length) return [];
    return this.select<IRecordedPurchase>(
      `WITH claims AS (
         SELECT * FROM jsonb_to_recordset(CAST(:inputs AS jsonb))
           AS c(id integer,orders integer[],transfers text[],shipments text[])
       )
       SELECT c.id AS "claimId", o.id AS "orderId"
         FROM claims c JOIN orders."order" o ON o.id = ANY(c.orders)
       UNION
       SELECT c.id, p.order_id FROM claims c
         JOIN payments.recorded_transfer p ON upper(p.external_reference) = ANY(c.transfers)
       UNION
       SELECT c.id, s.order_id FROM claims c
         JOIN shipping.order_shipment s ON upper(s.tracking_number) = ANY(c.shipments)
           OR upper(s.carrier_code) = ANY(c.shipments)`,
      { inputs: JSON.stringify(inputs) },
      transaction,
    );
  }

  async findPurchase(orderId: number, transaction: ITransaction): Promise<IPurchase | null> {
    const [purchase] = await this.select<IPurchase>(
      `SELECT purchase.id AS "orderId", purchase.user_id AS "customerUserId", ${IS_COMPLETED} AS "isCompleted",
              ${DELIVERED_AT} AS "deliveredAt", purchase.subtotal_vnd AS "subtotalVnd",
              purchase.discount_vnd AS "discountVnd", ${IS_DISPUTED} AS "isDisputed",
              (SELECT coalesce(sum(refund.merchandise_vnd), 0)::float8 FROM payments.order_refund refund
                WHERE refund.order_id = purchase.id) AS "refundedVnd"
         FROM orders."order" purchase WHERE purchase.id = :orderId AND purchase.user_id IS NOT NULL`,
      { orderId },
      transaction,
    );
    return purchase ?? null;
  }

  async listWithoutPoints(deliveredFrom: Date, deliveredUntil: Date, limit: number): Promise<number[]> {
    const rows = await this.select<{ id: number }>(
      `SELECT purchase.id FROM orders."order" purchase
        WHERE ${IS_COMPLETED} AND purchase.user_id IS NOT NULL
          AND ${DELIVERED_AT} BETWEEN :deliveredFrom AND :deliveredUntil
          AND ${HAS_NO_POINTS}
          AND NOT ${IS_DISPUTED}
        ORDER BY ${DELIVERED_AT}, purchase.id
        LIMIT :limit`,
      { deliveredFrom, deliveredUntil, limit },
    );
    return rows.map(({ id }) => id);
  }

  listUnrewarded(userId: number): Promise<IUnrewardedPurchase[]> {
    return this.select<IUnrewardedPurchase>(
      `SELECT purchase.id AS "orderId", purchase.status, purchase.payment_status AS "paymentStatus",
              purchase.created_at AS "createdAt", ${DELIVERED_AT} AS "deliveredAt", ${PAID} AS "paidVnd"
         FROM orders."order" purchase
        WHERE purchase.user_id = :userId AND purchase.status <> 'CANCELLED' AND ${HAS_NO_POINTS}
        ORDER BY purchase.id DESC LIMIT 40`,
      { userId },
    );
  }

  listHeld(deliveredFrom: Date, deliveredAfter: Date, limit: number): Promise<IHeldPurchase[]> {
    return this.select<IHeldPurchase>(
      `SELECT purchase.id AS "orderId", purchase.user_id AS "customerUserId", ${DELIVERED_AT} AS "deliveredAt",
              ${PAID} AS "paidVnd"
         FROM orders."order" purchase
        WHERE ${IS_COMPLETED} AND purchase.user_id IS NOT NULL AND ${HAS_NO_POINTS}
          AND ${DELIVERED_AT} >= :deliveredFrom AND ${DELIVERED_AT} > :deliveredAfter
        ORDER BY ${DELIVERED_AT}, purchase.id LIMIT :limit`,
      { deliveredFrom, deliveredAfter, limit },
    );
  }

  private select<T extends object>(
    query: string,
    replacements: Record<string, unknown>,
    transaction?: ITransaction,
  ): Promise<T[]> {
    return this.sequelize.query<T>(query, {
      replacements,
      type: QueryTypes.SELECT,
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
  }
}
