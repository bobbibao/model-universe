import { randomUUID } from 'node:crypto';
import { SignJWT } from 'jose';
import request from 'supertest';
import { requestHash } from '#modules/operations/agent-gateway/domain/actions/request-hash.js';
import { startMarketing } from '#test/growth/marketing/marketing-testbed.js';

const TOKEN = 'the token of the agent in this test';
const APPROVAL_SECRET = 'the approval secret of this test, long enough';
export const APPROVER_ID = 9;

interface ICall {
  readonly body?: object;
  readonly key?: string;
  readonly headers?: Readonly<Record<string, string>>;
}

/** An answer or an error of the Agent API. */
interface IReply {
  readonly status: number;
  readonly body: {
    readonly ref: string;
    readonly detail: string;
    readonly code?: string;
    readonly reason?: string;
    readonly details?: readonly string[];
  };
}

/** The api with the Agent API on, and accounts of marketing that only remember what they were asked. */
export const startGateway = async () => {
  process.env.AGENT_API_TOKEN = TOKEN;
  process.env.AGENT_APPROVAL_SECRET = APPROVAL_SECRET;
  const bed = await startMarketing();
  const server = bed.app.getHttpServer();

  /** As the agent, without an approval. */
  const call = async (path: string, { body = {}, key = randomUUID(), headers = {} }: ICall = {}): Promise<IReply> => {
    const response = await request(server)
      .post(`/api/agent/v1/${path}`)
      .set({ Authorization: `Bearer ${TOKEN}`, 'Idempotency-Key': key, ...headers })
      .send(body);
    return { status: response.status, body: response.body as IReply['body'] };
  };

  /** With the approval of an admin for exactly this request. */
  const approved = async (path: string, body: object, key: string = randomUUID()) => {
    const actionId = randomUUID();
    const token = await new SignJWT({
      typ: 'approval',
      jti: `grant:${key}`,
      sub: String(APPROVER_ID),
      thread_id: 't1',
      actions: [{ action_id: actionId, endpoint: path, idempotency_key: key, body_hash: requestHash(path, body) }],
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('24h')
      .sign(new TextEncoder().encode(APPROVAL_SECRET));
    return call(path, {
      body,
      key,
      headers: {
        'X-Agent-Approval': token,
        'X-Agent-Context': JSON.stringify({ thread_id: 't1', action_id: actionId, step_no: 2 }),
      },
    });
  };

  return {
    ...bed,
    call,
    approved,
    reset: async () => {
      await bed.reset();
      await bed.sequelize.query(`
        TRUNCATE agent_gateway.agent_action, agent_gateway.agent_task, agent_gateway.agent_setting_audit,
                 pricing.product_discount, loyalty.coupon, shipping.sop_checklist_item, products.product,
                 notifications.admin_notification, notifications.notification_delivery CASCADE`);
    },
    action: async (key: string) =>
      (
        await bed.select<{ status: string }>(
          `SELECT status, write_class AS "writeClass", approval_mode AS "approvalMode", thread_id AS "threadId",
                  step_no AS "stepNo", approver_user_id AS "approverUserId", grant_jti AS "grantJti"
             FROM agent_gateway.agent_action WHERE idempotency_key = '${key}'`,
        )
      )[0],
  };
};
export type GatewayTestbed = Awaited<ReturnType<typeof startGateway>>;
