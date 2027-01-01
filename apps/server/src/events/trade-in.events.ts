import { z } from 'zod';
import { defineEvent } from './define-event.js';

const id = z.int().positive();
const request = z.object({
  service: z.enum(['buyback', 'pawn']),
  requestId: id,
  customerUserId: id,
  version: z.int().min(0),
});

/** A customer brings a unit; staff look at it. */
export const tradeInRequestedEvent = defineEvent(
  'tradeIn.Requested.v1',
  request.extend({
    modelName: z.string(),
    /** An admin has to decide what the unit is before anybody can price it. */
    needsConditionDecision: z.boolean(),
    /** The product the customer wants in a trade. */
    tradeProductId: id.nullable(),
    /** The shop already asked for more photos or a video. */
    isEvidenceMissing: z.boolean(),
  }),
);

/** The customer sent what the shop asked for. */
export const tradeInEvidenceAddedEvent = defineEvent('tradeIn.EvidenceAdded.v1', request);

/** An admin decided what the unit is; the customer hears it with the note. */
export const conditionCaseDecidedEvent = defineEvent(
  'tradeIn.ConditionCaseDecided.v1',
  request.extend({ result: z.enum(['resolved', 'needs_evidence', 'rejected']), note: z.string() }),
);

const buyback = request.omit({ service: true });

export const buybackEvidenceRequestedEvent = defineEvent(
  'tradeIn.BuybackEvidenceRequested.v1',
  buyback.extend({ evidenceRequest: z.string() }),
);

/** The shop offers a price: `preliminary` from the photos, `final` after the inspection. */
export const buybackOfferedEvent = defineEvent(
  'tradeIn.BuybackOffered.v1',
  buyback.extend({
    stage: z.enum(['preliminary', 'final']),
    amountVnd: z.int().positive(),
    /** What the customer was told before; only for `final`. */
    earlierVnd: z.int().nullable(),
    newIssueCount: z.int().min(0),
    resolvedIssueCount: z.int().min(0),
    deductionDifferenceVnd: z.int(),
  }),
);

/** The shop paid a customer for the unit, or the difference of a trade. A customer who pays the difference is none. */
export const buybackPaidEvent = defineEvent(
  'tradeIn.BuybackPaid.v1',
  z.object({
    requestId: id,
    amountVnd: z.int().positive(),
    externalReference: z.string(),
    paidAt: z.iso.datetime(),
    actorUserId: id,
  }),
);

/** The unit arrived in the shop. */
export const buybackReceivedEvent = defineEvent(
  'tradeIn.BuybackReceived.v1',
  buyback.extend({ modelName: z.string(), expectedVnd: z.int().nullable() }),
);

/** The due date of a loan comes near or has passed. Nothing is disposed of by itself. */
export const pawnDueEvent = defineEvent(
  'tradeIn.PawnDue.v1',
  buyback.extend({
    dueAt: z.iso.datetime(),
    stage: z.enum(['ten_days_left', 'five_days_left', 'grace', 'overdue_review']),
  }),
);

/** A step in a loan the customer can read about: a quote, the contract, the unit, money or the end of it. */
export const pawnChangedEvent = defineEvent('tradeIn.PawnChanged.v1', buyback.extend({ action: z.string() }));
