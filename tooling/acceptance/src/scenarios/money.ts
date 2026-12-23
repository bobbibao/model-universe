import { createHmac } from 'node:crypto';
import { type ApiResponse } from '../recording/api-response.ts';
import { type ShopUnderTest } from '../recording/shop-under-test.ts';
import { BANK_SIGNING_SECRET } from '../shop/environment.ts';

/** The bank tells the shop, in a signed message, that a refund has really been paid out. */
export const confirmByBank = (
  shop: ShopUnderTest,
  operation: ApiResponse,
  { amountVnd = Number(operation.at('amountVnd')) } = {},
): Promise<ApiResponse> => {
  const id = operation.number('id');
  const message = {
    operationId: id,
    amountVnd,
    reference: `ACCEPTANCE-PAYOUT-${operation.text('requestKey').toUpperCase()}`,
    status: 'SUCCEEDED',
    accountHash: operation.text('details.accountHash'),
    timestamp: Math.floor(shop.now().getTime() / 1000),
    nonce: `acceptance-${operation.text('requestKey')}`,
  };
  const signature = createHmac('sha256', BANK_SIGNING_SECRET).update(JSON.stringify(message)).digest('hex');
  return shop.post('guest', '/api/payments/bank/confirmation', message, { headers: { 'x-bank-signature': signature } });
};
