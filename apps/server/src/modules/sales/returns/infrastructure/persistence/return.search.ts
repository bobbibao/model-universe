import { literal, Op, type WhereOptions } from 'sequelize';
import type { IReturnSearch } from '../../application/ports/return.repository.interface.js';
import { RETURN_TURNS, type ReturnTurn, STAGES_OF_TURN } from '../../domain/complaint.policy.js';

/** The stage as `stageOf` tells it, for a whole list. */
const STAGE = `CASE
  WHEN status = 'REJECTED' THEN 'rejected'
  WHEN resolution_status = 'rejected' THEN 'revise'
  WHEN resolution_status <> 'pending' THEN resolution_status
  WHEN status = 'RECEIVED' AND resolution_status IS NULL THEN 'resolved'
  WHEN confirmed_at IS NOT NULL OR status = 'RECEIVED' OR resolution_version > 0 THEN 'confirmed'
  WHEN evidence_due_at >= now() THEN 'evidence'
  ELSE 'waiting' END`;
const isIn = (turn: ReturnTurn): string =>
  `(${STAGE}) IN (${STAGES_OF_TURN[turn].map((each) => `'${each}'`).join(', ')})`;

/** What waits for the shop comes first, what is done last. */
export const BY_TURN = literal(
  `CASE ${RETURN_TURNS.map((turn, place) => `WHEN ${isIn(turn)} THEN ${place}`).join(' ')} END`,
);

const MAX_ID = 2_147_483_647;
/** `KN12` is a complaint, `MU12` an order, a bare number either; anything else finds nothing. */
const numbered = (words: string): WhereOptions => {
  const [, kind, digits] = /^(KN|MU)?(\d{1,10})$/.exec(words.toUpperCase().replaceAll(/[\s#]/g, '')) ?? [];
  const id = Number(digits);
  if (!digits || id > MAX_ID) return literal('false');
  if (kind === 'KN') return { id };
  if (kind === 'MU') return { orderId: id };
  return literal(`("ReturnRequestModel".id = ${id} OR order_id = ${id})`);
};

export const returnsWhere = ({ turn, q, customerUserId }: Omit<IReturnSearch, 'page' | 'perPage'>): WhereOptions => {
  const conditions: WhereOptions[] = [
    ...(turn ? [literal(isIn(turn))] : []),
    ...(q ? [numbered(q)] : []),
    ...(customerUserId === undefined ? [] : [{ userId: customerUserId }]),
  ];
  return { [Op.and]: conditions };
};
