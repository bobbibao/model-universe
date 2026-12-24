import { AgentRefusedError } from './agent-refused.error.js';

// The rules for what the agent takes off prices, the same as in the agent itself: packages/contracts/test-vectors/limits
// pins both.

export const DAY_MS = 86_400_000;
/** Decree 81/2018 as amended by 128/2024: promotions together take at most half of the price off. */
const LEGAL_MAX_REDUCTION = 0.5;
const NEW_ARRIVAL_DAYS = 30;
export const PROMOTION_FREQUENCY_DAYS = 30;
const DEAD_STOCK_DAYS = 180;
const MAX_AGENT_PROMOTIONS = 3;
const EPSILON = 1e-9;

/** Without a grant of a person, a promotion runs only in `auto_low` and inside these. */
const LOW_PERCENT = 15;
const LOW_DAYS = 7;
const LOW_SKUS = 20;

interface IPromotionTime {
  /** `null`, or a moment that has passed when a person approved: now. */
  readonly startsAt: Date | null;
  readonly days: number;
}

export interface IDiscountRequest extends IPromotionTime {
  readonly kind: 'start_discount';
  readonly target: { readonly skus: readonly string[] } | { readonly category: string };
  readonly percent: number;
  readonly campaignRef: string | null;
  /** Ends the discounts of the agent that are in the way. */
  readonly isReplacing: boolean;
}

export interface ICouponRequest extends IPromotionTime {
  readonly kind: 'create_coupon';
  readonly code: string;
  readonly title: string;
  readonly percent: number;
  readonly minOrderVnd: number;
  readonly usageLimit: number | null;
  readonly campaignRef: string | null;
}

export type PromotionWrite =
  | IDiscountRequest
  | ICouponRequest
  /** `ref`: a code of the agent, or a campaign with all its promotions. */
  | { readonly kind: 'end_promotions'; readonly ref: string };

export interface IPromotedProduct {
  readonly id: number;
  readonly sku: string;
  readonly isOfPartner: boolean;
  /** The slug. */
  readonly category: string;
  readonly priceVnd: number;
  readonly costVnd: number;
  readonly createdAt: Date;
  readonly lastReceivedAt: Date | null;
}

interface IDiscountFacts {
  readonly sku: string;
  readonly percent: number;
  /** The recorded action of the agent; `null` for a discount of a person. */
  readonly agentActionId: number | null;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly isEnded: boolean;
}

interface ICouponFacts {
  readonly code: string;
  readonly percent: number;
  readonly isOfAgent: boolean;
  readonly isUsable: boolean;
}

/** The shop as the rules see it, read while no other write of the agent runs. */
export interface IPromotionState {
  readonly now: Date;
  readonly marginFloorPercent: number;
  readonly products: readonly IPromotedProduct[];
  /** Running, planned, or started in the last month. */
  readonly discounts: readonly IDiscountFacts[];
  /** What can be used, every code of the agent, and the code that is asked for. */
  readonly coupons: readonly ICouponFacts[];
  readonly campaignRefs: ReadonlySet<string>;
}

export const promotionPeriod = ({ startsAt, days }: IPromotionTime, now: Date) => {
  const from = startsAt && startsAt > now ? startsAt : now;
  return { startsAt: from, endsAt: new Date(from.getTime() + days * DAY_MS) };
};

export const isLowRiskPromotion = (write: IDiscountRequest | ICouponRequest): boolean =>
  write.percent <= LOW_PERCENT &&
  write.days <= LOW_DAYS &&
  (write.kind === 'create_coupon' || ('skus' in write.target && write.target.skus.length <= LOW_SKUS));

/** The part of the price that is gone after one reduction on top of the other. */
const combinedReduction = (...percents: readonly number[]): number =>
  1 - percents.reduce((left, percent) => left * (1 - percent / 100), 1);

const largest = (percents: readonly number[]): number => Math.max(0, ...percents);

const running = ({ discounts, now }: IPromotionState) =>
  discounts.filter(({ isEnded, startsAt, endsAt }) => !isEnded && startsAt <= now && now < endsAt);

const assertRoomForPromotion = (state: IPromotionState, replaced: ReadonlySet<number>): void => {
  const actions = new Set(
    running(state).flatMap(({ agentActionId: id }) => (id === null || replaced.has(id) ? [] : [id])),
  );
  const codes = state.coupons.filter(({ isOfAgent, isUsable }) => isOfAgent && isUsable);
  if (actions.size + codes.length >= MAX_AGENT_PROMOTIONS)
    throw new AgentRefusedError(
      'limit_exceeded',
      `${MAX_AGENT_PROMOTIONS} agent promotions already run`,
      'max_promotions',
    );
};

const assertLegal = (percent: number, otherPercent: number, other: string): void => {
  if (combinedReduction(percent, otherPercent) > LEGAL_MAX_REDUCTION + EPSILON)
    throw new AgentRefusedError(
      'limit_exceeded',
      `${percent}% with the ${otherPercent}% ${other} takes more than 50% off the list price`,
      'legal_max',
    );
};

/**
 * With the promotions of the agent on top of each other, nothing sells below its cost, and every product keeps the
 * margin floor; only a person may go below the floor, for goods that lie there for half a year.
 */
