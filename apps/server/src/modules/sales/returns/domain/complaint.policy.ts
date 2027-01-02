import { complaintCode, EVIDENCE_HOURS } from '@mu/domain';
import type { IReturnProps } from './return.entity.js';

const HOUR_MS = 3_600_000;

/** How far the shop and the customer got. */
export const RETURN_STAGES = [
  'waiting',
  'evidence',
  'confirmed',
  'offered',
  'revise',
  'accepted',
  'resolved',
  'rejected',
] as const;
export type ReturnStage = (typeof RETURN_STAGES)[number];

/** Whose turn it is. */
export const RETURN_TURNS = ['shop', 'customer', 'nobody'] as const;
export type ReturnTurn = (typeof RETURN_TURNS)[number];
export const STAGES_OF_TURN: Readonly<Record<ReturnTurn, readonly ReturnStage[]>> = {
  shop: ['waiting', 'confirmed', 'revise', 'accepted'],
  customer: ['evidence', 'offered'],
  nobody: ['resolved', 'rejected'],
};

export const evidenceDeadline = (askedAt: Date): Date => new Date(askedAt.getTime() + EVIDENCE_HOURS * HOUR_MS);

/** Cases from before the shop confirmed any: with an offer, or with the goods back, it had agreed. */
export const isConfirmed = ({
  confirmedAt,
  status,
  resolutionVersion,
}: Pick<IReturnProps, 'confirmedAt' | 'status' | 'resolutionVersion'>): boolean =>
  confirmedAt !== null || status === 'RECEIVED' || resolutionVersion > 0;

export const isAwaitingEvidence = ({ evidenceRequest }: Pick<IReturnProps, 'evidenceRequest'>, now: Date): boolean =>
  evidenceRequest !== null && now <= evidenceRequest.dueAt;

const STAGE_OF_OFFER = { offered: 'offered', accepted: 'accepted', rejected: 'revise', resolved: 'resolved' } as const;

/** `return.search.ts` asks the same of the database. */
export const stageOf = (props: IReturnProps, now: Date): ReturnStage => {
  const { status, resolutionStatus } = props;
  if (status === 'REJECTED') return 'rejected';
  if (resolutionStatus !== null && resolutionStatus !== 'pending') return STAGE_OF_OFFER[resolutionStatus];
  // Closed before the shop made offers.
  if (status === 'RECEIVED' && resolutionStatus === null) return 'resolved';
  if (isConfirmed(props)) return 'confirmed';
  return isAwaitingEvidence(props, now) ? 'evidence' : 'waiting';
};

/** What the customer names; there is none before the shop agreed. */
export const codeOf = (props: IReturnProps): string | null => (isConfirmed(props) ? complaintCode(props.id) : null);
