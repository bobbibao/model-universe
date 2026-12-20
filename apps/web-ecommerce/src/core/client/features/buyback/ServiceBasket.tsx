'use client';

import ServiceConditionSelector from './ServiceConditionSelector';
import type { ConditionCaseSnapshot } from '@/shared/condition-tree';
import { tierBuyback, buybackMargin } from '@/shared/buyback-pricing';
import { pawnC50 } from '@/shared/pawn-rules';
import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Link from '@/i18n/navigation';
import Api from '@/core/client/api/Api';
import { showToast } from '@/shared/client/utils/toast';
import ProductImage from '@/components/ProductImage';
import { formatVND } from '@/shared/server/utils/utils';
import { memberPrice } from '@/shared/pricing';
import { NEW_ITEM_CONDITION, type ItemCondition } from '@/shared/item-condition';
import type { BuybackEstimate } from '@/shared/buyback-pricing';
import type { PawnEstimate } from '@/shared/pawn-rules';
import type { ReferenceCondition } from '@/shared/sale-pricing';
import type { ProductSummary } from '@/shared/types/product';
import CatalogCombobox from './CatalogCombobox';
import { NEW_CONDITION_VALUE, useConditionPayload, type ConditionValue } from './ConditionFields';
import TextField from '@/components/FormElements/TextField';
import ServiceIcon from './ServiceIcon';
import ServiceSummary from './ServiceSummary';
import { shortConditionLabel, unitConditionLabel } from '@/shared/condition-selection';
import EvidenceUploader, { type UploadedEvidence } from './EvidenceUploader';
import ServiceRequestPanel from './ServiceRequestPanel';
import './quick-valuation.css';

export type ServiceKind = 'sell' | 'trade' | 'pawn';
// New and 2hand are priced on the web; "other" (anything more complicated) is described and quoted by the shop.
type RowCondition = ReferenceCondition;

interface Quote {
  buyback: BuybackEstimate;
  pawn: PawnEstimate;
}
interface Valuation {
  product: { id: number; name: string; brandName: string; imageUrl: string; listPriceVnd: number; modelCode?: string };
  conditions: Record<ReferenceCondition, Quote>;
}
interface Row {
  key: string;
  // Null: a model the shop does not sell, described by the customer.
  product: ProductSummary | null;
  condition: RowCondition;
  valuation?: Valuation | null;
  conditionNodeIds: number[];
  otherCondition: string;
  matchedCase?: ConditionCaseSnapshot | null;
  details: ConditionValue;
  files: UploadedEvidence[];
}

// The plain 2hand unit priced from S 2hand: used, boxed, complete, without defects or repairs.
const PREOWNED_CONDITION: ItemCondition = { ...NEW_ITEM_CONDITION, assemblyState: 'assembled', box: 'opened' };

let nextKey = 0;
const newRow = (product: ProductSummary | null): Row => ({
  key: `row-${++nextKey}`,
  product,
  condition: product?.itemTypeKey ?? 'new',
  conditionNodeIds: product?.conditionNodeIds ?? [],
  otherCondition: '',
  details: NEW_CONDITION_VALUE,
  files: [],
});

