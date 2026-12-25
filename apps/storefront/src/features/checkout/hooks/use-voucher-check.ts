'use client';

import { useTranslations } from 'next-intl';
import type { IBagItem } from '@/features/bag/utils/bag';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { VoucherOption } from '../utils/checkout';

/** What the page of the bag calls the codes of a link to it. */
export const CODE_PARAMS = { discount: 'coupon', freeship: 'freeship' } as const;

/** The bag with this code chosen. */
export const bagPathWith = ({ benefitType, code }: Pick<VoucherOption, 'benefitType' | 'code'>): string =>
  `/cart?${new URLSearchParams({ [CODE_PARAMS[benefitType]]: code }).toString()}`;

type VoucherCheck =
  { readonly option: VoucherOption; readonly refusal?: never } | { readonly option?: never; readonly refusal: string };

export const useVoucherCheck = () => {
  const t = useTranslations('checkout');
  const { money } = useShopFormat();

  /** Why a code does not fit this bag, in the words of the page. */
  const whyNot = ({ refusal, missingVnd }: VoucherOption): string | null => {
    if (refusal === null) return null;
    if (missingVnd > 0) return t('voucherMissing', { amount: money(missingVnd) });
    return t(t.has(`voucherRefusals.${refusal}`) ? `voucherRefusals.${refusal}` : 'voucherRefusals.other');
  };

  /** Asks the shop about one typed code. */
  const check = async (typed: string, items: readonly IBagItem[], shippingFeeVnd: number): Promise<VoucherCheck> => {
    const code = typed.trim().toUpperCase();
    const body = { items: [...items], codes: [code], shippingFeeVnd };
    const { options } = await answerOf(visitorApi().POST('/api/v1/vouchers/evaluate', { body }));
    const option = options.find((candidate) => candidate.code.toUpperCase() === code);
    if (!option) return { refusal: t('voucherRefusals.COUPON_NOT_FOUND') };
    const refusal = whyNot(option);
    return refusal === null ? { option } : { refusal };
  };

  return { whyNot, check };
};
