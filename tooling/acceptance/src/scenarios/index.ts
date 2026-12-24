import { access } from './access.ts';
import { account } from './account.ts';
import { agent } from './agent.ts';
import { buyback } from './buyback.ts';
import { checkoutDeposit } from './checkout-deposit.ts';
import { checkoutFull } from './checkout-full.ts';
import { engagement } from './engagement.ts';
import { holds } from './holds.ts';
import { opening } from './opening.ts';
import { pawn } from './pawn.ts';
import { points } from './points.ts';
import { reads } from './reads.ts';
import { returns } from './returns.ts';
import { type IScenario } from './scenario.interface.ts';
import { vouchers } from './vouchers.ts';

/** In this order: each one finds the shop as the one before it left it. */
export const SCENARIOS: readonly IScenario[] = [
  opening,
  checkoutDeposit,
  checkoutFull,
  vouchers,
  points,
  returns,
  holds,
  buyback,
  pawn,
  account,
  agent,
  access,
  reads,
  engagement,
];
