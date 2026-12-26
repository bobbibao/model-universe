import { holdSteps } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useCallback, useEffect, useState } from 'react';
import { LineIcon } from '@/components/icons/line-icon';
import { StoreDialog } from '@/components/dialogs/store-dialog';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { useRouter } from '@/i18n/navigation';
import { useRequestKey } from '@/hooks/use-request-key';
import { useShopFormat } from '@/hooks/use-shop-format';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { type HoldQuote, holdPath } from '../utils/hold';
import '../styles/hold-dialog.css';

const CODE_MAX = 64;
const WIDTH_PX = 580;

interface IHeldProduct {
  readonly productId: number;
  readonly quantity: number;
}

/** The code that saves this customer the most, or none: then the plain price is still right. */
const bestCodeFor = async (item: IHeldProduct): Promise<string> => {
  try {
    const body = { items: [item], codes: [], shippingFeeVnd: 0 };
    const { bestCode } = await answerOf(visitorApi().POST('/api/v1/vouchers/evaluate', { body }));
    return bestCode ?? '';
  } catch {
    return '';
  }
};

interface IPricedQuote extends HoldQuote {
  /** The code this price is for; `null` without one that counts. */
  readonly couponCode: string | null;
}

const useHoldQuote = ({ productId, quantity }: IHeldProduct) => {
  const t = useTranslations('holdDialog');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [quote, setQuote] = useState<IPricedQuote>();
  const [coupon, setCoupon] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  const ask = useCallback(
    async (typed: string): Promise<void> => {
      const code = typed.trim().toUpperCase();
      setIsAsking(true);
      setHasFailed(false);
      try {
        const body = { productId, quantity, ...(code === '' ? {} : { couponCode: code }) };
        const answer = await answerOf(visitorApi().POST('/api/v1/reservations/quote', { body }));
        const { voucherRefusal } = answer;
        setQuote({ ...answer, couponCode: code === '' || voucherRefusal !== null ? null : code });
        if (voucherRefusal === null) return;
        const key = `couponRefusals.${voucherRefusal}`;
        notify({ tone: 'danger', title: t(t.has(key) ? key : 'couponRefusals.other', { code }) });
      } catch (error) {
        setHasFailed(true);
        notify({ tone: 'danger', title: problemText(error) });
      } finally {
        setIsAsking(false);
      }
    },
    [productId, quantity, notify, problemText, t],
  );

  // It starts from the best code the customer has, so the deposit is of the price the product page shows.
  useEffect(() => {
    let isOpen = true;
    void bestCodeFor({ productId, quantity }).then((best) => {
      if (!isOpen) return;
      setCoupon(best);
      void ask(best);
    });
    return () => {
      isOpen = false;
    };
  }, [ask, productId, quantity]);

  return { quote, coupon, setCoupon, isAsking, hasFailed, ask };
};

interface IProductProps {
  readonly name: string;
  readonly imageUrl: string | null;
  readonly unitPriceVnd: number | undefined;
  readonly quantity: number;
}

const Product = ({ name, imageUrl, unitPriceVnd, quantity }: IProductProps) => {
  const t = useTranslations('holdDialog');
  const { money } = useShopFormat();
  const [isPhotoGone, setIsPhotoGone] = useState(false);
  return (
    <div className="hold-product">
      {imageUrl && !isPhotoGone ? (
        <img
          src={imageUrl}
          alt=""
          className="hold-product-photo"
          onError={() => {
            setIsPhotoGone(true);
          }}
        />
      ) : (
        <span className="hold-product-photo" aria-hidden="true">
          <LineIcon name="box" size={22} />
        </span>
      )}
      <div>
        <strong>{name}</strong>
        <span>
          {t('quantity', { count: quantity })}
          {unitPriceVnd ? ` · ${money(unitPriceVnd)}` : ''}
        </span>
      </div>
    </div>
  );
};

const Deposit = ({ quote, isBusy }: { readonly quote: HoldQuote; readonly isBusy: boolean }) => {
  const t = useTranslations('holdDialog');
  const { money } = useShopFormat();
  return (
    <section className={`hold-deposit${isBusy ? ' is-busy' : ''}`} aria-live="polite">
      <div className="hold-deposit-head">
        <span>{t('minimum')}</span>
        <span className="hold-days">{t('holdFor', { days: holdSteps(quote.totalVnd)[0]?.days ?? 0 })}</span>
      </div>
      <strong className="hold-deposit-amount">{money(quote.minimumInitialVnd)}</strong>
      <dl className="hold-deposit-lines">
        {quote.discountVnd > 0 && (
          <>
            <div>
              <dt>{t('merchandise')}</dt>
              <dd>{money(quote.merchandiseVnd)}</dd>
            </div>
            <div className="is-saving">
              <dt>{t('discount')}</dt>
              <dd>−{money(quote.discountVnd)}</dd>
            </div>
          </>
        )}
        <div>
          <dt>{t('total')}</dt>
          <dd>{money(quote.totalVnd)}</dd>
        </div>
      </dl>
    </section>
  );
};