const assertMargin = (
  products: readonly IPromotedProduct[],
  percentsOf: (sku: string) => readonly number[],
  { now, marginFloorPercent }: IPromotionState,
  isGranted: boolean,
): void => {
  const floor = marginFloorPercent / 100;
  const deadBefore = now.getTime() - DEAD_STOCK_DAYS * DAY_MS;
  for (const { sku, priceVnd, costVnd, lastReceivedAt } of products) {
    const soldFor = priceVnd * (1 - combinedReduction(...percentsOf(sku)));
    if (soldFor < costVnd - EPSILON)
      throw new AgentRefusedError('limit_exceeded', `${sku} would sell below cost`, 'below_cost');
    const margin = soldFor > 0 ? (soldFor - costVnd) / soldFor : -1;
    const isDeadStock = lastReceivedAt !== null && lastReceivedAt.getTime() <= deadBefore;
    if (margin < floor - EPSILON && !(isGranted && isDeadStock))
      throw new AgentRefusedError(
        'limit_exceeded',
        `${sku}: gross margin ${(margin * 100).toFixed(1)}% is below the floor of ${marginFloorPercent}%`,
        'margin_floor',
      );
  }
};

const targetsOf = ({ target }: IDiscountRequest, { products }: IPromotionState): readonly IPromotedProduct[] => {
  if ('category' in target) {
    const targets = products.filter(({ category }) => category === target.category);
    if (!targets.length) throw new AgentRefusedError('not_found', `no product in category ${target.category}`);
    return targets;
  }
  const bySku = new Map(products.map((product) => [product.sku, product]));
  const missing = target.skus.filter((sku) => !bySku.has(sku));
  if (missing.length) throw new AgentRefusedError('not_found', `unknown SKU(s): ${missing.join(', ')}`);
  return [...new Set(target.skus)].flatMap((sku) => bySku.get(sku) ?? []);
};

const distinct = (values: readonly string[]): string => [...new Set(values)].sort().join(', ');

/** What a discount may do now: on which products, and which earlier actions of the agent end for it. */
export const checkDiscount = (
  request: IDiscountRequest,
  state: IPromotionState,
  isGranted: boolean,
): { readonly products: readonly IPromotedProduct[]; readonly replacedActionIds: readonly number[] } => {
  const { now } = state;
  const targets = targetsOf(request, state);
  const { startsAt, endsAt } = promotionPeriod(request, now);
  const newSince = now.getTime() - NEW_ARRIVAL_DAYS * DAY_MS;
  const fresh = targets.filter(({ createdAt }) => createdAt.getTime() > newSince).map(({ sku }) => sku);
  if (fresh.length)
    throw new AgentRefusedError(
      'limit_exceeded',
      `new arrivals are not discounted: ${fresh.join(', ')}`,
      'new_arrival',
    );

  const skus = new Set(targets.map(({ sku }) => sku));
  const onTargets = state.discounts.filter(({ sku }) => skus.has(sku));
  const overlapping = onTargets.filter(
    (discount) => !discount.isEnded && discount.endsAt > startsAt && discount.startsAt < endsAt,
  );
  const replaced = new Set(overlapping.flatMap(({ agentActionId: id }) => id ?? []));
  if (overlapping.length && !(request.isReplacing && overlapping.every(({ agentActionId: id }) => id !== null)))
    throw new AgentRefusedError(
      'overlap',
      `already discounted: ${distinct(overlapping.map(({ sku }) => sku))}`,
      'discount_overlap',
    );

  const recent = now.getTime() - PROMOTION_FREQUENCY_DAYS * DAY_MS;
  const repeated = onTargets.filter(
    ({ agentActionId: id, startsAt: from }) =>
      id !== null && !replaced.has(id) && from.getTime() > recent && from <= now,
  );
  if (repeated.length)
    throw new AgentRefusedError(
      'limit_exceeded',
      `discounted by the agent in the last 30 days: ${distinct(repeated.map(({ sku }) => sku))}`,
      'frequency',
    );
  assertRoomForPromotion(state, replaced);

  const usable = state.coupons.filter(({ isUsable }) => isUsable);
  assertLegal(request.percent, largest(usable.map(({ percent }) => percent)), 'coupon');
  const agentCoupon = largest(usable.filter(({ isOfAgent }) => isOfAgent).map(({ percent }) => percent));
  assertMargin(targets, () => [request.percent, agentCoupon], state, isGranted);
  return { products: targets, replacedActionIds: [...replaced] };
};

/** Throws when the code may not start now. It works on everything the shop sells, so every product is checked. */
export const checkCoupon = (
  { code, percent }: Pick<ICouponRequest, 'code' | 'percent'>,
  state: IPromotionState,
  isGranted: boolean,
): void => {
  if (state.coupons.some((coupon) => coupon.code === code))
    throw new AgentRefusedError('overlap', `coupon ${code} exists`, 'ref_taken');
  assertRoomForPromotion(state, new Set());
  const discounts = running(state);
  assertLegal(percent, largest(discounts.map((discount) => discount.percent)), 'discount');
  const ofAgent = new Map<string, number>();
  for (const { sku, percent: discounted, agentActionId } of discounts)
    if (agentActionId !== null) ofAgent.set(sku, Math.max(ofAgent.get(sku) ?? 0, discounted));
  assertMargin(state.products, (sku) => [ofAgent.get(sku) ?? 0, percent], state, isGranted);
};

export const checkEnd = (ref: string, { coupons, campaignRefs }: IPromotionState): void => {
  if (!campaignRefs.has(ref) && !coupons.some(({ code, isOfAgent }) => isOfAgent && code === ref))
    throw new AgentRefusedError('not_found', `no agent coupon or campaign ${ref}`);
};
