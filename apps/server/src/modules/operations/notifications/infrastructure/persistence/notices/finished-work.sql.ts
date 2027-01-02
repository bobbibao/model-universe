/**
 * Settles the alerts whose work is done, wherever it was done: on the page of the order, by an application, by the
 * customer who took it back. An alert that only tells something, or whose money nobody has matched yet, stays until
 * somebody settles it, and so does one about a record that is not there.
 *
 * One query over the tables of the neighbours: asked one facade after another, the minute job would read every record
 * somebody was ever told about.
 */
export const SETTLE_FINISHED_WORK = `
  WITH told AS (
    SELECT id, kind, order_id, dedupe_key,
           split_part(dedupe_key, ':', 1) AS thing,
           CASE WHEN split_part(dedupe_key, ':', 2) ~ '^[0-9]{1,9}$' THEN split_part(dedupe_key, ':', 2)::int END
             AS thing_id
      FROM notifications.admin_alert
     WHERE status = 'open'
  ), finished AS (
    SELECT told.id
      FROM told JOIN orders."order" sale ON sale.id = told.order_id
     WHERE (kind IN ('order_placed', 'confirmation_overdue', 'meeting_order_deposited', 'cod_order_deposited')
            AND (sale.confirmed_at IS NOT NULL OR sale.status <> 'PROCESSING'))
        OR (kind = 'cancel_requested'
            AND (sale.status = 'CANCELLED' OR coalesce(sale.cancel_request ->> 'status', '') <> 'PENDING'))
        OR (kind = 'meeting_change_requested'
            AND (sale.status <> 'PROCESSING' OR coalesce(sale.meeting ->> 'status', '') <> 'CHANGE_REQUESTED'))
        OR (kind = 'shipment_created' AND sale.status <> 'PROCESSING')
        OR (kind = 'shipment_failed'
            AND (sale.status <> 'PROCESSING'
                 OR EXISTS (SELECT 1 FROM shipping.order_shipment parcel
                             WHERE parcel.order_id = sale.id AND parcel.status <> 'CANCELLED')))
        OR (kind IN ('shipment_progress', 'delivery_failed') AND sale.status IN ('DELIVERED', 'CANCELLED'))
        OR (kind = 'refund_due' AND thing = 'order'
            AND (SELECT coalesce(sum(refund.amount_vnd), 0) FROM refunds.money_operation refund
                  WHERE refund.purpose = 'purchase_refund' AND refund.entity_id = sale.id
                    AND refund.status = 'completed') >= sale.prepaid_vnd - sale.cancellation_fee_vnd)
    UNION ALL
    SELECT told.id
      FROM told JOIN refunds.money_operation refund ON refund.id = told.thing_id
     WHERE thing = 'money'
       AND (refund.status IN ('completed', 'rejected')
            OR (dedupe_key LIKE '%:requested' AND refund.status <> 'requested'))
    UNION ALL
    SELECT told.id
      FROM told JOIN returns.return_request request ON request.id = told.thing_id
     WHERE thing = 'return'
       AND CASE WHEN dedupe_key LIKE '%:requested' OR split_part(dedupe_key, ':', 3) = 'evidence'
                THEN request.status <> 'REQUESTED'
                     OR (split_part(dedupe_key, ':', 3) = 'evidence' AND request.evidence_due_at >= now())
                     OR coalesce(request.resolution_status, 'pending') <> 'pending'
                ELSE coalesce(request.resolution_status, '') <> split_part(dedupe_key, ':', 3) END
    UNION ALL
    SELECT told.id
      FROM told JOIN marketplace.partner_profile partner ON partner.id = told.thing_id
     WHERE thing = 'partner'
       AND CASE WHEN dedupe_key LIKE '%:applied:%' THEN partner.status <> 'submitted'
                ELSE partner.pending_bank_change IS NULL END
    UNION ALL
    SELECT told.id
      FROM told JOIN products.product listing ON listing.id = told.thing_id
     WHERE thing = 'partner-listing' AND dedupe_key LIKE '%:review:%' AND listing.listing_status <> 'review'
    UNION ALL
    SELECT told.id
      FROM told JOIN marketplace.partner_guarantee_payment payment ON payment.guarantee_id = told.thing_id
     WHERE thing = 'partner-guarantee' AND payment.kind = 'receipt'
    UNION ALL
    SELECT told.id
      FROM told JOIN trade_in.buyback_request request ON request.id = told.thing_id
     WHERE thing = 'buyback'
       AND CASE WHEN kind = 'service_condition_proposal' AND request.status IN ('submitted', 'need_more_evidence')
                THEN coalesce(request.condition_case_status, '') <> 'pending'
                ELSE request.status <> 'submitted' END
    UNION ALL
    SELECT told.id
      FROM told JOIN trade_in.pawn_contract contract ON contract.id = told.thing_id
     WHERE thing = 'pawn'
       AND CASE WHEN kind = 'service_condition_proposal' AND contract.status = 'submitted'
                THEN coalesce(contract.condition_case_status, '') <> 'pending'
                ELSE contract.status <> 'submitted' END
    UNION ALL
    SELECT told.id
      FROM told JOIN reservations.reservation hold ON hold.id = told.thing_id
     WHERE kind = 'reservation_placed' AND hold.status IN ('completed', 'expired', 'cancelled')
    UNION ALL
    SELECT told.id
      FROM told JOIN engagement.contact_message message ON message.id = told.thing_id
     WHERE thing = 'contact' AND message.status = 'HANDLED'
    UNION ALL
    SELECT told.id
      FROM told JOIN loyalty.loyalty_claim claim ON claim.id = told.thing_id
     WHERE kind = 'point_claim_submitted' AND claim.status NOT IN ('submitted', 'checking')
  )
  UPDATE notifications.admin_alert alert SET status = 'resolved', updated_at = now()
    FROM (SELECT DISTINCT id FROM finished) done
   WHERE alert.id = done.id AND alert.status = 'open'
  RETURNING alert.id`;
