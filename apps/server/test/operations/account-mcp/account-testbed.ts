import { randomUUID } from 'node:crypto';
import { SCOPES_OF } from '#modules/operations/connections/index.js';
import { PAYMENT_GATEWAY } from '#modules/sales/payments/application/ports/payment-gateway.interface.js';
import { FakePaymentGateway } from '#test/fakes/fake-payment-gateway.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { createToolsTestbed } from '../admin-mcp/tools-testbed.js';

export interface IOwnAnswer {
  readonly isError: boolean;
  readonly text: string;
  readonly body: Readonly<Record<string, unknown>> & { readonly changeId: string; readonly answer: never };
}

/** The shop with its customers connected: both of their switches are on, and payOS is a fake. */
export const createAccountTestbed = async () => {
  const gateway = new FakePaymentGateway();
  const bed = await createToolsTestbed({
    override: (builder) => builder.overrideProvider(PAYMENT_GATEWAY).useValue(gateway),
  });
  for (const name of ['shop', 'shop-bridge']) await bed.turn(true, name);

  /** A connection of a customer; with everything, unless the test says less. */
  const connectCustomer = async (userId: number, scopes: readonly string[] = SCOPES_OF.shop) => {
    const actor = signedInAs({ userId, role: 'USER', isOwner: false, hasStepUp: false });
    return (await bed.connect({ actor, audience: 'shop', scopes })).access_token;
  };
  const call = async (token: string, name: string, input: object = {}): Promise<IOwnAnswer> => {
    const answer = await bed.callTool(token, name, { input, audience: 'shop' }).expect(200);
    const message = /^data: (\{.*)$/m.exec(answer.text)?.[1] ?? answer.text;
    const { isError = false, content } = (
      JSON.parse(message) as { result: { isError?: boolean; content: { text: string }[] } }
    ).result;
    const { text } = content[0]!;
    return { isError, text, body: (text.startsWith('{') ? JSON.parse(text) : {}) as IOwnAnswer['body'] };
  };
  const read = (token: string, operation: string, input: object = {}) => call(token, 'read_shop', { operation, input });
  const change = (token: string, operation: string, input: object = {}) =>
    call(token, 'change_shop', { operation, input, idempotencyKey: randomUUID() });
  /** Prepares a change and says yes to it. */
  const agree = async (token: string, operation: string, input: object = {}) => {
    const prepared = await call(token, 'prepare_change', { operation, input });
    return prepared.isError ? prepared : call(token, 'confirm_change', { changeId: prepared.body.changeId });
  };
  return { ...bed, gateway, connectCustomer, call, read, change, agree };
};
export type AccountTestbed = Awaited<ReturnType<typeof createAccountTestbed>>;
