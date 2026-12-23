'use client';

import { useCallback, useEffect, useState } from 'react';
import { useProductConditions } from '@/shared/client/hooks/useProductConditions';
import { useLocale, useTranslations } from 'next-intl';
import Api from '@/core/client/api/Api';
import { useCurrentUser } from '@/shared/client/providers/CurrentUserProvider';
import ProductPicker, { type PickedProduct } from '@/core/client/features/inventory/components/ProductPicker';
import { SUPPORT_OUTCOMES, type SupportOutcome } from '@/shared/return-rules';
import type { SupportCase } from '@/shared/types/support';
import { formatVND } from '@/shared/server/utils/utils';
import ProductImage from '@/components/ProductImage';

// `onChanged`: the list around it reloads after each decision, so a case's status there never goes stale.
export default function SupportResolution({
  id,
  admin = false,
  onChanged,
}: {
  id: number;
  admin?: boolean;
  onChanged?: () => void;
}) {
  const t = useTranslations('supportResolution'),
    catalog = useTranslations('catalog'),
    common = useTranslations('common'),
    returns = useTranslations('returns'),
    locale = useLocale();
  const conditionTypes = useProductConditions();
  // Staff read a case; offers, fulfilment and the evidence files are the admin's (src/shared/staff-access.ts).
  const manages = useCurrentUser().user?.role === 'ADMIN' && admin;
  const [value, setValue] = useState<SupportCase>(),
    [busy, setBusy] = useState(false),
    [failed, setFailed] = useState(false),
    [outcome, setOutcome] = useState<SupportOutcome>('parts'),
    [product, setProduct] = useState<PickedProduct | null>(null),
    [note, setNote] = useState('');
  const endpoint = admin ? `/admin/returns/${id}/resolution` : `/returns/${id}`;
  const load = useCallback(async () => {
    try {
      const response = await Api.get(endpoint);
      setValue(response.data);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [endpoint]);
  useEffect(() => {
    setValue(undefined);
    void load();
  }, [load]);
  const post = async (path: string, data: Record<string, unknown>) => {
    setBusy(true);
    try {
      setValue((await Api.post(path, { ...data, expectedVersion: value?.resolutionVersion })).data);
      onChanged?.();
    } catch {
      /* Shared API reports failed validation; refresh a possibly superseded offer. */ await load();
    } finally {
      setBusy(false);
    }
  };
  const offer = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void post(endpoint, {
      outcome,
      details: form.get('details'),
      refundVnd: Number(form.get('refundVnd')),
      productId: product?.id,
      quantity: Number(form.get('quantity')),
    });
  };
  const fulfill = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void post(`${endpoint}/fulfill`, {
      externalReference: form.get('externalReference'),
      details: form.get('details'),
      moneyVerified: form.has('moneyVerified'),
      handoverVerified: form.has('handoverVerified'),
    });
  };
  if (failed && !value)
    return (
      <button className="mu-button mu-button-secondary" onClick={() => void load()}>
        {common('retry')}
      </button>
    );
  if (!value)
    return (
      <p role="status" className="mu-note">
        {common('loading')}
      </p>
    );
  const terms = value.resolutionTerms,
    monetary = !['parts', 'exchange', 'repair'].includes(outcome);
  return (
    <section className="mt-5 space-y-4 border-t border-slate-200 pt-5">
      {/* "Agreed" only once the customer has agreed; before that it is a proposal. */}
      <h3 className="text-xl font-bold">
        {t(['accepted', 'resolved'].includes(value.resolutionStatus || '') ? 'title' : 'outcome')}
      </h3>
      <p role="status" className="mu-note">
        {/* The shop sees whose move it is from its side: an offer waits for the customer. */}
        {admin && value.resolutionStatus === 'offered'
          ? t('state.offeredAdmin')
          : admin && value.resolutionStatus === 'rejected'
            ? t('state.rejectedAdmin')
            : t(`state.${value.resolutionStatus || 'pending'}`)}
      </p>
      {terms ? (
        <div className="mu-panel p-4">
          <p className="mu-eyebrow">{t('version', { version: value.resolutionVersion })}</p>
          <h4 className="mt-2 font-bold">{t(`outcomes.${terms.outcome}`)}</h4>
          <p className="mt-2 whitespace-pre-line">{terms.details}</p>
          {terms.refundVnd > 0 && <p className="mt-3 font-bold">{formatVND(terms.refundVnd, locale)}</p>}
          {terms.replacement && (
            <div className="mt-4 flex gap-3">
              <div className="relative h-20 w-20 shrink-0">
                <ProductImage src={terms.replacement.imageUrl} alt={terms.replacement.name} sizes="80px" />
              </div>
              <div>
                <p className="mu-note">
                  {terms.replacement.name} · {terms.replacement.sku} · {terms.replacement.quantity} ·{' '}
                  {terms.replacement.scale} · {conditionTypes.label(terms.replacement.condition || 'new')}
                </p>
                <p className="mu-note">
                  {catalog('assembly')}: {catalog(terms.replacement.assemblyState)}
                </p>
                <p className="mu-note">
                  {catalog('accessories')}: {terms.replacement.includedAccessories.join(', ') || '—'}
                </p>
                <p className="mu-note">
                  {catalog('defects')}: {terms.replacement.defects.join(', ') || '—'}
                </p>
              </div>
            </div>
          )}
        </div>
      ) : (
        <p className="mu-note">{t('pending')}</p>
      )}
      {!admin && value.resolutionStatus === 'offered' && (
        <div className="space-y-3">
          <p className="mu-note">
            {/* A repair or other non-money offer has no amount to check, so it is not told to check one. */}
            {t(
              terms?.replacement ? 'acceptNote' : (terms?.refundVnd || 0) > 0 ? 'acceptNoteRefund' : 'acceptNoteTerms',
            )}
          </p>
          <label className="mu-field">
            {t('reviseNote')}
            <textarea value={note} maxLength={1000} onChange={(event) => setNote(event.target.value)} />
          </label>
          <div className="flex flex-wrap gap-3">
            <button
              className="mu-button"
              disabled={busy}
              onClick={() => void post(`/returns/${id}/decision`, { decision: 'accepted' })}
            >
              {t('accept')}
            </button>
            <button
              className="mu-button mu-button-secondary"
              disabled={busy}
              onClick={() => void post(`/returns/${id}/decision`, { decision: 'rejected', note })}
            >
              {t('reject')}
            </button>
          </div>
        </div>
      )}
      {manages && value.status !== 'REJECTED' && !['accepted', 'resolved'].includes(value.resolutionStatus || '') && (
        <form className="space-y-3" onSubmit={offer}>
          <h4 className="font-bold">{t('offer')}</h4>
          <label className="mu-field">
            {t('outcome')}
            <select value={outcome} onChange={(event) => setOutcome(event.target.value as SupportOutcome)}>
              {SUPPORT_OUTCOMES.map((kind) => (
                <option key={kind} value={kind}>
                  {t(`outcomes.${kind}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="mu-field">
            {t('details')}
            <textarea name="details" maxLength={1000} required />
          </label>
          {monetary && (
            <>
              <label className="mu-field">
                {t('refund')}
                {/* Starts from the refund proposed at intake (the whole net value for a full refund). */}
                <input
                  key={outcome}
                  name="refundVnd"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  step="1"
                  max={value.maxRefundVnd ?? undefined}
                  defaultValue={
                    outcome === 'full_refund' ? (value.maxRefundVnd ?? undefined) : (value.proposedRefundVnd || undefined)
                  }
                  required
                />
              </label>
              {typeof value.maxRefundVnd === 'number' && (
                <p className="mu-note">
                  {t('refundMax', { amount: formatVND(value.maxRefundVnd, locale) })}
                  {value.proposedRefundVnd
                    ? ` ${t('refundProposed', { amount: formatVND(value.proposedRefundVnd, locale) })}`
                    : ''}
                </p>
              )}
            </>
          )}
          {['parts', 'exchange'].includes(outcome) && (
            <>
              <div className="mu-field">
                <span>{t('product')}</span>
                <ProductPicker value={product} onChange={setProduct} excludeIds={[]} />
              </div>
              <label className="mu-field">
                {t('quantity')}
                <input
                  name="quantity"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="999"
                  step="1"
                  defaultValue={1}
                  required
                />
              </label>
            </>
          )}
          {['parts', 'exchange'].includes(outcome) && !product && <p className="mu-note">{t('pickProduct')}</p>}
          <button className="mu-button" disabled={busy || (['parts', 'exchange'].includes(outcome) && !product)}>
            {t('offer')}
          </button>
        </form>
      )}
      {manages && value.resolutionStatus === 'accepted' && terms && (
        <form onSubmit={fulfill} className="space-y-3">
          <h4 className="font-bold">{t('fulfill')}</h4>
          <label className="mu-field">
            {t('reference')}
            <input name="externalReference" minLength={8} maxLength={128} required />
          </label>
          <label className="mu-field">
            {t('details')}
            <textarea name="details" maxLength={1000} required />
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input
              className="mt-1"
              type="checkbox"
              name={terms.refundVnd > 0 ? 'moneyVerified' : 'handoverVerified'}
              required
            />
            {t(terms.refundVnd > 0 ? 'moneyVerified' : 'handoverVerified')}
          </label>
          <button className="mu-button" disabled={busy}>
            {t('fulfill')}
          </button>
        </form>
      )}
      {admin && !!value.evidence?.length && (
        <div>
          <h4 className="font-bold">{returns('evidence')}</h4>
          {value.evidence.map((file) =>
            manages ? (
              <a
                className="mu-note block underline"
                key={file.id}
                href={`/api/evidence/${file.id}`}
                target="_blank"
                rel="noreferrer"
              >
                {file.originalName}
              </a>
            ) : (
              <span className="mu-note block" key={file.id}>
                {file.originalName}
              </span>
            ),
          )}
        </div>
      )}
      {!!value.events?.length && (
        <div>
          <h4 className="font-bold">{t('history')}</h4>
          <ol className="mt-3 space-y-2">
            {value.events.map((event) => (
              <li key={event.id} className="mu-note">
                {t(`events.${event.action}`)} · {new Date(event.createdAt).toLocaleString(locale)} ·{' '}
                {t('version', { version: Number(event.details.version) })}
                {typeof event.details.note === 'string' && (
                  <span className="block whitespace-pre-line">{t('reviseNoteShown', { note: event.details.note })}</span>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
