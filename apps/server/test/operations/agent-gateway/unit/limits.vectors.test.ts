import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { AgentOrder } from '#modules/operations/agent-gateway/application/agent-order.js';
import { AgentRefusedError } from '#modules/operations/agent-gateway/domain/agent-refused.error.js';
import { DEFAULT_AGENT_SETTINGS } from '#modules/operations/agent-gateway/domain/agent-settings.js';
import { decideApproval } from '#modules/operations/agent-gateway/domain/approval.policy.js';
import type { AutonomyMode } from '#modules/operations/agent-gateway/domain/capability.js';
import {
  checkCoupon,
  checkDiscount,
  checkEnd,
  type IPromotionState,
  isLowRiskPromotion,
} from '#modules/operations/agent-gateway/domain/promotion.policy.js';
import { capabilityOf, isLowRiskShopWrite } from '#modules/operations/agent-gateway/domain/shop-write.js';
import { orderSchemaOf } from '#modules/operations/agent-gateway/presentation/agent/agent-order.schema.js';

// The same cases today's shop and the agent itself are held to. Marketing asserts the ones of `marketing/*`.

const moment = z.string().transform((text) => new Date(text));
const stateSchema = z.object({
  now: moment,
  settings: z.object({
    'growth.enabled': z.boolean().default(true),
    'growth.goal': z.object({ margin_floor_pct: z.number().default(15) }).prefault({}),
    autonomy: z.record(z.string(), z.enum(['off', 'shadow', 'ask', 'auto_low'])).default({}),
  }),
  products: z.array(
    z.object({
      sku: z.string(),
      category: z.string(),
      price_vnd: z.int(),
      cost_vnd: z.int(),
      created_at: moment,
      last_received_at: moment.nullable(),
    }),
  ),
  discounts: z.array(
    z.object({
      sku: z.string(),
      percent: z.number(),
      source: z.enum(['admin', 'agent']),
      action: z.string(),
      starts_at: moment,
      ends_at: moment,
      revoked: z.boolean().default(false),
    }),
  ),
  coupons: z.array(
    z.object({ code: z.string(), percent: z.number(), source: z.enum(['admin', 'agent']), usable: z.boolean() }),
  ),
  campaigns: z.array(z.object({ ref: z.string() })),
});
const fileSchema = z.object({
  base: z.record(z.string(), z.unknown()),
  vectors: z.array(
    z.object({
      name: z.string(),
      endpoint: z.string(),
      path: z.object({ ref: z.string().default('') }),
      body: z.unknown(),
      grant: z.boolean(),
      state: z.record(z.string(), z.unknown()),
      expect: z.object({ status: z.int(), code: z.string().optional(), reason: z.string().optional() }),
    }),
  ),
});
const url = new URL('../../../../../../packages/contracts/test-vectors/limits/requests.json', import.meta.url);
const { base, vectors } = fileSchema.parse(JSON.parse(readFileSync(url, 'utf8')));

const shopOf = (changes: object) => {
  const { settings, ...shop } = stateSchema.parse({ ...base, ...changes });
  const actionIds = [...new Set(shop.discounts.map(({ action }) => action))];
  const marginFloorPercent = settings['growth.goal'].margin_floor_pct;
  const state: IPromotionState = {
    now: shop.now,
    marginFloorPercent,
    products: shop.products.map((product, index) => ({
      id: index + 1,
      sku: product.sku,
      isOfPartner: false,
      category: product.category,
      priceVnd: product.price_vnd,
      costVnd: product.cost_vnd,
      createdAt: product.created_at,
      lastReceivedAt: product.last_received_at,
    })),
    discounts: shop.discounts.map((discount) => ({
      sku: discount.sku,
      percent: discount.percent,
      agentActionId: discount.source === 'agent' ? actionIds.indexOf(discount.action) + 1 : null,
      startsAt: discount.starts_at,
      endsAt: discount.ends_at,
      isEnded: discount.revoked,
    })),
    coupons: shop.coupons.map(({ code, percent, source, usable }) => ({
      code,
      percent,
      isOfAgent: source === 'agent',
      isUsable: usable,
    })),
    campaignRefs: new Set(shop.campaigns.map(({ ref }) => ref)),
  };
  return {
    state,
    settings: {
      isAgentEnabled: settings['growth.enabled'],
      marginFloorPercent,
      modes: { ...DEFAULT_AGENT_SETTINGS.modes, ...(settings.autonomy as Record<string, AutonomyMode>) },
    },
  };
};

const STATUS_OF = {
  agent_disabled: 403,
  approval_required: 403,
  not_found: 404,
  conflict: 409,
  overlap: 409,
  budget_exceeded: 409,
  limit_exceeded: 422,
} as const;

/** What the writers of the gateway ask of the rules, in the same order. */
const check = (order: AgentOrder, { state, settings }: ReturnType<typeof shopOf>, isGranted: boolean) => {
  if (order.target === 'shop') {
    const { write } = order;
    decideApproval(settings, { capability: capabilityOf(write), isGranted, isLowRisk: isLowRiskShopWrite(write) });
    const skus = write.kind === 'switch_channel' ? write.skus : write.kind === 'adjust_inventory' ? [write.sku] : [];
    if (skus.some((sku) => !state.products.some((product) => product.sku === sku)))
      throw new AgentRefusedError('not_found', 'unknown SKU');
  }
  if (order.target !== 'promotions') return;
  const { write } = order;
  if (write.kind === 'end_promotions') {
    checkEnd(write.ref, state);
    return;
  }
  decideApproval(settings, { capability: 'promotion', isGranted, isLowRisk: isLowRiskPromotion(write) });
  if (write.kind === 'start_discount') checkDiscount(write, state, isGranted);
  else checkCoupon(write, state, isGranted);
};

const cases = vectors.filter(({ endpoint }) => !endpoint.startsWith('marketing/'));

describe('the limits of the agent outside marketing', () => {
  it('cover every shared case that is not of marketing', () => {
    expect(cases).toHaveLength(55);
  });

  it.each(cases)('$name', ({ endpoint, path, body, grant, state, expect: expected }) => {
    const parsed = orderSchemaOf(endpoint.replace('{ref}', path.ref).split('/'))!.safeParse(body);
    if (!parsed.success) {
      expect({ status: 400, code: 'invalid_request' }).toEqual(expected);
      return;
    }
    const answer = (() => {
      try {
        check(parsed.data, shopOf(state), grant);
        return { status: 200 };
      } catch (error) {
        if (!(error instanceof AgentRefusedError)) throw error;
        return { status: STATUS_OF[error.code], code: error.code, reason: error.reason };
      }
    })();
    expect(answer).toMatchObject(expected);
  });
});
