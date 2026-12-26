import { describe, expect, it } from 'vitest';
import { EVENT_LABELS as BUYBACK_LABELS } from '../src/features/buyback/utils/buyback';
import { LISTING_EVENT_LABELS, PARTNER_EVENT_LABELS } from '../src/features/partners/utils/partner';
import { EVENT_LABELS as PAWN_LABELS } from '../src/features/pawn/utils/pawn';

const UNIT = ['condition_case_resolved', 'condition_case_needs_evidence', 'condition_case_rejected'];
const RESALE = ['intake', 'qc_passed', 'qc_failed', 'published'];

/** The names under which the server writes the history (`action` in apps/server/src/modules/partners). */
const HISTORIES = {
  buyback: {
    labels: BUYBACK_LABELS,
    actions: [
      ...['submitted', 'request_evidence', 'add_evidence', ...UNIT, 'preliminary_offer', 'send_item', 'received'],
      ...['final_offer', 'request_review', 'approve_trade_refund', 'accept', 'reject', 'payout', 'return_offer'],
      ...['accept_return', 'return_dispatched', 'cancel', ...RESALE],
    ],
  },
  pawn: {
    labels: PAWN_LABELS,
    actions: [
      ...['submitted', ...UNIT, 'condition_evidence_added', 'quote', 'accept', 'attach_contract', 'confirm_contract'],
      ...['verify_documents', 'receive_asset', 'disbursement', 'request_extension', 'extension_credit'],
      ...['extension_decision', 'credit_refund_confirmed', 'redemption', 'handback', 'deadline_state', 'due_reminder'],
      ...['raise_dispute', 'mark_dispute', 'resolve_dispute', 'record_notice', 'compliance_disposal'],
      ...['finance_disposal', 'dispose', 'title_transfer', ...RESALE, 'disposal_offered', 'disposal_accepted'],
      ...['disposal_withdrawn', 'disposal_applied', 'disposal_repaid', 'surplus_provider_confirmed', 'cancel'],
    ],
  },
  partner: {
    labels: PARTNER_EVENT_LABELS,
    actions: [
      ...['submitted', 'revised', 'verify', 'request_changes', 'reject', 'restrict', 'restore', 'suspend', 'close'],
      ...['seller_closed', 'bank_review_requested', 'verify_bank_change', 'reject_bank_change'],
    ],
  },
  listing: {
    labels: LISTING_EVENT_LABELS,
    actions: [
      'created',
      'edited',
      'submit',
      'approve',
      'reject',
      'hide',
      'published',
      'seller_suspended',
      'seller_closed',
    ],
  },
};

describe.each(Object.entries(HISTORIES))('the history of a %s', (_name, { labels, actions }) => {
  it.each(actions)('says %s in Vietnamese', (action) => {
    expect(labels[action]).toBeDefined();
  });
});
