'use client';

import { Button, Icon, Input, Modal } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import type { IBagItem } from '@/features/bag/bag';
import { Notice } from '@/features/session/components/notice';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { VoucherOption } from '../checkout';
import { ChoiceCards, type IChoice } from '../components/choice-cards';
import { SectionCard } from '../components/section-card';
import type { IChosenCodes, PricedBag } from '../use-priced-bag';

const CODE_MAX = 64;
const NO_CODE = '-';
const KINDS = ['discount', 'freeship'] as const;
const CHOICE_OF = { discount: 'coupon', freeship: 'freeship' } as const;

/** Why a code does not fit this bag, in the words of the page. */
const useWhyNot = (): ((option: VoucherOption) => string | null) => {
  const t = useTranslations('checkout');
  const { money } = useShopFormat();
  return ({ refusal, missingVnd }) => {
    if (refusal === null) return null;
    if (missingVnd > 0) return t('voucherMissing', { amount: money(missingVnd) });
    return t(t.has(`voucherRefusals.${refusal}`) ? `voucherRefusals.${refusal}` : 'voucherRefusals.other');
  };
};

export interface IVoucherSectionIslandProps {
  readonly items: readonly IBagItem[];
  readonly bag: PricedBag;
  readonly codes: IChosenCodes;
  readonly onChange: (codes: IChosenCodes) => void;
  /** Without a fee there is nothing for a shipping code to pay. */
  readonly hasShippingFee: boolean;
}

export const VoucherSectionIsland = ({ items, bag, codes, onChange, hasShippingFee }: IVoucherSectionIslandProps) => {
  const t = useTranslations('checkout');
  const { money, date } = useShopFormat();
  const problemText = useAccountProblem();
  const whyNot = useWhyNot();
  const [isOpen, setIsOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const [problem, setProblem] = useState<string>();
  const { quote, vouchers, couponCode, freeshipCode, shippingFeeVnd } = bag;
  const options = vouchers?.options ?? [];
  const chosen = { discount: couponCode, freeship: freeshipCode };

  const choicesOf = (kind: (typeof KINDS)[number]): readonly IChoice<string>[] => [
    ...options
      .filter(({ benefitType }) => benefitType === kind)
      .map((option) => {
        const reason = whyNot(option);
        return {
          value: option.code,
          label: `${option.title} · ${option.code}`,
          hint: [
            reason ?? (option.discountVnd > 0 ? t('voucherSaves', { amount: money(option.discountVnd) }) : null),
            t('voucherUntil', { date: date(option.expiresAt) }),
          ]
            .filter(Boolean)
            .join(' · '),
          isDisabled: reason !== null,
        };
      }),
    { value: NO_CODE, label: t('noVoucher') },
  ];

  const applyTyped = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    const code = typed.trim().toUpperCase();
    if (code === '') return;
    setIsChecking(true);
    setProblem(undefined);
    try {
      const body = { items: [...items], codes: [code], shippingFeeVnd };
      const answer = await answerOf(visitorApi().POST('/api/v1/vouchers/evaluate', { body }));
      const option = answer.options.find((candidate) => candidate.code.toUpperCase() === code);
      const reason = option ? whyNot(option) : t('voucherRefusals.COUPON_NOT_FOUND');
      if (!option || reason !== null) {
        setProblem(reason ?? undefined);
        return;
      }
      onChange({
        ...codes,
        [CHOICE_OF[option.benefitType]]: option.code,
        typed: [...new Set([...codes.typed, option.code])],
      });
      setTyped('');
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setIsChecking(false);
    }
  };

  const savings = {
    discount: quote?.voucherDiscountVnd ?? 0,
    freeship: quote?.shippingDiscountVnd ?? 0,
  };

  const appliedText = (kind: (typeof KINDS)[number]): string => {
    const code = chosen[kind];
    if (kind === 'freeship' && !hasShippingFee) return t('voucherNoFee');
    if (code === null) return t('noVoucherApplied');
    return savings[kind] > 0
      ? t('voucherApplied', { code, amount: money(savings[kind]) })
      : t('voucherUnused', { code });
  };

  return (
    <SectionCard
      title={t('vouchers')}
      action={
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setIsOpen(true);
          }}
        >
          <Icon name="ticket" size={17} />
          {t('chooseVoucher')}
        </Button>
      }
    >
      <ul className="space-y-2 text-sm">
        {KINDS.map((kind) => (
          <li key={kind} className="flex items-baseline justify-between gap-4">
            <span className="text-ink-muted">{t(`voucherKinds.${kind}`)}</span>
            <span className="text-right font-medium wrap-anywhere text-ink">{appliedText(kind)}</span>
          </li>
        ))}
      </ul>

      <Modal
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        title={t('chooseVoucher')}
        closeLabel={t('close')}
        size="lg"
        footer={
          <Button
            type="button"
            onClick={() => {
              setIsOpen(false);
            }}
          >
            {t('done')}
          </Button>
        }
      >
        <form
          onSubmit={(event) => {
            void applyTyped(event);
          }}
          className="flex gap-2"
        >
          <Input
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value);
            }}
            aria-label={t('typeVoucher')}
            placeholder={t('typeVoucher')}
            maxLength={CODE_MAX}
            autoCapitalize="characters"
            autoComplete="off"
          />
          <Button type="submit" variant="secondary" isLoading={isChecking} className="shrink-0">
            {t('apply')}
          </Button>
        </form>
        {problem === undefined ? null : (
          <Notice tone="danger" className="mt-3">
            {problem}
          </Notice>
        )}
        <div className="mt-6 space-y-6">
          {KINDS.map((kind) => (
            <ChoiceCards
              key={kind}
              legend={t(`voucherKinds.${kind}`)}
              choices={choicesOf(kind)}
              value={chosen[kind] ?? NO_CODE}
              onChange={(code) => {
                onChange({ ...codes, [CHOICE_OF[kind]]: code === NO_CODE ? null : code });
              }}
            />
          ))}
        </div>
      </Modal>
    </SectionCard>
  );
};
