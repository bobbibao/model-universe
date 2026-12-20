'use client';
import Breadcrumb from '@/components/Breadcrumbs/Breadcrumb';
import AdminIcon from '@/components/Admin/AdminIcon';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Api from '@/core/client/api/Api';
import Link from '@/i18n/navigation';
import ProductImage from '@/components/ProductImage';
import { showToast } from '@/shared/client/utils/toast';
import PartnerGuarantee from './PartnerGuarantee';
import { useCurrentUser } from '@/shared/client/providers/CurrentUserProvider';
import { ASSEMBLY_STATES } from '@/shared/gunpla';
import type { Category } from '@/shared/types/product';
import type { PartnerListing, PartnerListingSummary, PartnerProfile } from '@/shared/types/partner';

const TEXT_FIELDS = ['name', 'brandName', 'modelCode', 'scale', 'boxCondition'] as const;
export default function PartnerInventory({ admin = false }: { admin?: boolean }) {
  const t = useTranslations('partnerListings'),
    common = useTranslations('common'),
    shop = useTranslations('catalog'),
    partnerStatus = useTranslations('partnerAdmin.statuses'),
    locale = useLocale();
  const { user } = useCurrentUser();
  const [rows, setRows] = useState<PartnerListingSummary[]>([]),
    [selected, setSelected] = useState<PartnerListing | null>(null);
  const [profile, setProfile] = useState<PartnerProfile | null>(null),
    [categories, setCategories] = useState<Category[]>([]);
  const [photos, setPhotos] = useState<PartnerListing['photos']>([]),
    [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false),
    [loaded, setLoaded] = useState(false),
    [failed, setFailed] = useState(false);
  const [offset, setOffset] = useState(0),
    [count, setCount] = useState(0),
    [publicConsent, setPublicConsent] = useState(false);
  const [guaranteeLocked, setGuaranteeLocked] = useState(true);
  const pending = useRef<{ digest: string; key: string } | undefined>(undefined);
  const prefix = admin ? '/admin/partner-listings' : '/partners/listings';
  const load = useCallback(async () => {
    if (!user || (admin && user.role !== 'ADMIN')) return;
    try {
      const result = (await Api.get(prefix, { params: { offset } })).data;
      setRows(result.rows);
      setCount(result.count);
      if (!admin) {
        setProfile((await Api.get('/partners/application')).data || null);
        setCategories((await Api.get('/categories')).data);
      }
      setLoaded(true);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [user, admin, prefix, offset]);
  useEffect(() => {
    void load();
  }, [load]);
  const selectedId = selected?.id;
  useEffect(() => {
    if (selectedId && innerWidth < 1024)
      document.getElementById('seller-listing-detail')?.scrollIntoView({ block: 'start' });
  }, [selectedId]);
  const open = async (id: number) => {
    setBusy(true);
    try {
      const row = (await Api.get(`${prefix}/${id}`)).data as PartnerListing;
      setGuaranteeLocked(true);
      setSelected(row);
      setPhotos(row.photos);
      setCreating(false);
    } catch {
      /* Keep existing details; the shared API reports the error. */
    } finally {
      setBusy(false);
    }
  };
  const upload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    setBusy(true);
    try {
      const form = new FormData();
      form.append('publicationConsent', String(publicConsent));
      for (const file of Array.from(input.files || []).slice(0, 10 - photos.length)) form.append('files', file);
      const saved = (
        await Api.post('/partners/listings/photos', form, { headers: { 'Content-Type': 'multipart/form-data' } })
      ).data;
      setPhotos((current) => [...current, ...saved]);
    } catch {
      /* Preserve successful uploads for the next exact submission. */
    } finally {
      setBusy(false);
      input.value = '';
    }
  };
  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const body = {
      ...Object.fromEntries(TEXT_FIELDS.map((field) => [field, data.get(field)])),
      description: data.get('description'),
      condition: data.get('condition'),
      assemblyState: data.get('assemblyState'),
      price: Number(data.get('price')),
      stock: Number(data.get('stock')),
      expectedStock: selected?.stock,
      categoryId: Number(data.get('categoryId')),
      dispatchDays: Number(data.get('dispatchDays')),
      includedAccessories: String(data.get('includedAccessories') || '')
        .split('\n')
        .map((value) => value.trim())
        .filter(Boolean),
      defects: String(data.get('defects') || '')
        .split('\n')
        .map((value) => value.trim())
        .filter(Boolean),
      photoIds: photos.map((photo) => photo.id),
      conditionConfirmed: data.get('conditionConfirmed') === 'on',
    };
    const digest = JSON.stringify(body);
    if (pending.current?.digest !== digest) pending.current = { digest, key: crypto.randomUUID() };
    setBusy(true);
    try {
      const row = (
        await Api.post(
          selected ? `${prefix}/${selected.id}/actions` : prefix,
          selected
            ? { ...body, action: 'edit', expectedVersion: selected.listingVersion }
            : { ...body, requestKey: pending.current.key },
        )
      ).data as PartnerListing;
      showToast.success(t(selected ? 'changesSaved' : 'draftSaved', { status: t(`statuses.${row.listingStatus}`) }));
      setSelected(row);
      setPhotos(row.photos);
      setCreating(false);
      await load();
    } catch {
      /* Retain the request key after an uncertain response; refresh inventory before starting another request. */
    } finally {
      setBusy(false);
    }
  };
  const act = async (action: string, data?: FormData) => {
    if (!selected) return;
    setBusy(true);
    try {
      const row = (
        await Api.post(`${prefix}/${selected.id}/actions`, {
          action,
          expectedVersion: selected.listingVersion,
          reason: data?.get('reason'),
          actualPhotosVerified: data?.get('actualPhotosVerified') === 'on',
          descriptionVerified: data?.get('descriptionVerified') === 'on',
        })
      ).data as PartnerListing;
      showToast.success(t('actionSaved', { status: t(`statuses.${row.listingStatus}`) }));
      setSelected(row);
      setPhotos(row.photos);
      await load();
    } catch {
      /* Leave the current listing visible for a version refresh. */
    } finally {
      setBusy(false);
    }
  };
  const eligible = !admin && profile && ['verified', 'restricted'].includes(profile.status);
  const editable =
    eligible &&
    (creating ||
      (!guaranteeLocked && selected && ['draft', 'rejected', 'hidden', 'approved'].includes(selected.listingStatus)));
  const money = (value: number) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND' }).format(value);
  return (
    <section className={`mu-wrap mu-section partner-inventory ${admin ? 'partner-inventory-admin' : ''}`}>
      {admin ? (
        <Breadcrumb pageName={t('adminTitle')} />
      ) : (
        <>
          <p className="mu-eyebrow">{t('eyebrow')}</p>
          <h1 className="mu-heading">{t('title')}</h1>
        </>
      )}
      <p className="mu-note partner-inventory-intro">{t('intro')}</p>
      {!user ? (
        <Link href="/auth/signin?redirect=%2Fpartner%2Finventory" className="mu-button mt-6">
          {common('signIn')}
        </Link>
      ) : (
        <>
          <div className="partner-inventory-actions">
            {eligible && (
              <button
                className="mu-button"
                disabled={busy}
                onClick={() => {
                  setCreating(true);
                  setSelected(null);
                  setPhotos([]);
                  setPublicConsent(false);
                }}
              >
                {t('create')}
              </button>
            )}
            <button
              className="mu-button-secondary"
              disabled={busy}
              onClick={() => {
                void load();
                if (selected) void open(selected.id);
              }}
            >
              <AdminIcon name="refresh" size={16} /> {common('refresh')}
            </button>
            {!admin && (
              <Link href="/services/partner" className="mu-button-secondary">
                {t('verification')}
              </Link>
            )}
          </div>
          {failed && (
            <p className="mu-note" role="alert">
              {t('loadFailed')}
            </p>
          )}
          {!loaded && !failed && (
            <p className="mu-note" role="status">
              {common('loading')}
            </p>
          )}
          {loaded && !admin && !eligible && <p className="mu-note mt-5">{t('verificationRequired')}</p>}
          {/* The seller's reviewed limits, so a draft over them is caught before saving. */}
          {loaded && eligible && profile.maxListings !== null && (
            <p className="mu-note mt-5" role="note">
              {count <= rows.length
                ? t('limitsUsed', {
                    used: rows.filter((row) => row.listingStatus !== 'hidden').length,
                    count: profile.maxListings,
                    value: money(profile.maxListingValueVnd || 0),
                  })
                : t('limits', { count: profile.maxListings, value: money(profile.maxListingValueVnd || 0) })}
            </p>
          )}
          <div className="partner-inventory-layout">
            <aside className="partner-inventory-queue" aria-label={t('inventory')}>
              <div className="partner-queue-heading">
                <h2>{t('inventory')}</h2>
                <span>{t('queueCount', { count })}</span>
              </div>
              <div className="partner-queue-items">
                {loaded && rows.length === 0 && <p className="partner-queue-empty">{t('emptyQueue')}</p>}
                {rows.map((row) => (
                  <button
                    key={row.id}
                    className={`partner-listing-row ${selected?.id === row.id ? 'is-selected' : ''}`}
                    aria-pressed={selected?.id === row.id}
                    disabled={busy}
                    onClick={() => void open(row.id)}
                  >
                    <span className="partner-listing-thumbnail">
                      <ProductImage src={row.imageUrl} alt={row.name} className="object-contain" sizes="64px" />
                    </span>
                    <span className="partner-listing-copy">
                      <span className="partner-listing-meta">
                        <span>#{row.id} ·</span>
                        <span className={`partner-status partner-status-${row.listingStatus}`}>
                          {t(`statuses.${row.listingStatus}`)}
                        </span>
                      </span>
                      <strong>{row.name}</strong>
                      {admin && row.partnerName && <span className="partner-listing-seller">{row.partnerName}</span>}
                      <span className="partner-listing-price">
                        {money(row.price)} <span>· {t('quantity', { count: row.stock })}</span>
                      </span>
                    </span>
                  </button>
                ))}
              </div>
              <div className="partner-queue-pagination">
                <button
                  className="mu-button-secondary"
                  disabled={!offset || busy}
                  onClick={() => setOffset(Math.max(0, offset - 30))}
                >
                  {common('previous')}
                </button>
                <button
                  className="mu-button-secondary"
                  disabled={offset + 30 >= count || busy}
                  onClick={() => setOffset(offset + 30)}
                >
                  {common('next')}
                </button>
              </div>
            </aside>
            <div
              id="seller-listing-detail"
              className="partner-inventory-detail"
              aria-label={t('details')}
              aria-busy={busy}
            >
              {!selected && !creating && (
                <div className="partner-detail-empty">
                  <span>
                    <AdminIcon name="box" size={30} />
                  </span>
                  <h2>{t('selectListing')}</h2>
                  <p>{t('selectListingHint')}</p>
                </div>
              )}
              {selected && (
                <article className="mu-panel p-6">
                  <p className="mu-eyebrow">
                    #{selected.id} · <span role="status">{t(`statuses.${selected.listingStatus}`)}</span>
                  </p>
                  <h2 className="mu-heading mt-3 break-words text-2xl">{selected.name}</h2>
                  <p className="mu-note">{selected.sku}</p>
                  {admin && selected.seller && (
                    <p className="mu-note">
                      {t('seller')}:{' '}
                      {selected.seller.account ? (
                        <Link href={`/admin/customers/${selected.seller.account.id}`} className="underline">
                          {selected.seller.account.name}
                        </Link>
                      ) : (
                        `#${selected.seller.partnerId}`
                      )}{' '}
                      · {partnerStatus(selected.seller.status)}
                      {selected.seller.maxListingValueVnd
                        ? ` · ${t('sellerValueLimit', { value: money(selected.seller.maxListingValueVnd) })}`
                        : ''}
                    </p>
                  )}
                  <p className="mu-note">
                    {money(selected.price)} · {t('quantity', { count: selected.stock })} ·{' '}
                    {t('dispatch', { days: selected.dispatchDays })}
                  </p>
                  <p className="mu-note whitespace-pre-wrap">{selected.description}</p>
                  {/* Put the shop's latest request where the seller looks first, not only in the history. */}
                  {!admin &&
                    ['rejected', 'hidden'].includes(selected.listingStatus) &&
                    (() => {
                      // Only the step that put the listing where it is now counts: a later hide by the seller, or a
                      // hide when the seller account was suspended, must not bring back an older note from the shop.
                      const last = [...selected.events].reverse().find((event) => event.action !== 'edited');
                      const reason =
                        last && ['reject', 'hide'].includes(last.action) && typeof last.details.reason === 'string'
                          ? last.details.reason
                          : '';
                      return reason ? (
                        <div className="rounded border border-amber-400/60 bg-amber-50 p-3 text-amber-900" role="note">
                          <p className="text-sm font-semibold">{t(last?.action === 'hide' ? 'shopHideNote' : 'shopNote')}</p>
                          <p className="mt-1 break-words">{reason}</p>
                        </div>
                      ) : null;
                    })()}
                  <p className="mu-note">{t('reviewGate')}</p>
                  <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                    {(['modelCode', 'scale', 'boxCondition'] as const).map((key) => (
                      <div key={key}>
                        <dt className="text-sm font-semibold">{t(`fields.${key}`)}</dt>
                        <dd className="mu-note break-words">{selected[key] || '—'}</dd>
                      </div>
                    ))}
                    <div>
                      <dt className="text-sm font-semibold">{t('fields.condition')}</dt>
                      <dd className="mu-note">{shop(selected.condition)}</dd>
                    </div>
                    <div>
                      <dt className="text-sm font-semibold">{t('fields.assemblyState')}</dt>
                      <dd className="mu-note">{shop(selected.assemblyState)}</dd>
                    </div>
                    {(['includedAccessories', 'defects'] as const).map((key) => (
                      <div key={key}>
                        <dt className="text-sm font-semibold">{t(`display.${key}`)}</dt>
                        <dd className="mu-note whitespace-pre-wrap">{selected[key].join('\n') || t('noneDeclared')}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {selected.photos.map((photo) => (
                      <a
                        key={photo.id}
                        href={photo.url}
                        target="_blank"
                        rel="noreferrer"
                        className="relative block aspect-square overflow-hidden rounded-lg"
                      >
                        <ProductImage
                          src={photo.url}
                          alt={photo.originalName}
                          className="object-contain"
                          sizes="(max-width: 640px) 45vw, 220px"
                        />
                      </a>
                    ))}
                  </div>
                  {!admin && eligible && (
                    <div className="mt-5 flex flex-wrap gap-3">
                      {['draft', 'rejected'].includes(selected.listingStatus) && (
                        <button className="mu-button" disabled={busy} onClick={() => void act('submit')}>
                          {t('submitReview')}
                        </button>
                      )}
                      {selected.listingStatus !== 'hidden' && (
                        <button className="mu-button-secondary" disabled={busy} onClick={() => void act('hide')}>
                          {t('withdraw')}
                        </button>
                      )}
                    </div>
                  )}
                </article>
              )}
              {selected && (
                <PartnerGuarantee
                  key={selected.id}
                  listing={selected}
                  admin={admin}
                  onLockChange={setGuaranteeLocked}
                />
              )}
              {editable && (
                <form
                  key={creating ? 'new' : selected?.listingVersion}
                  className="mu-panel space-y-5 p-6"
                  onSubmit={(event) => void save(event)}
                  aria-label={t('listingForm')}
                >
                  <h2 className="mu-heading text-2xl">{creating ? t('create') : t('edit')}</h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {TEXT_FIELDS.map((key) => (
                      <label key={key} className="mu-field">
                        {t(`fields.${key}`)}
                        <input
                          name={key}
                          required={['name', 'brandName', 'modelCode', 'boxCondition'].includes(key)}
                          maxLength={255}
                          defaultValue={selected?.[key] || ''}
                        />
                      </label>
                    ))}
                    <label className="mu-field">
                      {t('fields.categoryId')}
                      <select name="categoryId" required defaultValue={selected?.categoryId || ''}>
                        <option value="">{t('choose')}</option>
                        {categories.map((row) => (
                          <option key={row.id} value={row.id}>
                            {row.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="mu-field">
                      {t('fields.condition')}
                      <select name="condition" required defaultValue={selected?.condition || 'new'}>
                        <option value="new">{shop('new')}</option>
                        <option value="preowned">{shop('preowned')}</option>
                      </select>
                    </label>
                    <label className="mu-field">
                      {t('fields.assemblyState')}
                      <select name="assemblyState" required defaultValue={selected?.assemblyState || 'unassembled'}>
                        {ASSEMBLY_STATES.map((value) => (
                          <option key={value} value={value}>
                            {shop(value)}
                          </option>
                        ))}
                      </select>
                    </label>
                    {(['price', 'stock', 'dispatchDays'] as const).map((key) => (
                      <label key={key} className="mu-field">
                        {t(`fields.${key}`)}
                        <input
                          name={key}
                          type="number"
                          inputMode="numeric"
                          step="1"
                          min="1"
                          max={key === 'dispatchDays' ? 30 : key === 'stock' ? 100000 : 2147483647}
                          required
                          defaultValue={selected?.[key] || ''}
                        />
                      </label>
                    ))}
                  </div>
                  {profile?.maxListingValueVnd ? (
                    <p className="mu-note">{t('valueLimit', { value: money(profile.maxListingValueVnd) })}</p>
                  ) : null}
                  {(['description', 'includedAccessories', 'defects'] as const).map((key) => (
                    <label key={key} className="mu-field">
                      {t(`fields.${key}`)}
                      <textarea
                        name={key}
                        required={key === 'description'}
                        maxLength={5000}
                        defaultValue={
                          key === 'description' ? selected?.description || '' : selected?.[key]?.join('\n') || ''
                        }
                      />
                    </label>
                  ))}
                  <p className="mu-note">{t('photoNote')}</p>
                  <label className="flex gap-3">
                    <input
                      type="checkbox"
                      checked={publicConsent}
                      onChange={(event) => setPublicConsent(event.target.checked)}
                    />
                    {t('photoConsent')}
                  </label>
                  <label className="mu-field">
                    {t('photos')}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      disabled={busy || !publicConsent || photos.length >= 10}
                      onChange={(event) => void upload(event)}
                    />
                  </label>
                  <ul className="space-y-2">
                    {photos.map((photo, index) => (
                      <li key={photo.id} className="flex flex-wrap items-center justify-between gap-2">
                        <a className="break-all underline" href={photo.url} target="_blank" rel="noreferrer">
                          {index + 1}. {photo.originalName}
                        </a>
                        <button
                          type="button"
                          className="underline max-[640px]:min-h-11 max-[640px]:px-2"
                          disabled={busy}
                          onClick={() => setPhotos((current) => current.filter((row) => row.id !== photo.id))}
                        >
                          {common('remove')}
                        </button>
                      </li>
                    ))}
                  </ul>
                  <label className="flex gap-3">
                    <input name="conditionConfirmed" type="checkbox" required />
                    {t('conditionConsent')}
                  </label>
                  <button className="mu-button" disabled={busy || !photos.length}>
                    {t('save')}
                  </button>
                </form>
              )}
              {admin && selected && selected.listingStatus !== 'hidden' && (
                <form
                  key={selected.listingVersion}
                  className="mu-panel space-y-4 p-6"
                  aria-label={t('reviewForm')}
                  onSubmit={(event) => {
                    event.preventDefault();
                    const data = new FormData(event.currentTarget);
                    void act(String(data.get('action')), data);
                  }}
                >
                  <label className="mu-field">
                    {t('action')}
                    <select name="action" required defaultValue="">
                      <option value="" disabled>
                        {t('choose')}
                      </option>
                      {(selected.listingStatus === 'review' ? ['approve', 'reject', 'hide'] : ['hide']).map(
                        (action) => (
                          <option key={action} value={action}>
                            {t(`actions.${action}`)}
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                  {selected.listingStatus === 'review' && (
                    <>
                      <label className="flex gap-3">
                        <input name="actualPhotosVerified" type="checkbox" />
                        {t('photosVerified')}
                      </label>
                      <label className="flex gap-3">
                        <input name="descriptionVerified" type="checkbox" />
                        {t('descriptionVerified')}
                      </label>
                    </>
                  )}
                  <label className="mu-field">
                    {t('reason')}
                    <textarea name="reason" required maxLength={1000} />
                  </label>
                  <button className="mu-button" disabled={busy}>
                    {common('submit')}
                  </button>
                </form>
              )}
              {selected && (
                <article className="mu-panel p-6">
                  <h2 className="mu-heading text-2xl">{t('history')}</h2>
                  {selected.events.map((event) => (
                    <div key={event.id} className="mt-5 border-l border-store-muted/30 pl-4">
                      <strong>{t(`events.${event.action}`)}</strong>
                      <p className="mu-note">{new Date(event.createdAt).toLocaleString(locale)}</p>
                      {typeof event.details.reason === 'string' && <p className="mu-note">{event.details.reason}</p>}
                    </div>
                  ))}
                </article>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