// A service page's basket (owner request of 2026-10-26): the customer adds one or more models, chooses New, 2hand or
// Other for each, and sees each price and the total (buyback S − margin, pawn C50, or the trade difference against the
// shop items at member price). Then one request per model is sent with its photos; only "Other" asks for a description.
export default function ServiceBasket({
  kind,
  initialProductId = null,
  onSent,
}: {
  kind: ServiceKind;
  initialProductId?: number | null;
  /** Called after a send; `allSent` is false when a request failed and stays in the basket for another try. */
  onSent: (allSent: boolean) => Promise<void>;
}) {
  const t = useTranslations('serviceBasket'),
    locale = useLocale(),
    conditionLabels = useTranslations('itemCondition');
  const en = locale === 'en';
  const money = (amount: number) => formatVND(amount, locale);
  const [rows, setRows] = useState<Row[]>([]);
  const [items, setItems] = useState<ProductSummary[]>([]);
  const [requesting, setRequesting] = useState(0);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [failures, setFailures] = useState<string[]>([]);
  const keys = useRef(new Map<string, { digest: string; key: string }>());
  const payload = useConditionPayload();

  const update = (key: string, change: Partial<Row>) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...change } : row)));
  const chosen = useRef(new Set<number>());
  const add = (product: ProductSummary | null, name = '') => {
    if (product) chosen.current.add(product.id);
    const row = newRow(product);
    row.details = { ...NEW_CONDITION_VALUE, name };
    setRows((current) => [...current, row]);
  };

  useEffect(() => {
    if (!initialProductId) return;
    Api.get(`/products/${initialProductId}`)
      .then(({ data }) => add(data))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialProductId]);

  // The web price of one row in this service, or null when the shop quotes it.
  const priceOf = (row: Row) => {
    const price = row.matchedCase?.salePriceVnd;
    if (!price || !row.matchedCase?.approvedAt) return null;
    if (kind === 'pawn') return pawnC50(price);
    return price > 100000 && buybackMargin(price) < price ? tierBuyback(price) : null;
  };
  const priced = rows.map(priceOf);

  const copy = {
    sell: { title: t('sell.title'), total: t('sell.total'), action: t('sell.action') },
    trade: { title: t('trade.title'), total: t('trade.total'), action: t('trade.action') },
    pawn: { title: t('pawn.title'), total: t('pawn.total'), action: t('pawn.action') },
  }[kind];
  const named = rows.every((row) => row.product || row.details.name.trim());
  const canRequest = rows.length > 0 && named && (kind !== 'trade' || items.length > 0);

  const send = async () => {
    setBusy(true);
    const failed: string[] = [];
    let needsMore = 0;
    for (const [index, row] of rows.entries()) {
      const reference = row.product ? { name: row.product.name, modelCode: row.product.modelCode ?? null } : null;
      const described = !row.product || !!row.otherCondition.trim();
      // The customer's own words for this unit are the "Mô tả thêm" note; there is no other note field in the basket.
      const built = payload(
        described
          ? { ...row.details, note: row.otherCondition }
          : {
              ...NEW_CONDITION_VALUE,
              condition: row.condition === 'preowned' ? PREOWNED_CONDITION : NEW_ITEM_CONDITION,
            },
        reference,
      );
      const referenceCondition: ReferenceCondition = row.condition === 'preowned' ? 'preowned' : 'new';
      const common = {
        asset: {
          ...built.asset,
          defects:
            [...(row.matchedCase?.labels ?? []), row.otherCondition].filter(Boolean).join('; ') || built.asset.defects,
        },
        evidenceIds: row.files.map((file) => file.id),
        referenceProductId: row.product?.modelFamilyId ? null : (row.product?.id ?? null),
        referenceCondition,
        modelFamilyId: row.product?.modelFamilyId ?? null,
        itemTypeKey: row.condition,
        conditionNodeIds: row.conditionNodeIds,
        otherCondition: row.otherCondition,
      };
      const data =
        kind === 'pawn'
          ? { ...common, issuesDeclared: described }
          : {
              ...common,
              declaredIssues: described ? built.issues : [],
              seriousDamage: described && built.seriousDamage,
              ...(kind === 'trade' && items[index] ? { tradeProductId: items[index].id } : {}),
              confirmations: true,
            };
      const digest = JSON.stringify(data);
      const pending = keys.current.get(row.key);
      const requestKey = pending?.digest === digest ? pending.key : crypto.randomUUID();
      keys.current.set(row.key, { digest, key: requestKey });
      try {
        const response = await Api.post(kind === 'pawn' ? '/pawn' : '/buyback', { ...data, requestKey });
        if (response.data?.status === 'need_more_evidence') needsMore += 1;
      } catch {
        failed.push(row.key);
      }
    }
    setBusy(false);
    setFailures(failed);
    // Sent rows (and their trade items) leave the basket; a failed one stays with its photos for another try under the
    // same request key.
    const kept = rows.map((row) => failed.includes(row.key));
    setItems((current) => current.filter((_, index) => kept[index]));
    setRows((current) => current.filter((row) => failed.includes(row.key)));
    for (const row of rows) if (row.product && !failed.includes(row.key)) chosen.current.delete(row.product.id);
    // Say how many went through; a failed row already shows its own error and stays in the basket.
    // A request sent without the whole-model video is waiting on the customer, not on the shop: say so.
    if (rows.length > failed.length)
      showToast.success(t(needsMore ? 'sentNeedsMore' : 'sent', { count: rows.length - failed.length }));
    if (!failed.length) {
      setRequesting(0);
      setAgreed(false);
    }
    await onSent(!failed.length);
  };

  const ready =
    rows.length > 0 &&
    named &&
    agreed &&
    !busy &&
    uploading === 0 &&
    rows.every((row) => row.files.filter((file) => !file.video).length >= 3);

  return (
    <>
      <section className={`qv is-${kind}`} aria-label={copy.title}>
        <header className="qv-head">
          <span className="qv-kicker">{t(`${kind}.kicker`)}</span>
          <h2>{copy.title}</h2>
          <p>{t('intro')}</p>
        </header>

        <div className="qv-grid">
          <div className="sb-lists">
            <div className="sb-list">
              <h3>{kind === 'trade' ? t('yourModels') : t('models')}</h3>
              {rows.map((row, index) => (
                <article
                  id={`service-${row.key}`}
                  key={row.key}
                  className={`sb-row is-service${!row.product ? ' is-custom-model' : ''}`}
                >
                  <span className="cc-thumb">
                    {row.product && (
                      <ProductImage src={row.product.imageUrl} alt="" sizes="44px" className="object-contain" />
                    )}
                    {!row.product && <ServiceIcon name="box" size={22} />}
                  </span>
                  <div className="sb-row-copy">
                    {row.product ? (
                      <strong>{row.product.name}</strong>
                    ) : (
                      <TextField
                        className="sb-custom-name"
                        id={`${row.key}-name`}
                        name={`modelName-${row.key}`}
                        label={conditionLabels('name')}
                        placeholder={conditionLabels('namePlaceholder')}
                        required
                        autoFocus
                        autoComplete="off"
                        maxLength={255}
                        value={row.details.name}
                        onChange={(event) => update(row.key, { details: { ...row.details, name: event.target.value } })}
                      />
                    )}
                  </div>
                  <span
                    className={`sb-row-price${row.matchedCase === undefined ? ' is-loading' : priced[index] === null ? ' is-quote' : ''}`}
                  >
                    {row.matchedCase === undefined
                      ? en
                        ? 'Checking…'
                        : 'Đang tính…'
                      : priced[index] !== null
                        ? money(priced[index]!)
                        : t('shopQuotes')}
                  </span>
                  <button
                    type="button"
                    className="sb-remove"
                    aria-label={t('remove')}
                    onClick={() => {
                      if (row.product) chosen.current.delete(row.product.id);
                      setRows((current) => current.filter((item) => item.key !== row.key));
                    }}
                  >
                    <ServiceIcon name="close" size={16} />
                  </button>
                  <ServiceConditionSelector
                    kind={kind}
                    familyId={row.product?.modelFamilyId}
                    type={row.condition}
                    ids={row.conditionNodeIds}
                    other={row.otherCondition}
                    onChange={(change) => update(row.key, { ...change, matchedCase: undefined })}
                    onMatch={(matchedCase) => update(row.key, { matchedCase })}
                  />
                </article>
              ))}
              <div className="sb-add-model">
                <CatalogCombobox
                  familyMode
                  label={rows.length ? t('addAnother') : t('addFirst')}
                  value={null}
                  onChange={(product) => product && add(product)}
                  onCreateManual={(name) => add(null, name)}
                />
                <button type="button" className="sb-add-manual" onClick={() => add(null)}>
                  <ServiceIcon name="edit" size={16} />
                  {en ? 'Model outside the catalog' : 'Mẫu không có trong danh mục'}
                </button>
              </div>
            </div>

            {kind === 'trade' && (
              <div className="sb-list">
                <h3>{t('shopItems')}</h3>
                {items.map((item) => (
                  <article key={item.id} className="sb-row">
                    <span className="cc-thumb">
                      <ProductImage src={item.imageUrl} alt="" sizes="44px" className="object-contain" />
                    </span>
                    <div className="sb-row-copy">
                      <strong>{item.name}</strong>
                      <small>
                        {unitConditionLabel(item)} · {t('memberPrice')}
                      </small>
                    </div>
                    <span className="sb-row-price">{money(memberPrice(item.price))}</span>
                    <button
                      type="button"
                      className="sb-remove"
                      aria-label={t('remove')}
                      onClick={() => setItems((current) => current.filter((other) => other.id !== item.id))}
                    >
                      ×
                    </button>
                  </article>
                ))}
                {items.length < Math.max(1, rows.length) ? (
                  <CatalogCombobox
                    label={t('addItem')}
                    value={null}
                    onChange={(product) =>
                      product && !items.some((item) => item.id === product.id) && setItems([...items, product])
                    }
                    showPrice
                    inStockOnly
                  />
                ) : (
                  <p className="service-form-hint">{t('oneItemPerModel')}</p>
                )}
              </div>
            )}
          </div>

          <ServiceSummary
            kind={kind}
            rows={rows.map((row, index) => ({
              key: row.key,
              name: row.product?.name ?? row.details.name,
              type: row.condition,
              conditions: row.matchedCase?.labels.map(shortConditionLabel) ?? [],
              conditionCount: row.conditionNodeIds.length,
              hasNote: !!row.otherCondition.trim(),
              price: priced[index],
              pending: row.matchedCase === undefined,
            }))}
            shopItems={items.map((item) => ({ id: item.id, name: item.name, price: memberPrice(item.price) }))}
            canContinue={canRequest}
            requestOpen={requesting > 0}
            onContinue={() => setRequesting((count) => count + 1)}
            onEdit={(key) => {
              const element = document.getElementById(`service-${key}`);
              element?.scrollIntoView({
                behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
                block: 'center',
              });
              element?.querySelector<HTMLElement>('input, [role="radio"]')?.focus({ preventScroll: true });
            }}
          />
        </div>
        <div className="qv-manual-line">
          <ServiceIcon name="chat" size={16} />
          <span>{t('help')}</span>
          <Link href="/contact" className="qv-link">
            {t('contact')} <ServiceIcon name="arrow" size={14} />
          </Link>
        </div>
      </section>

      {requesting > 0 && rows.length > 0 && (
        <ServiceRequestPanel revision={String(requesting)} onClose={() => setRequesting(0)}>
          <div className="service-form">
            {rows.map((row, index) => (
              <section key={row.key} className="service-form-section">
                <h3 className="sb-request-title">
                  {index + 1}. {row.product?.name ?? row.details.name.trim()} ·{' '}
                  {row.condition === 'new' ? 'New' : '2hand'}
                  {priced[index] !== null && ` · ${money(priced[index]!)}`}
                  {kind === 'trade' && items[index] && ` → ${items[index].name}`}
                </h3>
                {failures.includes(row.key) && (
                  <p role="alert" className="service-form-error">
                    {t('failed')}
                  </p>
                )}
                <EvidenceUploader
                  purpose={kind === 'pawn' ? 'pawn' : 'buyback'}
                  files={row.files}
                  onFiles={(change) =>
                    setRows((current) =>
                      current.map((item) => (item.key === row.key ? { ...item, files: change(item.files) } : item)),
                    )
                  }
                  allowVideo={kind !== 'pawn'}
                  onBusy={(on) => setUploading((count) => count + (on ? 1 : -1))}
                />
                {/* The shop asks for a video of every sold or traded model before pricing it, so say so before sending. */}
                {kind !== 'pawn' && row.files.length > 0 && !row.files.some((file) => file.video) && (
                  <p className="service-form-hint">{t('noVideo')}</p>
                )}
              </section>
            ))}
            <section className="service-form-section service-form-submit">
              <div className="service-form-agree">
                <label>
                  <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
                  <span>{t('agree')}</span>
                </label>
                <details>
                  <summary>{t('terms')}</summary>
                  <p>{t(`${kind}.terms`)}</p>
                </details>
              </div>
              <button type="button" className="mu-button" disabled={!ready} onClick={() => void send()}>
                {busy ? t('sending') : t('send', { count: rows.length })}
              </button>
            </section>
          </div>
        </ServiceRequestPanel>
      )}
    </>
  );
}
