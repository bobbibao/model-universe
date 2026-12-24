'use client';

import { conditionChoices, conditionPath, toggleCondition } from '@mu/domain';
import { Checkbox } from '@mu/ui';
import { useLocale, useTranslations } from 'next-intl';
import { isEnglish } from '@/i18n/config';
import type { ConditionNode, ItemType } from '../trade-in';

const nameOf = (node: ConditionNode, isInEnglish: boolean): string => (isInEnglish ? node.nameEn : node.nameVi);

/** "Lỏng khớp / Tay trái", from the top of the tree down. */
export const conditionLabel = (id: number, nodes: readonly ConditionNode[], isInEnglish: boolean): string =>
  conditionPath(id, nodes)
    .map((node) => nameOf(node, isInEnglish))
    .toReversed()
    .join(' / ');

export interface IConditionChoicesProps {
  readonly nodes: readonly ConditionNode[];
  readonly itemType: ItemType;
  readonly chosenIds: readonly number[];
  readonly onChange: (chosenIds: readonly number[]) => void;
}

/** The known faults of a unit, branch by branch. */
export const ConditionChoices = ({ nodes, itemType, chosenIds, onChange }: IConditionChoicesProps) => {
  const t = useTranslations('tradeIn');
  const isInEnglish = isEnglish(useLocale());
  const choices = conditionChoices(itemType, chosenIds, nodes);
  const branches = choices.filter(({ parentId }) => parentId === null);

  if (!choices.some(({ selectable }) => selectable)) return null;
  return (
    <details
      className="rounded-card border border-ivory-line px-4 text-sm"
      open={chosenIds.length > 0 ? true : undefined}
    >
      <summary className="min-h-11 cursor-pointer content-center font-semibold text-ink">
        {t('conditions')}
        {chosenIds.length > 0 ? (
          <span className="font-normal text-muted"> · {t('chosen', { count: chosenIds.length })}</span>
        ) : null}
      </summary>
      <p className="mb-2 leading-6 text-muted">{t('conditionsHint')}</p>
      <div className="grid grid-cols-1 gap-x-6 gap-y-3 pb-4 sm:grid-cols-2">
        {branches.map((branch) => (
          <fieldset key={branch.id} className="min-w-0">
            <legend className="font-medium text-ink">{nameOf(branch, isInEnglish)}</legend>
            {choices
              .filter(({ id, selectable }) => selectable && conditionPath(id, choices).includes(branch))
              .map((node) => {
                const depth = conditionPath(node.id, choices).length - 1;
                return (
                  <div key={node.id} style={{ paddingInlineStart: `${String(Math.max(0, depth - 1) * 1.25)}rem` }}>
                    <Checkbox
                      checked={chosenIds.includes(node.id)}
                      onCheckedChange={() => {
                        onChange(toggleCondition(node.id, chosenIds, nodes));
                      }}
                      label={nameOf(node, isInEnglish)}
                    />
                  </div>
                );
              })}
          </fieldset>
        ))}
      </div>
    </details>
  );
};
