import { createHmac } from 'node:crypto';
import { z } from 'zod';

const linkRequestSchema = z.looseObject({ orderCode: z.int(), amount: z.int(), description: z.string() });

type LinkStatus = 'PENDING' | 'CANCELLED' | 'PAID';
interface IFakeLink {
  readonly orderCode: number;
  readonly amount: number;
  readonly description: string;
  status: LinkStatus;
  reference?: string;
}

/** The account every test payment comes from; the same fixture as the shop's own tests. */
const PAYER = {
  counterAccountBankId: '970422',
  counterAccountBankName: 'MB BANK',
  counterAccountName: 'NGUYEN VAN A',
  counterAccountNumber: '0123456789',
};

const asText = (value: unknown): string => {
  const sorted = (item: object) => Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)));
  return Array.isArray(value)
    ? JSON.stringify((value as object[]).map(sorted))
    : String((value as string | number | null) ?? '');
};

const signature = (data: object, checksumKey: string): string =>
  createHmac('sha256', checksumKey)
    .update(
      Object.entries(data)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([name, value]) => `${name}=${asText(value)}`)
        .join('&'),
    )
    .digest('hex');

/** payOS as the shop sees it over HTTP: https://payos.vn/docs/api. No money moves and nothing leaves the machine. */
export class FakePayos {
  private readonly links = new Map<number, IFakeLink>();
  private readonly checksumKey: string;

  constructor(checksumKey: string) {
    this.checksumKey = checksumKey;
  }

  /** Answers a call the shop makes; undefined when payOS has no such path. */
  answer(method: string, path: string, body: unknown): object | undefined {
    if (method === 'POST' && path === '/v2/payment-requests') return this.create(linkRequestSchema.parse(body));
    const [, code, action] = /^\/v2\/payment-requests\/(\d+)(\/cancel)?$/.exec(path) ?? [];
    const link = this.links.get(Number(code));
    if (!link) return undefined;
    if (action) link.status = 'CANCELLED';
    return this.signed(this.view(link));
  }

  /** What payOS posts to the shop when a customer pays the QR with this memo, in full unless told otherwise. */
  pay(description: string, amount?: number): object {
    const link = [...this.links.values()].findLast((candidate) => candidate.description === description);
    if (!link) throw new Error(`No payment QR with the memo ${description}.`);
    link.reference = `FT${link.orderCode}`;
    if (amount === undefined || amount >= link.amount) link.status = 'PAID';
    return this.webhook({
      orderCode: link.orderCode,
      amount: amount ?? link.amount,
      description: link.description,
      accountNumber: 'VQRFIXTURE1',
      reference: link.reference,
      transactionDateTime: '2026-12-15 10:00:00',
      currency: 'VND',
      paymentLinkId: `link-${link.orderCode}`,
      code: '00',
      desc: 'success',
      ...PAYER,
      virtualAccountName: null,
      virtualAccountNumber: null,
    });
  }

  private create({ orderCode, amount, description }: z.infer<typeof linkRequestSchema>): object {
    this.links.set(orderCode, { orderCode, amount, description, status: 'PENDING' });
    return this.signed({
      bin: '970422',
      accountNumber: 'VQRFIXTURE1',
      accountName: 'MODEL UNIVERSE',
      amount,
      description,
      orderCode,
      currency: 'VND',
      paymentLinkId: `link-${orderCode}`,
      status: 'PENDING',
      checkoutUrl: `https://pay.payos.vn/web/${orderCode}`,
      qrCode: `000201-fixture-${orderCode}`,
    });
  }

  private view({ orderCode, amount, status, reference }: IFakeLink): object {
    const isPaid = status === 'PAID';
    return {
      id: `link-${orderCode}`,
      orderCode,
      amount,
      amountPaid: isPaid ? amount : 0,
      amountRemaining: isPaid ? 0 : amount,
      status,
      createdAt: '2026-12-15T03:00:00.000Z',
      transactions: isPaid ? [{ reference, amount, accountNumber: 'VQRFIXTURE1', ...PAYER }] : [],
      canceledAt: null,
      cancellationReason: null,
    };
  }

  private signed(data: object): object {
    return { code: '00', desc: 'success', data, signature: signature(data, this.checksumKey) };
  }

  private webhook(data: object): object {
    return { ...this.signed(data), success: true };
  }
}
