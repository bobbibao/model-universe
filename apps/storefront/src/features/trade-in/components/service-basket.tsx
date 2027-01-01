import { useTranslations } from 'next-intl';
import { type Dispatch, type SetStateAction, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '../styles/service-form.css';
import '../styles/quick-valuation.css';
import { ProductImage } from '@/components/product/product-image';
import { TextField } from '@/components/forms/text-field';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { EvidenceUploader } from '@/features/requests/components/evidence-uploader';
import { loadAccount, useSession } from '@/features/session/components/session-provider';
import { Link } from '@/i18n/navigation';
import { useRequestKey } from '@/hooks/use-request-key';
import { useShopFormat } from '@/hooks/use-shop-format';
import { answerOf, ApiProblem, visitorApi } from '@/lib/api/visitor-api';
import {
  basketKeyScope,
  hasBasketDraft,
  nextDraftCount,
  readBasketDraft,
  removeBasketDraft,
  removeBasketKeys,
  writeBasketDraft,
} from '../utils/basket-draft';
import { type IItemChoice, searchItems, searchModels, unitOfProduct } from '../utils/catalog-choices';
import { ServiceIcon } from './service-icon';
import { scrollBehavior } from '../utils/scroll-behavior';
import {
  expectedPriceOf,
  hasVideo,
  issuesOf,
  type IUnitDraft,
  type IUnitWords,
  MIN_PHOTOS,
  NAME_MAX,
  photosOf,
  submittedUnitOf,
  type TradeInService,
} from '../utils/trade-in';
import { type IConditionNodes, useConditionNodes } from '../hooks/use-condition-nodes';
import { BasketSummary } from './basket-summary';
import { CatalogCombobox } from './catalog-combobox';
import { ConditionSelector } from './condition-selector';
import { RequestPanel } from './request-panel';

type Drafts = readonly IUnitDraft[];
type ChangeDraft = (key: string, change: Partial<IUnitDraft>) => void;

const NEW_DRAFT: Omit<IUnitDraft, 'key'> = {
  ...{ model: null, name: '', itemType: 'new', conditionIds: [], note: '', files: [], match: undefined },
};

/** One request for each unit, with a key that stays the same when it is sent again. */
const useSubmit = (service: TradeInService, accountId: number | undefined) => {
  const t = useTranslations('itemCondition');
  const keyStorage = useMemo(
    () => (accountId === undefined ? undefined : { accountId, scope: basketKeyScope(service) }),
    [accountId, service],
  );
  const withKey = useRequestKey(keyStorage);

  /** Whether the shop has all it needs. */
  return async (draft: IUnitDraft, tradeProductId: number | undefined): Promise<boolean> => {
    const words: IUnitWords = {
      version: t(draft.model ? 'sameModel' : 'options.version.standard'),
      box: t(draft.itemType === 'new' ? 'options.box.sealed' : 'options.box.opened'),
      accessories: t('options.accessories.complete'),
      noDefects: t('options.defects.none'),
      history: t('options.history.original'),
    };
    const unit = submittedUnitOf(draft, words);
    if (service === 'pawn') {
      const sendPawn = (requestKey: string) => {
        const params = { header: { 'idempotency-key': requestKey } };
        return answerOf(visitorApi().POST('/api/v1/pawn', { params, body: unit }));
      };
      await withKey(unit, sendPawn, draft.key);
      return true;
    }
    const body = {
      ...unit,
      declaredIssues: issuesOf(draft),
      confirmations: true,
      ...(tradeProductId === undefined ? {} : { tradeProductId }),
    } as const;
    const sendBuyback = (requestKey: string) => {
      const params = { header: { 'idempotency-key': requestKey } };
      return answerOf(visitorApi().POST('/api/v1/buyback', { params, body }));
    };
    const { status } = await withKey(body, sendBuyback, draft.key);
    return status !== 'need_more_evidence';
  };
};

interface IUnitRowProps {
  readonly service: TradeInService;
  readonly draft: IUnitDraft;
  readonly tree: IConditionNodes;
  readonly onChange: ChangeDraft;
  readonly onRemove: () => void;
}

/** A unit with its conditions and what the shop expects to pay for it. */
const UnitRow = ({ service, draft, tree, onChange, onRemove }: IUnitRowProps) => {
  const t = useTranslations('serviceBasket');
  const tForm = useTranslations('serviceForm');
  const tCondition = useTranslations('itemCondition');
  const { money } = useShopFormat();
  const { key, model, name, match } = draft;
  const priceVnd = expectedPriceOf(service, draft);
  const priceState = match === undefined ? ' is-loading' : ' is-quote';

  return (
    <article id={`service-${key}`} className={`sb-row is-service${model ? '' : ' is-custom-model'}`}>
      <span className="cc-thumb">
        {model ? (
          <ProductImage src={model.imageUrl} alt="" sizes="44px" className="object-contain" />
        ) : (
          <ServiceIcon name="box" size={22} />
        )}
      </span>
      <div className="sb-row-copy">
        {model ? (
          <strong>{model.name}</strong>
        ) : (
          <TextField
            className="sb-custom-name"
            id={`${key}-name`}
            name={`modelName-${key}`}
            label={tCondition('name')}
            placeholder={tCondition('namePlaceholder')}
            required
            autoFocus
            autoComplete="off"
            maxLength={NAME_MAX}
            value={name}
            onChange={(event) => {
              onChange(key, { name: event.target.value });
            }}
          />
        )}
      </div>
      <span className={`sb-row-price${priceVnd === null ? priceState : ''}`}>
        {match === undefined ? tForm('checking') : null}
        {match !== undefined && (priceVnd === null ? t('shopQuotes') : money(priceVnd))}
      </span>
      <button type="button" className="sb-remove" aria-label={t('remove')} onClick={onRemove}>
        <ServiceIcon name="close" size={16} />
      </button>
      <ConditionSelector
        service={service}
        draft={draft}
        tree={tree}
        onChange={(change) => {
          onChange(key, change);
        }}
        onMatch={(found) => {
          onChange(key, { match: found });
        }}
      />
    </article>
  );
};

interface IShopItemsProps {
  readonly items: readonly IItemChoice[];
  readonly units: number;
  readonly onItems: Dispatch<SetStateAction<readonly IItemChoice[]>>;
}

/** What the customer takes home: one product of the shop for each unit. */
const ShopItems = ({ items, units, onItems }: IShopItemsProps) => {
  const t = useTranslations('serviceBasket');
  const tForm = useTranslations('serviceForm');
  const { money } = useShopFormat();
  const preownedLabel = tForm('itemTypes.preowned');
  const search = useMemo(() => searchItems(money, preownedLabel), [money, preownedLabel]);
  return (
    <div className="sb-list">
      <h3>{t('shopItems')}</h3>
      {items.map(({ id, name, imageUrl, condition, memberPriceVnd }) => (
        <article key={id} className="sb-row">
          <span className="cc-thumb">
            <ProductImage src={imageUrl} alt="" sizes="44px" className="object-contain" />
          </span>
          <div className="sb-row-copy">
            <strong>{name}</strong>
            <small>
              {condition} · {t('memberPrice')}
            </small>
          </div>
          <span className="sb-row-price">{money(memberPriceVnd)}</span>
          <button
            type="button"
            className="sb-remove"
            aria-label={t('remove')}
            onClick={() => {
              onItems((current) => current.filter((other) => other.id !== id));
            }}
          >
            ×
          </button>
        </article>
      ))}
      {items.length < Math.max(1, units) ? (
        <CatalogCombobox
          label={t('addItem')}
          search={search}
          onPick={(item) => {
            onItems((current) => (current.some(({ id }) => id === item.id) ? current : [...current, item]));
          }}
        />
      ) : (
        <p className="service-form-hint">{t('oneItemPerModel')}</p>
      )}
    </div>
  );
};

interface IPhotosStepProps {
  readonly service: TradeInService;
  readonly drafts: Drafts;
  readonly items: readonly IItemChoice[];
  /** The units the shop did not take. */
  readonly refused: readonly string[];
  readonly isSending: boolean;
  readonly onDrafts: Dispatch<SetStateAction<Drafts>>;
  readonly onSend: () => void;
}

/** The photos of every unit, and what the customer agrees to. */
const PhotosStep = ({ service, drafts, items, refused, isSending, onDrafts, onSend }: IPhotosStepProps) => {
  const t = useTranslations('serviceBasket');
  const tForm = useTranslations('serviceForm');
  const { money } = useShopFormat();
  const [isAgreed, setIsAgreed] = useState(false);
  const [uploads, setUploads] = useState(0);
  const isReady = isAgreed && !isSending && uploads === 0 && drafts.every((draft) => photosOf(draft) >= MIN_PHOTOS);

  return (
    <div className="service-form">
      {drafts.map((draft, index) => {
        const priceVnd = expectedPriceOf(service, draft);
        const item = service === 'trade' ? items[index] : undefined;
        return (
          <section key={draft.key} className="service-form-section">
            <h3 className="sb-request-title">
              {index + 1}. {draft.name.trim()} · {tForm(`itemTypes.${draft.itemType}`)}
              {priceVnd === null ? null : ` · ${money(priceVnd)}`}
              {item ? ` → ${item.name}` : null}
            </h3>
            {refused.includes(draft.key) && (
              <p role="alert" className="service-form-error">
                {t('failed')}
              </p>
            )}
            <EvidenceUploader
              purpose={service === 'pawn' ? 'pawn' : 'buyback'}
              files={draft.files}
              isDisabled={isSending}
              onFiles={(change) => {
                onDrafts((current) =>
                  current.map((each) => (each.key === draft.key ? { ...each, files: change(each.files) } : each)),
                );
              }}
              onUploading={(isUploading) => {
                setUploads((count) => count + (isUploading ? 1 : -1));
              }}
            />
            {service !== 'pawn' && draft.files.length > 0 && !hasVideo(draft) && (
              <p className="service-form-hint">{t('noVideo')}</p>
            )}
          </section>
        );
      })}
      <section className="service-form-section service-form-submit">
        <div className="service-form-agree">
          <label>
            <input
              type="checkbox"
              checked={isAgreed}
              onChange={(event) => {
                setIsAgreed(event.target.checked);
              }}
            />
            <span>{t('agree')}</span>
          </label>
          <details>
            <summary>{t('terms')}</summary>
            <p>{t(`${service}.terms`)}</p>
          </details>
        </div>
        <button type="button" className="mu-button" disabled={!isReady} onClick={onSend}>
          {isSending ? t('sending') : t('send', { count: drafts.length })}
        </button>
      </section>
    </div>
  );
};

interface IBatchSnapshot {
  readonly id: number;
  readonly drafts: Drafts;
  readonly items: readonly IItemChoice[];
  readonly isRequesting: boolean;
  readonly isDone: boolean;
}

export interface IServiceBatch {
  readonly isSending: boolean;
  readonly refused: readonly string[];
  readonly snapshot: IBatchSnapshot | undefined;
  readonly send: (drafts: Drafts, items: readonly IItemChoice[], isRequesting: boolean) => Promise<void>;
  readonly clearRefused: (key: string) => void;
}

/** Runs the send loop above the basket so switching tabs does not cancel an active batch. */
export const useServiceBatch = (
  service: TradeInService,
  onSent?: (isAll: boolean) => void,
  isEnabled = true,
): IServiceBatch => {
  const t = useTranslations('serviceBasket');
  const { notify } = useToast();
  const { account, refresh } = useSession();
  const accountId = account?.id;
  const problemText = useAccountProblem();
  const submit = useSubmit(service, isEnabled ? accountId : undefined);
  const [isSending, setIsSending] = useState(false);
  const [refused, setRefused] = useState<readonly string[]>([]);
  const [snapshot, setSnapshot] = useState<IBatchSnapshot>();
  const isMounted = useRef(true);
  const isSendingRef = useRef(false);
  const batchId = useRef(0);
  const currentAccountId = useRef(accountId);
  const onSentRef = useRef(onSent);

  useEffect(() => {
    currentAccountId.current = accountId;
  }, [accountId]);

  useEffect(() => {
    onSentRef.current = onSent;
  }, [onSent]);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const clearRefused = useCallback((key: string): void => {
    setRefused((current) => (current.includes(key) ? current.filter((each) => each !== key) : current));
  }, []);

  const send = async (
    batchDrafts: Drafts,
    batchItems: readonly IItemChoice[],
    isRequesting: boolean,
  ): Promise<void> => {
    const batchAccountId = currentAccountId.current;
    if (isSendingRef.current || batchDrafts.length === 0 || batchAccountId === undefined) return;
    isSendingRef.current = true;
    batchId.current += 1;
    const currentBatchId = batchId.current;
    setIsSending(true);
    setRefused([]);
    setSnapshot({ id: currentBatchId, drafts: batchDrafts, items: batchItems, isRequesting, isDone: false });

    const accepted = new Set<string>();
    const left: string[] = [];
    let isMoreNeeded = false;
    let sessionError: unknown;

    const remainingOf = () => {
      const keep = batchDrafts.map(({ key }) => !accepted.has(key));
      return {
        remainingDrafts: batchDrafts.filter((_, index) => keep[index]),
        remainingItems: batchItems.filter((_, index) => keep[index]),
      };
    };

    const persistRemaining = (remainingDrafts: Drafts, remainingItems: readonly IItemChoice[]): void => {
      if (remainingDrafts.length === 0) {
        removeBasketDraft(batchAccountId, service);
        removeBasketKeys(batchAccountId, service);
        return;
      }
      writeBasketDraft(batchAccountId, service, { drafts: remainingDrafts, items: remainingItems, isRequesting });
    };

    const isAlive = (): boolean => isMounted.current && currentAccountId.current === batchAccountId;

    for (const [index, draft] of batchDrafts.entries()) {
      if (!isAlive()) break;
      // Another tab can change the cookie without a visibility event in this tab.
      try {
        const current = await loadAccount();
        if (!isAlive()) break;
        if (current?.id !== batchAccountId) {
          const { remainingDrafts, remainingItems } = remainingOf();
          persistRemaining(remainingDrafts, remainingItems);
          isSendingRef.current = false;
          setIsSending(false);
          await refresh();
          return;
        }
      } catch (error) {
        sessionError = error;
        break;
      }
      try {
        if (!(await submit(draft, service === 'trade' ? batchItems[index]?.id : undefined))) isMoreNeeded = true;
        accepted.add(draft.key);
        const { remainingDrafts, remainingItems } = remainingOf();
        // Remove each accepted unit from storage at once, before sending the next one.
        if (isAlive() || hasBasketDraft(batchAccountId, service)) {
          persistRemaining(remainingDrafts, remainingItems);
        }
        if (isAlive()) {
          setSnapshot({
            id: currentBatchId,
            drafts: remainingDrafts,
            items: remainingItems,
            isRequesting,
            isDone: false,
          });
        }
      } catch (error) {
        left.push(draft.key);
        if (error instanceof ApiProblem && error.isSignedOut) {
          left.push(...batchDrafts.slice(index + 1).map(({ key }) => key));
          sessionError = error;
          break;
        }
        if (isAlive()) notify({ tone: 'danger', title: problemText(error) });
      }
    }

    const { remainingDrafts, remainingItems } = remainingOf();
    isSendingRef.current = false;
    if (!isAlive()) return;
    persistRemaining(remainingDrafts, remainingItems);
    const sent = accepted.size;
    if (sent > 0) notify({ tone: 'success', title: t(isMoreNeeded ? 'sentNeedsMore' : 'sent', { count: sent }) });
    if (sessionError !== undefined) {
      setIsSending(false);
      notify({ tone: 'danger', title: problemText(sessionError) });
      return;
    }
    setIsSending(false);
    setRefused(left);
    // What was refused stays, with its photos and the product it is traded for.
    setSnapshot({
      id: currentBatchId,
      drafts: remainingDrafts,
      items: remainingItems,
      isRequesting: left.length > 0 && isRequesting,
      isDone: true,
    });
    onSentRef.current?.(left.length === 0);
  };

  return { isSending, refused, snapshot, send, clearRefused };
};

export interface IServiceBasketProps {
  readonly service: TradeInService;
  /** A product the customer came from. */
  readonly productId: number | null;
  /** Something was sent; `isAll`: nothing of the form is left. */
  readonly onSent?: (isAll: boolean) => void;
  /** Shared send loop when the workspace keeps the batch alive across tab switches. */
  readonly batch?: IServiceBatch;
}

/** The units a customer offers, their prices, then the photos: one request for each unit. */
export const ServiceBasket = ({ service, productId, onSent, batch }: IServiceBasketProps) => {
  const t = useTranslations('serviceBasket');
  const tForm = useTranslations('serviceForm');
  const { account } = useSession();
  const accountId = account?.id;
  const ownBatch = useServiceBatch(service, onSent, batch === undefined);
  const activeBatch = batch ?? ownBatch;
  const { isSending, refused, snapshot } = activeBatch;
  const tree = useConditionNodes();
  const [restored] = useState(() =>
    isSending && snapshot
      ? { drafts: snapshot.drafts, items: snapshot.items, isRequesting: snapshot.isRequesting }
      : accountId === undefined
        ? undefined
        : readBasketDraft(accountId, service),
  );
  const [drafts, setDrafts] = useState<Drafts>(() => restored?.drafts ?? []);
  const [items, setItems] = useState<readonly IItemChoice[]>(() => restored?.items ?? []);
  /** How often the step with the photos was opened; 0 while it is closed. */
  const [opened, setOpened] = useState(() => (restored?.isRequesting && restored.drafts.length > 0 ? 1 : 0));
  const [appliedSnapshot, setAppliedSnapshot] = useState(snapshot);
  const count = useRef(nextDraftCount(restored?.drafts ?? []));
  const wasRestored = useRef(isSending || (restored !== undefined && restored.drafts.length > 0));

  if (snapshot !== appliedSnapshot) {
    setAppliedSnapshot(snapshot);
    if (snapshot !== undefined) {
      setItems(snapshot.items);
      setDrafts(snapshot.drafts);
      if (snapshot.isDone && snapshot.drafts.length === 0) setOpened(0);
    }
  }

  const add = (values: Partial<IUnitDraft>): void => {
    if (isSending) return;
    count.current += 1;
    const draft: IUnitDraft = { ...NEW_DRAFT, ...values, key: `row-${String(count.current)}` };
    setDrafts((current) => [...current, draft]);
  };
  const change: ChangeDraft = (key, values) => {
    if (isSending) return;
    setDrafts((current) => current.map((draft) => (draft.key === key ? { ...draft, ...values } : draft)));
  };

  useEffect(() => {
    if (accountId === undefined || isSending) return;
    if (drafts.length === 0 && items.length === 0) {
      removeBasketDraft(accountId, service);
      removeBasketKeys(accountId, service);
      return;
    }
    writeBasketDraft(accountId, service, { drafts, items, isRequesting: opened > 0 });
  }, [accountId, service, drafts, items, opened, isSending]);

  useEffect(() => {
    if (productId === null || wasRestored.current) return undefined;
    let isCurrent = true;
    unitOfProduct(productId).then(
      (unit) => {
        if (isCurrent) add({ ...unit, name: unit.model.name });
      },
      () => undefined,
    );
    return () => {
      isCurrent = false;
    };
  }, [productId]);

  const edit = (key: string): void => {
    const row = document.getElementById(`service-${key}`);
    row?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
    row?.querySelector<HTMLElement>('input, [role="radio"]')?.focus({ preventScroll: true });
  };
  const isNamed = drafts.every(({ name }) => name.trim() !== '');

  return (
    <>
      <section className={`qv is-${service}`} aria-label={t(`${service}.title`)}>
        <header className="qv-head">
          <span className="qv-kicker">{t(`${service}.kicker`)}</span>
          <h2>{t(`${service}.title`)}</h2>
          <p>{t('intro')}</p>
        </header>

        <div className="qv-grid">
          <div className="sb-lists">
            <div className="sb-list">
              <h3>{t(service === 'trade' ? 'yourModels' : 'models')}</h3>
              {drafts.map((draft) => (
                <UnitRow
                  key={draft.key}
                  service={service}
                  draft={draft}
                  tree={tree}
                  onChange={change}
                  onRemove={() => {
                    if (isSending) return;
                    activeBatch.clearRefused(draft.key);
                    setDrafts((current) => current.filter(({ key }) => key !== draft.key));
                  }}
                />
              ))}
              <div className="sb-add-model">
                <CatalogCombobox
                  label={t(drafts.length > 0 ? 'addAnother' : 'addFirst')}
                  search={searchModels}
                  onPick={({ model }) => {
                    add({ model, name: model.name });
                  }}
                  onCreate={(name) => {
                    add({ name });
                  }}
                />
                <button
                  type="button"
                  className="sb-add-manual"
                  onClick={() => {
                    add({});
                  }}
                >
                  <ServiceIcon name="edit" size={16} />
                  {tForm('outsideCatalog')}
                </button>
              </div>
            </div>
            {service === 'trade' && (
              <ShopItems
                items={items}
                units={drafts.length}
                onItems={(next) => {
                  if (!isSending) setItems(next);
                }}
              />
            )}
          </div>

          <BasketSummary
            service={service}
            drafts={drafts}
            items={items}
            canContinue={drafts.length > 0 && isNamed && (service !== 'trade' || items.length > 0)}
            isRequesting={opened > 0}
            onContinue={() => {
              setOpened((times) => times + 1);
            }}
            onEdit={edit}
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

      {opened > 0 && drafts.length > 0 && (
        <RequestPanel
          revision={opened}
          onClose={() => {
            setOpened(0);
          }}
        >
          <PhotosStep
            {...{ service, drafts, items, refused, isSending }}
            onDrafts={(next) => {
              if (!isSending) setDrafts(next);
            }}
            onSend={() => void activeBatch.send(drafts, items, opened > 0)}
          />
        </RequestPanel>
      )}
    </>
  );
};
