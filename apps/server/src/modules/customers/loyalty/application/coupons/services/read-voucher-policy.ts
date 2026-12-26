import { DEFAULT_VOUCHER_POLICY, type IVoucherPolicy, parseVoucherPolicy } from '@mu/domain';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IShopRecords } from '../ports/shop-records.interface.js';

/** A record is checked when it is approved; checking again keeps one changed by hand from loosening the guard. */
export const readVoucherPolicy = async (
  records: IShopRecords,
  transaction?: ITransaction,
): Promise<{ readonly policy: IVoucherPolicy; readonly version: number | null }> => {
  const record = await records.findVoucherPolicy(transaction);
  if (!record) return { policy: DEFAULT_VOUCHER_POLICY, version: null };
  try {
    return { policy: parseVoucherPolicy(record.settings), version: record.version };
  } catch {
    return { policy: DEFAULT_VOUCHER_POLICY, version: record.version };
  }
};
