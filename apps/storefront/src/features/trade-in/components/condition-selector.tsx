import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';
import { TextAreaField } from '@/components/forms/text-field';
import { shortConditionLabel } from '@/features/catalog/utils/product-card';
import { isEnglish } from '@/i18n/config';
import type { AnswerOf } from '@/lib/api/api-answer';
import { useShopFormat } from '@/hooks/use-shop-format';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { ConditionDropdowns, conditionLabel } from './condition-dropdowns';
import { ServiceIcon } from './service-icon';
import {
  type ConditionMatch,
  type ItemType,
  type IUnitDraft,
  NOTE_MAX,
  offerFor,
  type TradeInService,
  unitOf,
} from '../utils/trade-in';
import type { IConditionNodes } from '../hooks/use-condition-nodes';

const ITEM_TYPES = ['new', 'preowned'] as const;
const SHOWN_COMBINATIONS = 4;
const MATCH_PAUSE_MS = 250;
/** The keys that move between the two types: the first, the last, or the other one. */
const TYPE_KEYS: Readonly<Record<string, ItemType | 'other' | undefined>> = {
  ...{ Home: 'new', End: 'preowned', ArrowLeft: 'other', ArrowRight: 'other' },
};

type Combination = AnswerOf<'/api/v1/model-families/{modelFamilyId}/combinations'>[number];

/** Conditions of this model the shop sells already, so their price is known. */
const useCombinations = (modelFamilyId: number | null): readonly Combination[] => {
  const [combinations, setCombinations] = useState<readonly Combination[]>([]);

  useEffect(() => {
    let isCurrent = true;
    setCombinations([]);
    if (modelFamilyId === null) return undefined;
    const params = { path: { modelFamilyId } };
    answerOf(visitorApi().GET('/api/v1/model-families/{modelFamilyId}/combinations', { params })).then(
      (found) => {
        if (isCurrent) setCombinations(found);
      },
      () => undefined,
    );
    return () => {
      isCurrent = false;
    };
  }, [modelFamilyId]);

  return combinations;
};

