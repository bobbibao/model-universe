import { Inject, Injectable } from '@nestjs/common';
import { type IDeliveryAddress, isTwoLevelAddress } from '@mu/domain';
import { ConflictError, UnavailableError } from '#common/domain/errors.js';
import {
  estimatedFeeVnd,
  type ICarrierQuote,
  type IShippingQuote,
  sumQuotes,
} from '../../../domain/quotes/carrier-quote.js';
import type { IShippingOrigin } from '../../../domain/settings/delivery-setup.js';
import { candidatePlans, type ICandidatePlan, type PlanProblemCode } from '../../../domain/packing/candidate-plans.js';
import type { ICarton, IPackUnit } from '../../../domain/packing/geometry.js';
import { type IPackagePlan, toPackagePlan } from '../../../domain/packing/package-plan.js';
import {
  carrierRule,
  type IPackaging,
  type IPackingConfig,
  packagingOf,
} from '../../../domain/packing/packing-config.js';
import { type IPricedPlan, pricePlan, rankPlans } from '../../../domain/packing/price-plan.js';
import { splitVnd } from '../../../domain/packing/split-vnd.js';
import {
  CARRIER_GATEWAY,
  type ICarrierGateway,
  type IParcelRoute,
} from '../../shipments/ports/carrier-gateway.interface.js';
import { DELIVERY_SETTINGS, type IDeliverySettings } from '../../settings/ports/delivery-settings.interface.js';
import { ParcelPricer } from '../../quotes/services/parcel.pricer.js';

/** One line of the cart or order. */
export interface IPackItem {
  readonly productId: number;
  readonly name: string;
  readonly quantity: number;
  readonly lineTotalVnd: number;
  /** `null`: the product has no size of its own. */
  readonly packaging: IPackaging | null;
}

export interface IPlannedDelivery {
  readonly quote: IShippingQuote;
  /** The next best ways to pack, for staff. */
  readonly alternatives: readonly IPackagePlan[];
  /** Products whose size is a guess. */
  readonly estimatedProductIds: readonly number[];
}

/** Each plan costs a call for each of its parcels, so only the most promising ones are priced by the carriers. */
const PLANS_TO_PRICE = 4;
const ALTERNATIVES = 3;

const PROBLEMS: Record<PlanProblemCode, string> = {
  NO_UNITS: 'There is nothing to ship.',
  TOO_MANY_UNITS: 'This order is too large to plan by itself: the shop will arrange its delivery.',
  NO_CARTONS: 'The shop has no cartons in use: add them in the delivery settings.',
  OVERSIZE: 'An item is larger than any carton a carrier takes: the shop will arrange its delivery.',
  NO_FIT: 'This order needs more parcels than allowed: the shop will arrange its delivery.',
};

/** Finds the cheapest way to pack an order and the carrier for it. */
@Injectable()
export class PackagePlanner {
  constructor(
    @Inject(DELIVERY_SETTINGS) private readonly settings: IDeliverySettings,
    @Inject(CARRIER_GATEWAY) private readonly carriers: ICarrierGateway,
    private readonly pricer: ParcelPricer,
  ) {}

  /** Asks no carrier. `oversize`: no carton holds one of it. `estimated`: its size is a guess. By product id. */
  async checkSizes(items: readonly (Pick<IPackItem, 'packaging' | 'name'> & { readonly id: number })[]) {
    const [config, cartons] = await Promise.all([this.settings.getPacking(), this.settings.listCartons()]);
    const usable = cartons.filter(({ isActive }) => isActive);
    const isOversize = ({ id, name, packaging }: (typeof items)[number]): boolean => {
      const units = toUnits([{ productId: id, name, quantity: 1, lineTotalVnd: 0, packaging }], config);
      const { problem } = candidatePlans(units, usable, carrierRule(config, 'default'), config.settings);
      return problem?.code === 'OVERSIZE';
    };
    return {
      // Without a carton none would fit, which the delivery settings say already.
      oversize: new Set(usable.length === 0 ? [] : items.filter(isOversize).map(({ id }) => id)),
      estimated: new Set(items.filter(({ packaging }) => !packaging).map(({ id }) => id)),
    };
  }

  /** Never inside a transaction: it asks the carriers. */
  async plan(items: readonly IPackItem[], address: IDeliveryAddress): Promise<IPlannedDelivery> {
    const [config, cartons, origin] = await Promise.all([
      this.settings.getPacking(),
      this.settings.listCartons(),
      this.settings.findOrigin(),
    ]);
    const usable = cartons.filter(({ isActive }) => isActive);
    const units = toUnits(items, config);
    const priced = this.carriers.isEnabled
      ? await this.priceWithCarriers(units, usable, config, routeOf(origin, address))
      : estimate(units, usable, config);
    const [best, ...others] = priced.ranked;
    if (!best)
      throw new ConflictError('No carrier delivers to this address right now. Check the address.', {
        reason: 'NO_CARRIER',
      });
    const toPlan = (plan: IPricedPlan) => toPackagePlan(plan, carrierRule(config, plan.carrierId).verified);
    return {
      quote: {
        feeVnd: best.totals.carrierFeeVnd,
        carrier: priced.quoteOf(best),
        options: cheapestOfEach(priced.ranked)
          .map(priced.quoteOf)
          .filter((quote) => quote !== null)
          .toSorted((a, b) => a.feeVnd - b.feeVnd || a.carrierId - b.carrierId),
        weightGram: best.plan.parcels.reduce((sum, { billableWeightGram }) => sum + billableWeightGram, 0),
        source: this.carriers.isEnabled ? 'superai' : 'estimate',
        plan: toPlan(best),
      },
      alternatives: others.slice(0, ALTERNATIVES).map(toPlan),
      estimatedProductIds: [
        ...new Set(items.filter(({ packaging }) => !packaging).map(({ productId }) => productId)),
      ].toSorted((a, b) => a - b),
    };
  }

