'use client';

import { useTranslations } from 'next-intl';
import { type RefObject, useEffect, useId, useRef, useState } from 'react';
import { shortConditionLabel } from '@/features/catalog/product-card';
import { useShopFormat } from '@/lib/use-shop-format';
import type { IItemChoice } from '../catalog-choices';
import { ServiceIcon } from '../components/service-icon';
import { scrollBehavior } from '../scroll-behavior';
import { expectedPriceOf, type IUnitDraft, sideOf, type TradeInService } from '../trade-in';

const GAP_PX = 10;
const USUAL_NAV_HEIGHT = 72;

/** On a phone the summary is below the list: whether the way to it helps, and where it stays clear of the menu. */
const useTrack = (root: RefObject<HTMLElement | null>) => {
  const [isShown, setIsShown] = useState(false);
  const [navHeight, setNavHeight] = useState(USUAL_NAV_HEIGHT);

  useEffect(() => {
    const summary = root.current;
    const basket = summary?.closest('.qv');
    if (!summary || !basket) return undefined;
    const visible = new Map<Element, boolean>();
    const seen = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) visible.set(target, isIntersecting);
        setIsShown(visible.get(basket) === true && visible.get(summary) !== true);
      },
      { rootMargin: '-80px 0px -100px 0px' },
    );
    seen.observe(summary);
    seen.observe(basket);
    const nav = document.querySelector('.mu-mobile-nav');
    const resized = new ResizeObserver(() => {
      setNavHeight(nav?.getBoundingClientRect().height ?? 0);
    });
    if (nav) resized.observe(nav);
    return () => {
      seen.disconnect();
      resized.disconnect();
    };
  }, [root]);

  return { isShown, bottom: navHeight + GAP_PX };
};

const TRADE_TOTALS = { customerPays: 'youPay', shopPays: 'shopPays', even: 'exchange' } as const;

/** What the total says and how much it is, as far as the shop knows the prices. */
const useTotal = (service: TradeInService, drafts: readonly IUnitDraft[], items: readonly IItemChoice[]) => {
  const t = useTranslations('serviceForm.summary');
  const { money } = useShopFormat();
  const prices = drafts.map((draft) => expectedPriceOf(service, draft)).filter((price) => price !== null);
  const pending = drafts.filter(({ match }) => match === undefined).length;
  const subtotalVnd = prices.reduce((sum, price) => sum + price, 0);
  const itemsVnd = items.reduce((sum, { memberPriceVnd }) => sum + memberPriceVnd, 0);
  const isAllPriced = prices.length === drafts.length;
  const known = { priced: prices.length, pending, unpriced: drafts.length - prices.length - pending };
  const amounts = { ...known, subtotalVnd, itemsVnd, isAllPriced };

  if (service === 'trade' && isAllPriced && items.length > 0) {
    const differenceVnd = itemsVnd - subtotalVnd;
    const side = sideOf(differenceVnd);
    const value = side === 'even' ? t('even') : money(Math.abs(differenceVnd));
    return { ...amounts, label: t(TRADE_TOTALS[side]), value };
  }
  if (isAllPriced)
    return { ...amounts, label: t(service === 'pawn' ? 'pawnTotal' : 'buybackTotal'), value: money(subtotalVnd) };
  if (prices.length > 0)
    return { ...amounts, label: t('subtotal', { count: prices.length }), value: money(subtotalVnd) };
  return pending > 0
    ? { ...amounts, label: t('checkingConditions'), value: t('checkingPrices') }
    : { ...amounts, label: t('afterInspection'), value: t('shopWillQuote') };
};

export interface IBasketSummaryIslandProps {
  readonly service: TradeInService;
  readonly drafts: readonly IUnitDraft[];
  readonly items: readonly IItemChoice[];
  readonly canContinue: boolean;
  /** The step with the photos is open. */
  readonly isRequesting: boolean;
  readonly onContinue: () => void;
  readonly onEdit: (key: string) => void;
}

