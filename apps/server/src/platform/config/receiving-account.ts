import type { Env } from './env.schema.js';

/** The shop's account for transfers people make by hand. */
interface IReceivingAccount {
  readonly bankName: string;
  readonly accountNumber: string;
  readonly accountHolder: string;
}

/** `null` unless every part is set, and for the made-up account of development: nobody may be told to pay there. */
export const receivingAccount = ({
  SHOP_BANK_NAME: bankName,
  SHOP_BANK_ACCOUNT: accountNumber,
  SHOP_BANK_HOLDER: accountHolder,
}: Pick<Env, 'SHOP_BANK_NAME' | 'SHOP_BANK_ACCOUNT' | 'SHOP_BANK_HOLDER'>): IReceivingAccount | null => {
  if (!bankName || !accountNumber || !accountHolder) return null;
  const isMadeUp = /demo/i.test(`${bankName} ${accountHolder}`);
  return isMadeUp ? null : { bankName, accountNumber, accountHolder };
};
