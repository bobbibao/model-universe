'use client';

import { conditionChoices, conditionPath, isInConditionBranch, toggleCondition } from '@mu/domain';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { FilterMultiSelect } from '@/components/filter-multi-select';
import { shortConditionLabel } from '@/features/catalog/utils/product-card';
import { isEnglish } from '@/i18n/config';
import type { ConditionNode, ItemType } from '../utils/trade-in';

const nameOf = (node: ConditionNode, isInEnglish: boolean): string =>
  (isInEnglish ? node.nameEn : node.nameVi) || node.nameVi;

/** "Lỏng khớp / Tay trái", from the top of the tree down. */
export const conditionLabel = (id: number, nodes: readonly ConditionNode[], isInEnglish: boolean): string =>
  conditionPath(id, nodes)
    .map((node) => nameOf(node, isInEnglish))
    .toReversed()
    .join(' / ');

export interface IConditionDropdownsProps {
  readonly nodes: readonly ConditionNode[];
  readonly itemType: ItemType;
  readonly chosenIds: readonly number[];
  readonly onChange: (chosenIds: readonly number[]) => void;
}

/** The known faults of a unit: a list for each branch, and one more for the details of what was chosen. */
export const ConditionDropdowns = ({ nodes, itemType, chosenIds, onChange }: IConditionDropdownsProps) => {
  const t = useTranslations('conditionPicker');
  const locale = useLocale();
  const isInEnglish = isEnglish(locale);
  const available = conditionChoices(itemType, [], nodes);
  const chosenNodes = nodes.filter(({ id }) => chosenIds.includes(id));

  // A group nobody can choose itself gives way to what is in it.
  const optionsOf = (parentId: number): readonly ConditionNode[] =>
    available
      .filter((node) => node.parentId === parentId)
      .flatMap((node) => (node.selectable ? [node] : optionsOf(node.id)));

  const listOf = (parent: ConditionNode, depth = 0): ReactNode => {
    const options = optionsOf(parent.id);
    if (options.length === 0) return null;
    const isInBranchOf = (node: ConditionNode) => (id: number) => isInConditionBranch(id, node.id, nodes);
    const selected = options.filter((option) => chosenIds.some(isInBranchOf(option)));
    const name = nameOf(parent, isInEnglish);
    return (
      <div key={parent.id} className={`condition-cascade ${depth > 0 ? 'is-detail' : ''}`}>
        <FilterMultiSelect
          isInline
          label={depth > 0 ? t('more', { name: name.toLocaleLowerCase(locale) }) : name}
          placeholder={t(depth > 0 ? 'morePlaceholder' : 'placeholder')}
          clearLabel={t('clear')}
          options={options.map((node) => ({ value: String(node.id), label: nameOf(node, isInEnglish) }))}
          values={selected.map(({ id }) => String(id))}
          onChange={(next) => {
            const added = next.map(Number).find((id) => !selected.some((node) => node.id === id));
            const removed = selected.filter(({ id }) => !next.includes(String(id)));
            onChange(
              added === undefined
                ? chosenIds.filter((id) => !removed.some((node) => isInBranchOf(node)(id)))
                : toggleCondition(added, chosenIds, nodes),
            );
          }}
        />
        {selected.map((node) => listOf(node, depth + 1))}
      </div>
    );
  };

  return (
    <div className="condition-cascade-layout">
      <div className="condition-cascade-grid">
        {available.filter(({ parentId }) => parentId === null).map((node) => listOf(node))}
      </div>
      {chosenNodes.length > 0 && (
        <div className="condition-selection-summary">
          <span>
            {t('selected')} · {chosenNodes.length}
          </span>
          <div className="condition-selection-tags" aria-label={t('selectedConditions')}>
            {chosenNodes.map((node) => (
              <button
                type="button"
                key={node.id}
                title={node.nameVi}
                aria-label={t('remove', { name: nameOf(node, isInEnglish) })}
                onClick={() => {
                  onChange(chosenIds.filter((id) => id !== node.id));
                }}
              >
                {shortConditionLabel(nameOf(node, isInEnglish))} <span aria-hidden="true">×</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