/** Asks what the shop knows about these exact conditions, after a pause while somebody types. */
const useMatch = (draft: IUnitDraft, onMatch: (match: ConditionMatch | null | undefined) => void) => {
  const [round, setRound] = useState(0);
  const tell = useRef(onMatch);
  tell.current = onMatch;
  const question = JSON.stringify(unitOf(draft));
  const lastRun = useRef<string | undefined>(draft.match !== undefined ? `${question}|0` : undefined);

  useEffect(() => {
    let isCurrent = true;
    const show = (match: ConditionMatch | null | undefined): void => {
      if (isCurrent) tell.current(match);
    };
    const runKey = `${question}|${String(round)}`;
    if (lastRun.current !== runKey) {
      lastRun.current = runKey;
      show(undefined);
    }
    const timer = setTimeout(() => {
      const body = unitOf(draft);
      answerOf(visitorApi().POST('/api/v1/condition-cases/match', { body })).then(show, () => {
        show(null);
      });
    }, MATCH_PAUSE_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [question, round]);

  return (): void => {
    setRound((count) => count + 1);
  };
};

const noticeOf = (match: ConditionMatch | null | undefined) => {
  if (match === undefined) return 'matching';
  if (match === null) return 'matchFailed';
  return match.approvedAt === null ? 'unmatched' : 'matched';
};
const keyOf = (ids: readonly number[]): string => ids.toSorted((one, other) => one - other).join();

export interface IConditionSelectorProps {
  readonly service: TradeInService;
  readonly draft: IUnitDraft;
  readonly tree: IConditionNodes;
  readonly onChange: (change: Partial<Pick<IUnitDraft, 'itemType' | 'conditionIds' | 'note'>>) => void;
  readonly onMatch: (match: ConditionMatch | null | undefined) => void;
}

/** New or 2hand, the known conditions with their prices, and what is special about this unit. */
export const ConditionSelector = ({ service, draft, tree, onChange, onMatch }: IConditionSelectorProps) => {
  const t = useTranslations('serviceForm');
  const isInEnglish = isEnglish(useLocale());
  const { money } = useShopFormat();
  const id = useId();
  const noteField = useRef<HTMLTextAreaElement>(null);
  const { model, itemType, conditionIds, note, match } = draft;
  const combinations = useCombinations(model?.familyId ?? null).filter((option) => option.itemType === itemType);
  const retryMatch = useMatch(draft, onMatch);
  const [isAllShown, setIsAllShown] = useState(false);
  const [panel, setPanel] = useState<'conditions' | 'note' | null>(note.trim() ? 'note' : null);
  const hasNote = note.trim() !== '';
  const notice = noticeOf(match);

  useEffect(() => {
    if (panel === 'note') noteField.current?.focus({ preventScroll: true });
  }, [panel]);

  const canChoose =
    tree.state !== 'found' ||
    tree.nodes.some(({ isActive, selectable, itemTypes }) => isActive && selectable && itemTypes.includes(itemType));
  const nameOf = ({ conditionNodeIds }: Combination): string =>
    conditionNodeIds
      .map((nodeId) => shortConditionLabel(conditionLabel(nodeId, tree.nodes, isInEnglish)))
      .filter(Boolean)
      .join(' · ') || t('noIssues');
  const toggle = (wanted: 'conditions' | 'note'): void => {
    setPanel(panel === wanted ? null : wanted);
  };
  const chooseType = (next: ItemType): void => {
    if (next !== itemType) onChange({ itemType: next, conditionIds: [] });
  };

  return (
    <div className="service-condition-selector">
      <div className="service-condition-top">
        <span>{t('itemType')}</span>
        <div
          className="sb-segment"
          role="radiogroup"
          aria-label={t('itemType')}
          onKeyDown={(event) => {
            const wanted = TYPE_KEYS[event.key];
            if (wanted === undefined) return;
            event.preventDefault();
            const other = itemType === 'new' ? 'preowned' : 'new';
            const next = wanted === 'other' ? other : wanted;
            chooseType(next);
            const radios = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]');
            radios[next === 'new' ? 0 : 1]?.focus();
          }}
        >
          {ITEM_TYPES.map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={itemType === value}
              tabIndex={itemType === value ? 0 : -1}
              onClick={() => {
                chooseType(value);
              }}
            >
              {t(`itemTypes.${value}`)}
            </button>
          ))}
        </div>
      </div>
      {combinations.length > 0 && (
        <section className="service-combinations" aria-label={t('condition.combinations')}>
          <div className="service-combinations-heading">
            <span>{t('condition.combinationsHeading')}</span>
          </div>
          <div className="service-combinations-options">
            {combinations.slice(0, isAllShown ? undefined : SHOWN_COMBINATIONS).map((option) => {
              const priceVnd = offerFor(service, option.sellingPriceVnd);
              return (
                <button
                  key={option.productId}
                  type="button"
                  aria-pressed={!hasNote && keyOf(option.conditionNodeIds) === keyOf(conditionIds)}
                  onClick={() => {
                    onChange({ conditionIds: option.conditionNodeIds, note: '' });
                    setPanel(null);
                  }}
                >
                  <span className="service-combination-check">
                    <ServiceIcon name="check" size={12} />
                  </span>
                  <span className="service-combination-label">{nameOf(option)}</span>
                  <strong>{priceVnd === null ? t('condition.inspectionQuote') : money(priceVnd)}</strong>
                </button>
              );
            })}
          </div>
          {combinations.length > SHOWN_COMBINATIONS && (
            <button
              type="button"
              className="service-condition-link"
              onClick={() => {
                setIsAllShown(!isAllShown);
              }}
            >
              {t(isAllShown ? 'condition.less' : 'condition.all')}
            </button>
          )}
        </section>
      )}
      <div className="service-condition-tools">
        {canChoose && (
          <button
            type="button"
            aria-expanded={panel === 'conditions'}
            aria-controls={`${id}-conditions`}
            onClick={() => {
              toggle('conditions');
            }}
          >
            <ServiceIcon name="sliders" size={15} />
            <span>{t('condition.conditions')}</span>
            {conditionIds.length > 0 && (
              <span className="service-tool-count">{t('condition.selected', { count: conditionIds.length })}</span>
            )}
            <ServiceIcon name="chevron" size={13} />
          </button>
        )}
        <button
          type="button"
          aria-expanded={panel === 'note'}
          aria-controls={`${id}-note`}
          onClick={() => {
            toggle('note');
          }}
        >
          <ServiceIcon name="edit" size={15} />
          {t('condition.addNote')}
          {hasNote && (
            <span className="service-tool-count">
              <ServiceIcon name="check" size={11} />
            </span>
          )}
          <ServiceIcon name="chevron" size={13} />
        </button>
      </div>
      <section
        className="service-condition-custom"
        id={`${id}-conditions`}
        hidden={panel !== 'conditions' || !canChoose}
        aria-label={t('condition.choose')}
      >
        <div className="service-condition-panel-heading">
          <strong>{t('condition.question')}</strong>
          {conditionIds.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onChange({ conditionIds: [] });
              }}
            >
              {t('condition.clearAll')}
            </button>
          )}
        </div>
        <p className="service-condition-hint">{t('condition.hint')}</p>
        {tree.state === 'loading' && <p role="status">{t('loading')}</p>}
        {tree.state === 'failed' && (
          <div role="alert" className="service-condition-notice is-manual">
            <span>{tree.error ?? t('catalog.failed')}</span>
            <button type="button" onClick={tree.reload}>
              {t('retry')}
            </button>
          </div>
        )}
        {tree.state === 'found' && (
          <ConditionDropdowns
            nodes={tree.nodes}
            itemType={itemType}
            chosenIds={conditionIds}
            onChange={(chosenIds) => {
              onChange({ conditionIds: chosenIds });
            }}
          />
        )}
      </section>
      <div className="service-condition-other" id={`${id}-note`} hidden={panel !== 'note'}>
        <TextAreaField
          ref={noteField}
          name="otherCondition"
          label={t('condition.noteLabel')}
          placeholder={t('condition.notePlaceholder')}
          hint={t('condition.noteHint')}
          rows={2}
          maxLength={NOTE_MAX}
          value={note}
          onChange={(event) => {
            onChange({ note: event.target.value });
          }}
        />
      </div>
      <p
        className={`service-condition-notice ${match === undefined || match?.approvedAt ? '' : 'is-manual'}`}
        role="status"
      >
        {t(`condition.${notice}`)}
        {notice === 'matchFailed' && (
          <button type="button" onClick={retryMatch}>
            {t('retry')}
          </button>
        )}
      </p>
    </div>
  );
};
