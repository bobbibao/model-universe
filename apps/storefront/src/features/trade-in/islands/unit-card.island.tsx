'use client';

import { Button, FormField, Icon, IconButton, Image, Input, Textarea } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo } from 'react';
import { ChoiceCards } from '@/features/checkout/components/choice-cards';
import { EvidenceField } from '@/features/requests/components/evidence-field';
import { useEvidenceIn } from '@/features/requests/use-evidence';
import { Notice } from '@/features/session/components/notice';
import { useShopFormat } from '@/lib/use-shop-format';
import { searchItems } from '../catalog-choices';
import { ConditionChoices } from '../components/condition-choices';
import {
  type ConditionNode,
  type IUnitDraft,
  MIN_PHOTOS,
  NAME_MAX,
  NOTE_MAX,
  photosOf,
  sideOf,
  type TradeInService,
} from '../trade-in';
import { CatalogSearchIsland } from './catalog-search.island';

const ITEM_TYPES = ['new', 'preowned'] as const;

export interface IUnitCardIslandProps {
  readonly service: TradeInService;
  readonly draft: IUnitDraft;
  readonly nodes: readonly ConditionNode[];
  /** `undefined` while the shop is asked; `null`: staff price the unit. */
  readonly priceVnd: number | null | undefined;
  /** Why this unit was not sent. */
  readonly problem: string | undefined;
  readonly onChange: (change: (draft: IUnitDraft) => IUnitDraft) => void;
  readonly onRemove: () => void;
  readonly onUploading: (isUploading: boolean) => void;
}

/** One unit of the customer: what it is, its condition, its photos, and what the shop expects to pay for it. */
export const UnitCardIsland = ({
  service,
  draft,
  nodes,
  priceVnd,
  problem,
  onChange,
  onRemove,
  onUploading,
}: IUnitCardIslandProps) => {
  const t = useTranslations('tradeIn');
  const { money } = useShopFormat();
  const { model, name, itemType, conditionIds, note, files, item } = draft;
  const evidence = useEvidenceIn(service === 'pawn' ? 'pawn' : 'buyback', files, (next) => {
    onChange((current) => ({ ...current, files: next(current.files) }));
  });
  const { isUploading } = evidence;
  const search = useMemo(() => searchItems(money), [money]);
  const hasVideo = files.some(({ mimeType }) => mimeType.startsWith('video/'));
  const differenceVnd = item && typeof priceVnd === 'number' ? item.memberPriceVnd - priceVnd : null;

  useEffect(() => {
    onUploading(isUploading);
  }, [isUploading]);

  return (
    <li className="space-y-5 rounded-panel border border-ivory-line bg-surface p-5 shadow-mu-sm sm:p-6">
      <div className="flex items-start gap-4">
        {model?.imageUrl ? (
          <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-control border border-ivory-line bg-paper">
            <Image src={model.imageUrl} alt="" fit="contain" isFill sizes="64px" className="p-1" />
          </span>
        ) : null}
        <div className="min-w-0 grow">
          {model ? (
            <>
              <h3 className="font-semibold wrap-anywhere text-navy-950">{name}</h3>
              {model.modelCode ? <p className="text-sm text-muted">{model.modelCode}</p> : null}
            </>
          ) : (
            <FormField label={t('ownName')} hint={t('ownNameHint')} isRequired>
              {({ hasError, ...attrs }) => (
                <Input
                  {...attrs}
                  hasError={hasError}
                  maxLength={NAME_MAX}
                  autoComplete="off"
                  value={name}
                  onChange={(event) => {
                    const { value } = event.target;
                    onChange((current) => ({ ...current, name: value }));
                  }}
                />
              )}
            </FormField>
          )}
        </div>
        <IconButton type="button" variant="ghost" aria-label={t('removeUnit', { name })} onClick={onRemove}>
          <Icon name="close" size={18} />
        </IconButton>
      </div>

      <ChoiceCards
        legend={t('itemType')}
        className="grid-cols-2"
        choices={ITEM_TYPES.map((value) => ({
          value,
          label: t(`itemTypes.${value}`),
          hint: t(`itemTypeNotes.${value}`),
        }))}
        value={itemType}
        onChange={(value) => {
          onChange((current) => ({ ...current, itemType: value, conditionIds: [] }));
        }}
      />
      <ConditionChoices
        nodes={nodes}
        itemType={itemType}
        chosenIds={conditionIds}
        onChange={(ids) => {
          onChange((current) => ({ ...current, conditionIds: ids }));
        }}
      />
      <FormField label={t('note')} hint={t('noteHint')}>
        {({ hasError, ...attrs }) => (
          <Textarea
            {...attrs}
            hasError={hasError}
            rows={2}
            maxLength={NOTE_MAX}
            value={note}
            onChange={(event) => {
              const { value } = event.target;
              onChange((current) => ({ ...current, note: value }));
            }}
          />
        )}
      </FormField>

      <EvidenceField
        evidence={evidence}
        label={t('photos')}
        hint={t(service === 'pawn' ? 'photosHint' : 'photosHintVideo')}
        isRequired
      />
      <p className="text-sm text-muted">
        {t('photoCount', { count: photosOf(draft), min: MIN_PHOTOS })}
        {service !== 'pawn' && files.length > 0 && !hasVideo ? ` ${t('noVideo')}` : null}
      </p>

      {service === 'trade' ? (
        <div className="space-y-3 border-t border-ivory-line pt-5">
          {item ? (
            <div className="flex items-center gap-4">
              <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-control border border-ivory-line bg-paper">
                <Image src={item.imageUrl} alt="" fit="contain" isFill sizes="56px" className="p-1" />
              </span>
              <div className="min-w-0 grow text-sm">
                <p className="text-muted">{t('wantedItem')}</p>
                <p className="font-semibold wrap-anywhere text-navy-950">{item.name}</p>
                <p className="text-ink tabular-nums">{t('memberPrice', { amount: money(item.memberPriceVnd) })}</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  onChange((current) => ({ ...current, item: null }));
                }}
              >
                {t('changeItem')}
              </Button>
            </div>
          ) : (
            <CatalogSearchIsland
              label={t('findItem')}
              placeholder={t('searchPlaceholder')}
              search={search}
              onPick={({ id, name: itemName, imageUrl, memberPriceVnd }) => {
                const wanted = { id, name: itemName, imageUrl, memberPriceVnd };
                onChange((current) => ({ ...current, item: wanted }));
              }}
            />
          )}
        </div>
      ) : null}

      <div
        role="status"
        className="flex flex-wrap items-baseline justify-between gap-2 border-t border-ivory-line pt-4"
      >
        <span className="text-sm text-ink-muted">{t(`expected.${service}`)}</span>
        <strong className="text-lg font-semibold text-navy-950 tabular-nums">
          {priceVnd === undefined ? t('asking') : null}
          {priceVnd === null ? t('shopPrices') : null}
          {typeof priceVnd === 'number' ? money(priceVnd) : null}
        </strong>
        {differenceVnd === null ? null : (
          <p className="w-full text-right text-sm font-medium text-ink">
            {t(`expectedDifference.${sideOf(differenceVnd)}`, { amount: money(Math.abs(differenceVnd)) })}
          </p>
        )}
      </div>
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
    </li>
  );
};