  /** Every parcel of every promising plan, by its billed weight and value; one call answers for all carriers. */
  private async priceWithCarriers(
    units: readonly IPackUnit[],
    cartons: readonly ICarton[],
    config: IPackingConfig,
    route: IParcelRoute,
  ): Promise<IPricedPlans> {
    // A carrier has limits of its own or those of `default`.
    const plansByRule = new Map(
      Object.keys(config.carriers).map((rule) => [rule, promisingPlans(units, cartons, config, rule)]),
    );
    const parcels = [...plansByRule.values()].flat().flatMap((plan) => plan.parcels);
    const quotesOf = await this.pricer.price(
      route,
      parcels.map(({ billableWeightGram, declaredValueVnd }) => ({
        weightGram: billableWeightGram,
        valueVnd: declaredValueVnd,
      })),
    );
    const quoteBy = (carrierId: number | null, { billableWeightGram, declaredValueVnd }: (typeof parcels)[number]) =>
      quotesOf({ weightGram: billableWeightGram, valueVnd: declaredValueVnd }).find(
        (quote) => quote.carrierId === carrierId && quote.feeVnd > 0,
      ) ?? null;
    const carrierIds = new Set(
      parcels.flatMap(({ billableWeightGram, declaredValueVnd }) =>
        quotesOf({ weightGram: billableWeightGram, valueVnd: declaredValueVnd })
          .filter(({ feeVnd }) => feeVnd > 0)
          .map(({ carrierId }) => carrierId),
      ),
    );
    const plans = [...carrierIds].flatMap((carrierId) => {
      const rule = String(carrierId) in config.carriers ? String(carrierId) : 'default';
      return (plansByRule.get(rule) ?? []).flatMap((plan) => {
        const result = pricePlan(
          plan,
          carrierId,
          (_, parcel) => quoteBy(carrierId, parcel)?.feeVnd ?? null,
          config.settings,
        );
        return result ? [result] : [];
      });
    });
    return {
      ranked: rankPlans(plans),
      quoteOf: ({ plan, carrierId }) => {
        const [first, ...rest] = plan.parcels.flatMap((parcel) => quoteBy(carrierId, parcel) ?? []);
        return first ? sumQuotes(first, rest) : null;
      },
    };
  }
}

interface IPricedPlans {
  /** The cheapest first. */
  readonly ranked: readonly IPricedPlan[];
  readonly quoteOf: (plan: IPricedPlan) => ICarrierQuote | null;
}

const estimate = (units: readonly IPackUnit[], cartons: readonly ICarton[], config: IPackingConfig): IPricedPlans => ({
  ranked: rankPlans(promisingPlans(units, cartons, config, 'default').flatMap((plan) => estimated(plan, config))),
  quoteOf: () => null,
});

const estimated = (plan: ICandidatePlan, config: IPackingConfig): IPricedPlan[] => {
  const priced = pricePlan(plan, null, estimatedFeeVnd, config.settings);
  return priced ? [priced] : [];
};

/** The best plans within the limits of one carrier, by the estimated fee. */
const promisingPlans = (
  units: readonly IPackUnit[],
  cartons: readonly ICarton[],
  config: IPackingConfig,
  rule: string,
): ICandidatePlan[] => {
  const { plans, problem } = candidatePlans(units, cartons, carrierRule(config, rule), config.settings);
  if (problem && rule === 'default') throw new ConflictError(PROBLEMS[problem.code], { reason: 'PACKING_REVIEW' });
  return rankPlans(plans.flatMap((plan) => estimated(plan, config)))
    .slice(0, PLANS_TO_PRICE)
    .map(({ plan }) => plan);
};

const cheapestOfEach = (ranked: readonly IPricedPlan[]): IPricedPlan[] => {
  const cheapest = new Map<number | null, IPricedPlan>();
  for (const plan of ranked) if (!cheapest.has(plan.carrierId)) cheapest.set(plan.carrierId, plan);
  return [...cheapest.values()];
};

/** Three pieces of a product are three units, each with its share of the price. */
const toUnits = (items: readonly IPackItem[], config: IPackingConfig): IPackUnit[] =>
  items.flatMap(({ productId, name, quantity, lineTotalVnd, packaging }, index) => {
    const pieces = Array.from({ length: quantity }, () => 1);
    return splitVnd(lineTotalVnd, pieces).map((valueVnd, piece) => ({
      ...packagingOf(config, packaging),
      key: `${index + 1}-${piece + 1}`,
      // The position of the line, until the order exists.
      orderItemId: index + 1,
      productId,
      name,
      valueVnd,
    }));
  });

const routeOf = (origin: IShippingOrigin | null, address: IDeliveryAddress): IParcelRoute => {
  if (!origin)
    throw new UnavailableError('Delivery is not set up: an admin has to choose the warehouse first.', {
      reason: 'SHIPPING_ORIGIN_MISSING',
    });
  const isTwoLevel = isTwoLevelAddress(address);
  return {
    from: { provinceName: origin.provinceName, districtName: origin.districtName },
    to: {
      provinceName: address.provinceName,
      districtName: isTwoLevel ? address.communeName : address.districtName,
      isTwoLevel,
    },
  };
};
