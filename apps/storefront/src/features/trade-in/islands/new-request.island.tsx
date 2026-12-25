'use client';

import { Button, Checkbox, Icon } from '@mu/ui';
import { useToast } from '@/components/toast';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { SectionCard } from '@/features/checkout/components/section-card';
import { useAsked } from '@/features/checkout/use-asked';
import { isEnglish } from '@/i18n/config';
import { useRequestKey } from '@/lib/use-request-key';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { modelOfProduct, searchModels } from '../catalog-choices';
import { conditionLabel } from '../components/condition-choices';
import {
  isComplete,
  issuesOf,
  type IUnitDraft,
  type IUnitModel,
  type IUnitWords,
  newDraft,
  submittedUnitOf,
  type TradeInService,
} from '../trade-in';
import { askPrices, priceQuestionOf } from '../unit-price';
import { useConditionNodes } from '../use-condition-nodes';
import { CatalogSearchIsland } from './catalog-search.island';
import { UnitCardIsland } from './unit-card.island';

export interface INewRequestIslandProps {
  readonly service: TradeInService;
  /** A product the customer came from. */
  readonly productId: number | null;
  /** Something was sent; `isAll`: nothing of the form is left. */
  readonly onSent: (isAll: boolean) => void;
}

/** Units the customer offers, one request each. */
export const NewRequestIsland = ({ service, productId, onSent }: INewRequestIslandProps) => {
  const t = useTranslations('tradeIn');
  const isInEnglish = isEnglish(useLocale());
  const { money } = useShopFormat();
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const withKey = useRequestKey();
  const nodes = useConditionNodes();
  const [drafts, setDrafts] = useState<readonly IUnitDraft[]>([]);
  const [uploading, setUploading] = useState<ReadonlySet<string>>(new Set());
  const [problems, setProblems] = useState<Readonly<Record<string, string>>>({});
  const [isAgreed, setIsAgreed] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const count = useRef(0);

  const add = (model: IUnitModel | null): void => {
    count.current += 1;
    const draft = newDraft(String(count.current), model);
    setDrafts((current) => [...current, draft]);
  };

  useEffect(() => {
    if (productId === null) return undefined;
    let isCurrent = true;
    modelOfProduct(productId).then(
      (model) => {
        if (isCurrent) add(model);
      },
      () => undefined,
    );
    return () => {
      isCurrent = false;
    };
  }, [productId]);

  const questions = drafts.map((draft) => priceQuestionOf(service, draft));
  const { answer: prices, isAsking } = useAsked(questions.length > 0 ? questions : null, askPrices);
  const priceAt = (index: number): number | null | undefined => (isAsking ? undefined : (prices?.[index] ?? null));
  const known = isAsking ? [] : (prices ?? []).filter((price) => price !== null);
  const totalVnd = known.reduce((sum, price) => sum + price, 0);
  const isReady = drafts.length > 0 && drafts.every((draft) => isComplete(draft, service)) && uploading.size === 0;

  const submit = async (draft: IUnitDraft): Promise<boolean> => {
    // Staff read the words of a described unit in its note.
    const kind = draft.note.trim() === '' ? draft.itemType : 'described';
    const words: IUnitWords = {
      version: t(draft.model ? 'asset.sameModel' : 'asset.standard'),
      box: t(`asset.box.${kind}`),
      accessories: t(kind === 'described' ? 'asset.asDescribed' : 'asset.complete'),
      noDefects: t('asset.noDefects'),
      history: t(kind === 'described' ? 'asset.asDescribed' : 'asset.original'),
    };
    const labels = draft.conditionIds.map((id) => conditionLabel(id, nodes, isInEnglish));
    const unit = submittedUnitOf(draft, words, labels);
    if (service === 'pawn') {
      const sendPawn = (requestKey: string) => {
        const params = { header: { 'idempotency-key': requestKey } };
        return answerOf(visitorApi().POST('/api/v1/pawn', { params, body: unit }));
      };
      const { status } = await withKey(unit, sendPawn, draft.key);
      return status === 'submitted';
    }
    const body = {
      ...unit,
      declaredIssues: issuesOf(draft),
      confirmations: true,
      ...(service === 'trade' && draft.item ? { tradeProductId: draft.item.id } : {}),
    } as const;
    const sendBuyback = (requestKey: string) => {
      const params = { header: { 'idempotency-key': requestKey } };
      return answerOf(visitorApi().POST('/api/v1/buyback', { params, body }));
    };
    const { status } = await withKey(body, sendBuyback, draft.key);
    return status !== 'need_more_evidence';
  };

  const send = async (): Promise<void> => {
    setIsSending(true);
    const refused: Record<string, string> = {};
    let isMoreNeeded = false;
    for (const draft of drafts) {
      try {
        if (!(await submit(draft))) isMoreNeeded = true;
      } catch (error) {
        refused[draft.key] = problemText(error);
      }
    }
    const left = drafts.filter(({ key }) => refused[key] !== undefined);
    const sent = drafts.length - left.length;
    setIsSending(false);
    setProblems(refused);
    // What was refused stays with its photos.
    setDrafts(left);
    if (sent === 0) return;
    notify({ tone: 'success', title: t(isMoreNeeded ? 'sentVideoNeeded' : 'sent', { count: sent }) });
    if (left.length === 0) setIsAgreed(false);
    onSent(left.length === 0);
  };

  return (
    <div className="space-y-5">
      {drafts.length > 0 ? (
        <ul className="space-y-5">
          {drafts.map((draft, index) => (
            <UnitCardIsland
              key={draft.key}
              service={service}
              draft={draft}
              nodes={nodes}
              priceVnd={priceAt(index)}
              problem={problems[draft.key]}
              onChange={(change) => {
                setDrafts((current) => current.map((each) => (each.key === draft.key ? change(each) : each)));
              }}
              onRemove={() => {
                setDrafts((current) => current.filter(({ key }) => key !== draft.key));
              }}
              onUploading={(isUploading) => {
                setUploading((current) => {
                  const next = new Set(current);
                  if (isUploading) next.add(draft.key);
                  else next.delete(draft.key);
                  return next;
                });
              }}
            />
          ))}
        </ul>
      ) : null}

      <SectionCard title={t(drafts.length === 0 ? 'chooseFirst' : 'addAnother')}>
        <CatalogSearchIsland
          label={t('findModel')}
          placeholder={t('searchPlaceholder')}
          search={searchModels}
          onPick={({ model }) => {
            add(model);
          }}
        />
        <Button
          type="button"
          variant="ghost"
          className="mt-3"
          onClick={() => {
            add(null);
          }}
        >
          <Icon name="edit" size={16} />
          {t('notInCatalog')}
        </Button>
      </SectionCard>

      {drafts.length > 0 ? (
        <SectionCard title={t('summary')}>
          {service !== 'trade' && known.length > 0 ? (
            <p className="mb-4 flex flex-wrap items-baseline justify-between gap-2 text-sm text-ink-muted">
              {t(`expectedTotal.${service}`, { count: known.length })}
              <strong className="text-lg font-semibold text-navy-950 tabular-nums">{money(totalVnd)}</strong>
            </p>
          ) : null}
          <p className="text-sm leading-6 text-muted">{t(`estimateNote.${service}`)}</p>
          <details className="mt-3 text-sm">
            <summary className="min-h-11 cursor-pointer content-center font-semibold text-ink">{t('terms')}</summary>
            <p className="leading-6 text-muted">{t(`termsOf.${service}`)}</p>
          </details>
          <Checkbox
            checked={isAgreed}
            onCheckedChange={(checked) => {
              setIsAgreed(checked === true);
            }}
            label={t('agree')}
          />
          <Button
            type="button"
            className="mt-4 w-full"
            isLoading={isSending}
            disabled={!isReady || !isAgreed}
            onClick={() => void send()}
          >
            {t('send', { count: drafts.length })}
          </Button>
          {isReady ? null : <p className="mt-3 text-sm text-muted">{t(`missing.${service}`)}</p>}
        </SectionCard>
      ) : null}
    </div>
  );
};
