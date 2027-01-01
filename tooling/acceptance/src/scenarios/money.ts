import { createHmac } from 'node:crypto';
import { type ApiResponse } from '../recording/api-response.ts';
import { type ShopUnderTest } from '../recording/shop-under-test.ts';
import { BANK_SIGNING_SECRET } from '../shop/environment.ts';

/** The bank tells the shop, in a signed message, that a refund has really been paid out. */
export const confirmByBank = async (
  shop: ShopUnderTest,
  { refund, key }: { readonly refund: ApiResponse; readonly key: string },
  { amountVnd = Number(refund.at('amountVnd')) } = {},
): Promise<ApiResponse> => {
  const id = refund.number('id');
  const message = {
    operationId: id,
    amountVnd,
    reference: `ACCEPTANCE-PAYOUT-${key.toUpperCase()}`,
    status: 'SUCCEEDED',
    accountHash: await shop.accountHashOf(refund),
    timestamp: Math.floor(shop.now().getTime() / 1000),
    nonce: `acceptance-${key}`,
  };
  const signature = createHmac('sha256', BANK_SIGNING_SECRET).update(JSON.stringify(message)).digest('hex');
  return shop.post('guest', '/api/payments/bank/confirmation', message, { headers: { 'x-bank-signature': signature } });
};