const Bands = ({ totalVnd }: Pick<HoldQuote, 'totalVnd'>) => {
  const t = useTranslations('holdDialog');
  const { money } = useShopFormat();
  return (
    <section className="hold-bands" aria-labelledby="hold-bands-title">
      <h3 id="hold-bands-title">{t('bandsTitle')}</h3>
      <ol>
        {holdSteps(totalVnd).map(({ fromPercent, depositVnd, days }, index) => (
          <li key={fromPercent} className={index === 0 ? 'is-first' : undefined}>
            <span className="hold-band-share">{t('bandFrom', { percent: fromPercent })}</span>
            <span className="hold-band-amount">{money(depositVnd)}</span>
            <span className="hold-band-days">{t('days', { days })}</span>
          </li>
        ))}
        <li>
          <span className="hold-band-share">100%</span>
          <span className="hold-band-amount">{money(totalVnd)}</span>
          <span className="hold-band-days">{t('paidInFull')}</span>
        </li>
      </ol>
      <p className="hold-note">{t('note')}</p>
    </section>
  );
};

interface ICouponProps {
  readonly coupon: string;
  readonly appliedCode: string | null;
  readonly isBusy: boolean;
  readonly onCoupon: (coupon: string) => void;
  readonly onApply: () => void;
}

const Coupon = ({ coupon, appliedCode, isBusy, onCoupon, onApply }: ICouponProps) => {
  const t = useTranslations('holdDialog');
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="hold-coupon">
      {isOpen ? (
        <div className="hold-coupon-row">
          <input
            type="text"
            value={coupon}
            placeholder={t('couponPlaceholder')}
            aria-label={t('couponPlaceholder')}
            maxLength={CODE_MAX}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            autoFocus
            onChange={(event) => {
              onCoupon(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              onApply();
            }}
          />
          <button type="button" disabled={isBusy || coupon.trim() === ''} onClick={onApply}>
            {isBusy ? t('couponApplying') : t('couponApply')}
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="hold-link"
          onClick={() => {
            setIsOpen(true);
          }}
        >
          {appliedCode === null ? t('couponToggle') : t('couponApplied', { code: appliedCode })}
        </button>
      )}
    </div>
  );
};

export interface IHoldRequestDialogProps extends IHeldProduct {
  readonly productName: string;
  readonly productImage: string | null;
  readonly unitPriceVnd?: number;
  readonly onClose: () => void;
}

/**
 * Asks for a hold on the page of a product: the smallest deposit, how long each larger one holds the goods, a code,
 * the terms and the request. The page needs the texts `holdDialog` and `refusals`.
 */
export const HoldRequestDialog = ({
  productId,
  quantity,
  productName,
  productImage,
  unitPriceVnd,
  onClose,
}: IHoldRequestDialogProps) => {
  const t = useTranslations('holdDialog');
  const router = useRouter();
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const withKey = useRequestKey();
  const { quote, coupon, setCoupon, isAsking, hasFailed, ask } = useHoldQuote({ productId, quantity });
  const [isSending, setIsSending] = useState(false);
  const [isAccepted, setIsAccepted] = useState(false);
  const isBusy = isAsking || isSending;

  const submit = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    if (!quote?.canBeHeld || !isAccepted) return;
    const { couponCode, ruleVersion: termsVersion, totalVnd: expectedTotalVnd } = quote;
    const wish = { productId, quantity, couponCode, expectedTotalVnd, termsVersion };
    setIsSending(true);
    try {
      const { id } = await withKey(wish, (requestKey) =>
        answerOf(visitorApi().POST('/api/v1/reservations', { body: { ...wish, termsAccepted: true, requestKey } })),
      );
      router.push(holdPath(id));
      onClose();
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
      // The price or the stock may be others by now.
      void ask(couponCode ?? '');
    } finally {
      setIsSending(false);
    }
  };

  const foot = quote ? (
    <div className="hold-foot">
      <label className="hold-accept">
        <input
          type="checkbox"
          required
          form="hold-request-form"
          checked={isAccepted}
          onChange={(event) => {
            setIsAccepted(event.target.checked);
          }}
        />
        <span>{t('accept')}</span>
      </label>
      <button
        type="submit"
        form="hold-request-form"
        className="hold-submit"
        disabled={isBusy || !quote.canBeHeld || !isAccepted}
      >
        {isBusy ? t('submitting') : t('submit')}
        {!isBusy && <LineIcon name="arrow" size={18} />}
      </button>
    </div>
  ) : undefined;

  return (
    <StoreDialog
      title={t('title')}
      subtitle={t('subtitle')}
      onClose={onClose}
      width={WIDTH_PX}
      className="hold-dialog"
      footer={foot}
    >
      <form id="hold-request-form" onSubmit={(event) => void submit(event)} className="hold-content">
        <Product name={productName} imageUrl={productImage} unitPriceVnd={unitPriceVnd} quantity={quantity} />
        {hasFailed && (
          <div role="alert" className="hold-alert">
            <span>{t('failed')}</span>
            <button type="button" onClick={() => void ask(coupon)}>
              {t('retry')}
            </button>
          </div>
        )}
        {!quote && !hasFailed && (
          <div className="hold-skeleton" aria-hidden="true">
            <span />
            <span />
          </div>
        )}
        {quote && (
          <>
            <Deposit quote={quote} isBusy={isBusy} />
            <Bands totalVnd={quote.totalVnd} />
            <Coupon
              coupon={coupon}
              appliedCode={quote.discountVnd > 0 ? quote.couponCode : null}
              isBusy={isBusy}
              onCoupon={setCoupon}
              onApply={() => void ask(coupon)}
            />
            <details className="hold-terms">
              <summary>
                {t('terms')}
                <span aria-hidden="true" />
              </summary>
              <p>{quote.terms}</p>
            </details>
            {!quote.canBeHeld && (
              <p role="status" className="hold-blocked">
                {t('blocked')}
              </p>
            )}
          </>
        )}
      </form>
    </StoreDialog>
  );
};
