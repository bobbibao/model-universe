'use client';

import { Button, Checkbox, EmptyState, FormField, Image, Input, QuantityStepper, Skeleton } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { useAccount } from '@/features/account/islands/account-gate.island';
import { useShownProblem } from '@/features/account/use-account-problem';
import { useSending } from '@/features/account/use-sending';
import { AmountList } from '@/features/checkout/components/amount-list';
import { SectionCard } from '@/features/checkout/components/section-card';
import { useAsked } from '@/features/checkout/use-asked';
import { Notice } from '@/features/session/components/notice';
import { Link, useRouter } from '@/i18n/navigation';
import { useRequestKey } from '@/lib/use-request-key';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { HoldTerms } from '../components/hold-terms';
import { HoldSteps } from '../components/hold-steps';
import { holdPath, MAX_HOLD_QUANTITY } from '../hold';

const CODE_MAX = 64;

interface IHoldableProduct {
  readonly id: number;
  readonly slug: string;
  readonly name: string;
  readonly imageUrl: string;
  readonly stock: number;
}

export interface IHoldRequestIslandProps {
  readonly product: IHoldableProduct;
  readonly quantity: number;
}

/** What holding a model costs and for how long, the terms, and the request itself. */
export const HoldRequestIsland = ({ product, quantity: wanted }: IHoldRequestIslandProps) => {
  const t = useTranslations('holds');
  const { id: customerId } = useAccount();
  const router = useRouter();
  const { money } = useShopFormat();
  const withKey = useRequestKey();
  const { isSending, problem, send } = useSending();
  const { id: productId, slug, name, imageUrl, stock } = product;
  const most = Math.max(1, Math.min(stock, MAX_HOLD_QUANTITY));
  const [quantity, setQuantity] = useState(Math.min(wanted, most));
  /** `undefined` leaves the choice to the shop: the code that saves the most. */
  const [code, setCode] = useState<string | null>();
  const [typed, setTyped] = useState('');
  const [isAccepted, setIsAccepted] = useState(false);

  const vouchers = useAsked({ customerId, items: [{ productId, quantity }] }, ({ items }) =>
    answerOf(visitorApi().POST('/api/v1/vouchers/evaluate', { body: { items, codes: [], shippingFeeVnd: 0 } })),
  );
  const couponCode = code === undefined ? (vouchers.answer?.bestCode ?? null) : code;
  // Without the vouchers the plain price is still right.
  const isCodeKnown = code !== undefined || !vouchers.isAsking;
  const request = { productId, quantity, couponCode };
  const {
    answer: quote,
    error,
    isAsking,
    askAgain,
  } = useAsked(isCodeKnown ? { customerId, body: request } : null, ({ body }) =>
    answerOf(visitorApi().POST('/api/v1/reservations/quote', { body })),
  );
  const quoteProblem = useShownProblem(isAsking ? undefined : error);

  const applyCode = (event: SyntheticEvent): void => {
    event.preventDefault();
    setCode(typed.trim().toUpperCase() || null);
  };

  const submit = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    if (!quote || !isAccepted) return;
    await send(async () => {
      const wish = { ...request, expectedTotalVnd: quote.totalVnd, termsVersion: quote.ruleVersion };
      try {
        const { id } = await withKey(wish, (requestKey) =>
          answerOf(visitorApi().POST('/api/v1/reservations', { body: { ...wish, termsAccepted: true, requestKey } })),
        );
        router.push(holdPath(id));
      } catch (refused) {
        // The price or the stock may be others by now.
        askAgain();
        throw refused;
      }
    });
  };

  if (stock < 1)
    return (
      <EmptyState
        iconName="alert"
        title={t('soldOut', { name })}
        action={
          <Button asChild>
            <Link href="/cua-hang">{t('findModel')}</Link>
          </Button>
        }
      />
    );

  const refusal = quote?.voucherRefusal ?? null;
  const refusalKey = `couponRefusals.${String(refusal)}`;

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
      <div className="min-w-0 space-y-6">
        <SectionCard title={t('requestTitle')}>
          <div className="flex items-start gap-4">
            <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-control border border-ivory-line bg-paper">
              <Image src={imageUrl} alt="" fit="contain" isFill sizes="80px" className="p-1" />
            </span>
            <div className="min-w-0 space-y-3">
              <Link
                href={`/san-pham/${slug}`}
                className="block font-semibold wrap-anywhere text-navy-950 hover:text-brand"
              >
                {name}
              </Link>
              <QuantityStepper
                value={quantity}
                min={1}
                max={most}
                quantityLabel={t('quantity')}
                decreaseLabel={t('decrease')}
                increaseLabel={t('increase')}
                onValueChange={setQuantity}
              />
            </div>
          </div>
          <p className="mt-4 text-sm leading-6 text-muted">{t('requestIntro')}</p>
        </SectionCard>
        {quote ? <HoldSteps totalVnd={quote.totalVnd} /> : <Skeleton className="h-72 rounded-card" />}
      </div>

      <SectionCard title={t('priceTitle')}>
        {quoteProblem === undefined ? null : (
          <Notice tone="danger" className="mb-4">
            <p>{quoteProblem}</p>
            <button type="button" onClick={askAgain} className="min-h-11 cursor-pointer font-semibold underline">
              {t('retry')}
            </button>
          </Notice>
        )}
        <form className="mb-5 flex items-end gap-2" onSubmit={applyCode}>
          <FormField label={t('couponCode')} className="min-w-0 grow">
            {({ hasError, ...attrs }) => (
              <Input
                {...attrs}
                hasError={hasError}
                value={typed}
                maxLength={CODE_MAX}
                autoCapitalize="characters"
                autoComplete="off"
                placeholder={couponCode ?? undefined}
                onChange={(event) => {
                  setTyped(event.target.value);
                }}
              />
            )}
          </FormField>
          <Button type="submit" variant="secondary" className="shrink-0">
            {t('applyCode')}
          </Button>
        </form>
        {refusal === null ? null : (
          <Notice tone="danger" className="mb-4">
            {t(t.has(refusalKey) ? refusalKey : 'couponRefusals.other', { code: couponCode ?? '' })}{' '}
            {t('couponOtherwise')}
          </Notice>
        )}
        {quote ? (
          <form className="space-y-5" onSubmit={(event) => void submit(event)}>
            <AmountList
              rows={[
                { key: 'goods', label: t('merchandise'), value: money(quote.merchandiseVnd) },
                ...(quote.discountVnd > 0
                  ? [
                      {
                        key: 'discount',
                        label: t('discount', { code: couponCode ?? '' }),
                        value: `−${money(quote.discountVnd)}`,
                        tone: 'saving' as const,
                      },
                    ]
                  : []),
                { key: 'total', label: t('amounts.holdValue'), value: money(quote.totalVnd), tone: 'total' },
                { key: 'minimum', label: t('minimum'), value: money(quote.minimumInitialVnd) },
              ]}
            />
            <details className="text-sm">
              <summary className="min-h-11 cursor-pointer content-center font-semibold text-ink">{t('terms')}</summary>
              <HoldTerms version={quote.ruleVersion} text={quote.terms} />
            </details>
            <Checkbox
              checked={isAccepted}
              onCheckedChange={(checked) => {
                setIsAccepted(checked === true);
              }}
              label={t('accept')}
            />
            {quote.canBeHeld ? null : <Notice tone="danger">{t('notHoldable')}</Notice>}
            {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
            <Button
              type="submit"
              className="w-full"
              isLoading={isSending}
              disabled={
                isAsking ||
                quoteProblem !== undefined ||
                !isCodeKnown ||
                !isAccepted ||
                !quote.canBeHeld ||
                refusal !== null
              }
            >
              {t('sendRequest')}
            </Button>
          </form>
        ) : null}
        {!quote && quoteProblem === undefined ? <Skeleton className="h-48 rounded-card" /> : null}
      </SectionCard>
    </div>
  );
};
