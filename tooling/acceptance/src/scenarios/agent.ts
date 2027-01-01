import { createHash, createHmac } from 'node:crypto';
import { type ShopUnderTest } from '../recording/shop-under-test.ts';
import { AGENT_API_TOKEN, AGENT_APPROVAL_SECRET } from '../shop/environment.ts';
import { SKU } from './fixtures.ts';
import { type IScenario } from './scenario.interface.ts';

interface IAgentRequest {
  readonly path: string;
  readonly key: string;
  readonly body?: Readonly<Record<string, unknown>>;
}

const canonicalJson = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  const entries = Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1));
  return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(',')}}`;
};

/** What the gateway signs when an admin approves: one exact request, as in packages/contracts (docs/adr/0011). */
const approvalOf = ({ path, key, body = {} }: IAgentRequest, now: Date): string => {
  const issuedAt = Math.floor(now.getTime() / 1000);
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const claims = {
    typ: 'approval',
    jti: key,
    sub: '1',
    thread_id: 'acceptance',
    actions: [
      {
        action_id: key,
        endpoint: path,
        idempotency_key: key,
        body_hash: createHash('sha256')
          .update(`${path}\n${canonicalJson(body)}`)
          .digest('hex'),
      },
    ],
    iat: issuedAt,
    exp: issuedAt + 3600,
  };
  const unsigned = `${encode({ alg: 'HS256' })}.${encode(claims)}`;
  return `${unsigned}.${createHmac('sha256', AGENT_APPROVAL_SECRET).update(unsigned).digest('base64url')}`;
};

const callAs = (shop: ShopUnderTest) => {
  const call = ({ path, key, body = {} }: IAgentRequest, headers: Record<string, string> = {}) =>
    shop.post('guest', `/api/agent/v1/${path}`, body, {
      headers: {
        Authorization: `Bearer ${AGENT_API_TOKEN}`,
        'Idempotency-Key': key,
        'X-Agent-Context': JSON.stringify({ action_id: key }),
        ...headers,
      },
    });
  const approved = (request: IAgentRequest) => call(request, { 'X-Agent-Approval': approvalOf(request, shop.now()) });
  return { call, approved };
};

/** The shop agent changes nothing without an approval for that exact request, except to stop something. */
export const agent: IScenario = {
  name: '11-agent',
  visitors: ['admin'],
  run: async (shop) => {
    const { call, approved } = callAs(shop);
    const discount = {
      path: 'pricing/discounts',
      key: 'acceptance:discount',
      body: { skus: [SKU.service], percent: 5, duration_days: 3 },
    };
    await call(discount);
    await call(discount, { 'X-Agent-Approval': 'not.a.grant' });
    const otherPercent = { ...discount, body: { ...discount.body, percent: 6 } };
    await call(discount, { 'X-Agent-Approval': approvalOf(otherPercent, shop.now()) });
    await approved({ ...discount, key: 'acceptance:legal', body: { ...discount.body, percent: 60 } });
    await approved({ ...discount, key: 'acceptance:unknown', body: { ...discount.body, skus: ['KHONG-CO'] } });
    await approved({ ...discount, key: 'acceptance:invalid', body: { percent: 5 } });
    await approved(discount);
    await approved(discount);
    await approved({ ...discount, body: { ...discount.body, duration_days: 4 } });
    await shop.get('guest', `/api/products/${await shop.productId(SKU.service)}`);

    await call({ path: `actions/${discount.key}/revert`, key: 'acceptance:revert' });
    await call({ path: `actions/${discount.key}/revert`, key: 'acceptance:revert-again' });
    await shop.get('guest', `/api/products/${await shop.productId(SKU.service)}`);

    // Every product on sale must keep its margin, and one of the seeded ones cannot.
    await approved({
      path: 'promotions/coupons',
      key: 'acceptance:coupon',
      body: { code: 'AI-NGHIEMTHU', title: 'Giảm 5%', percent: 5, duration_days: 3 },
    });
    const campaign = 'ag-abcdef12-opt1';
    await approved({
      path: 'marketing/campaigns',
      key: 'acceptance:campaign',
      body: { ref: campaign, name: 'Nghiệm thu', objective: 'sales', channels: ['promotion'], duration_days: 7 },
    });
    await approved({
      ...discount,
      key: 'acceptance:campaign-discount',
      body: { ...discount.body, skus: [SKU.returns], campaign_ref: campaign },
    });
    await call({ path: `promotions/${campaign}/end`, key: 'acceptance:end', body: { reason: 'Hết ngân sách' } });
    await call({ path: 'promotions/AI-KHONGCO/end', key: 'acceptance:end-unknown' });
    await shop.get('admin', '/api/admin/agent/audit');
  },
};