/** The units of a new request, what the shop expects to pay for them, and what is missing to go on. */
export const BasketSummaryIsland = ({
  service,
  drafts,
  items,
  canContinue,
  isRequesting,
  onContinue,
  onEdit,
}: IBasketSummaryIslandProps) => {
  const t = useTranslations('serviceForm.summary');
  const tForm = useTranslations('serviceForm');
  const tBasket = useTranslations('serviceBasket');
  const { money } = useShopFormat();
  const id = useId();
  const root = useRef<HTMLElement>(null);
  const { isShown, bottom } = useTrack(root);
  const total = useTotal(service, drafts, items);
  const isReady = canContinue && total.pending === 0;

  const conditionOf = ({ match, conditionIds }: IUnitDraft): string => {
    if (match && match.labels.length > 0) return match.labels.map(shortConditionLabel).join(' · ');
    return conditionIds.length > 0 ? t('conditionCount', { count: conditionIds.length }) : tForm('noIssues');
  };
  const priceTextOf = (draft: IUnitDraft): string => {
    if (draft.match === undefined) return t('checking');
    const priceVnd = expectedPriceOf(service, draft);
    return priceVnd === null ? t('awaitsQuote') : money(priceVnd);
  };
  const nextStep = (): string => {
    if (drafts.length === 0) return t('nextAdd');
    if (drafts.some(({ name }) => !name.trim())) return t('nextName');
    return t(service === 'trade' && items.length === 0 ? 'nextItem' : 'nextSend');
  };
  const reveal = (): void => {
    root.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    root.current?.querySelector<HTMLElement>('h3')?.focus({ preventScroll: true });
  };
  const knownText = total.priced > 0 ? `${t('priced')}: ${money(total.subtotalVnd)}` : undefined;

  return (
    <>
      <aside ref={root} className={`qv-result${isReady ? ' is-ready' : ''}`} aria-labelledby={id}>
        <header className="qv-summary-heading">
          <h3 id={id} tabIndex={-1}>
            {t('title')}
          </h3>
          <span>{t('models', { count: drafts.length })}</span>
        </header>
        <ol className="qv-summary-steps" aria-label={t('steps')}>
          <li aria-current={isRequesting ? undefined : 'step'}>
            <span>{isRequesting ? <ServiceIcon name="check" size={12} /> : '1'}</span>
            {t('stepModels')}
          </li>
          <li aria-current={isRequesting ? 'step' : undefined}>
            <span>2</span>
            {t('stepPhotos')}
          </li>
        </ol>
        {drafts.length === 0 ? (
          <p className="qv-summary-empty">{t('empty')}</p>
        ) : (
          <>
            <ol className="qv-summary-items" aria-label={t('yourModels')}>
              {drafts.map((draft, index) => {
                const name = draft.name.trim();
                return (
                  <li key={draft.key}>
                    <button
                      type="button"
                      className={`qv-summary-item${name ? '' : ' needs-name'}`}
                      onClick={() => {
                        onEdit(draft.key);
                      }}
                      aria-label={`${t('edit')} ${name || `${t('model')} ${String(index + 1)}`}`}
                    >
                      <span className="qv-summary-index">{index + 1}</span>
                      <span className="qv-summary-copy">
                        <strong>{name || t('nameNeeded')}</strong>
                        <small>
                          {draft.itemType === 'new' ? 'New' : '2hand'} · {conditionOf(draft)}
                          {draft.note.trim() ? ` · ${t('hasNote')}` : null}
                        </small>
                      </span>
                      <span
                        className={`qv-summary-price${expectedPriceOf(service, draft) === null ? ' is-pending' : ''}`}
                      >
                        {priceTextOf(draft)}
                        <small>{t('edit')}</small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            {service === 'trade' && (
              <section className="qv-summary-trade">
                <h4>{t('shopItems')}</h4>
                {items.length > 0 ? (
                  <ul>
                    {items.map((item) => (
                      <li key={item.id}>
                        <span>{item.name}</span>
                        <strong>{money(item.memberPriceVnd)}</strong>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>{t('chooseItem')}</p>
                )}
              </section>
            )}
            <div className="qv-summary-total" role="status" aria-live="polite">
              <span>{total.label}</span>
              <strong>{total.value}</strong>
              {total.unpriced > 0 && (
                <p className="qv-summary-quote">
                  {t('unpriced', { count: total.unpriced })}
                  {total.priced > 0 ? ` ${t('notInSubtotal')}` : null}
                </p>
              )}
              {total.pending > 0 && <p>{t('pending', { count: total.pending })}</p>}
              {service === 'trade' && items.length > 0 && (
                <dl>
                  <div>
                    <dt>{t('shopItemsPrice')}</dt>
                    <dd>{money(total.itemsVnd)}</dd>
                  </div>
                  <div>
                    <dt>{t('pricedModels')}</dt>
                    <dd>{total.priced > 0 ? money(total.subtotalVnd) : '—'}</dd>
                  </div>
                </dl>
              )}
            </div>
            <p className="qv-summary-note">
              {tBasket(`${service}.note`)}
              {service === 'trade' && !total.isAllPriced ? ` ${t('differenceLater')}` : null}
            </p>
          </>
        )}
        <button type="button" className="qv-cta" disabled={!isReady} onClick={onContinue}>
          {t(isRequesting ? 'viewPhotos' : 'continue')}
          <ServiceIcon name="arrow" size={17} />
        </button>
        <p className="qv-summary-next">{nextStep()}</p>
      </aside>
      {drafts.length > 0 && (
        <button type="button" className="qv-mobile-track" hidden={!isShown} style={{ bottom }} onClick={reveal}>
          <span>
            <strong>
              {t('models', { count: drafts.length })}
              {total.unpriced > 0 ? ` · ${t('trackQuotes', { count: total.unpriced })}` : null}
            </strong>
            <small>{knownText ?? t(total.pending > 0 ? 'checkingPrices' : 'shopWillQuote')}</small>
          </span>
          <b>
            {t('open')} <ServiceIcon name="arrow" size={15} />
          </b>
        </button>
      )}
    </>
  );
};
