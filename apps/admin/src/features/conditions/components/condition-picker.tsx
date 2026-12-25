import { conditionChoices, toggleCondition } from '@mu/domain';
import { Checkbox, SearchBox } from '@mu/ui';
import { useState } from 'react';
import { type ConditionNode, type ItemType, pathLabel, searchRows, treeRows } from '../utils/condition-tree';
import { TreeLine } from './tree-line';
import { useOpenBranches } from '../hooks/use-open-branches';

interface IConditionPickerProps {
  readonly nodes: readonly ConditionNode[];
  readonly itemType: ItemType;
  readonly chosenIds: readonly number[];
  readonly onChange: (chosenIds: readonly number[]) => void;
  readonly isDisabled?: boolean;
}

export const ConditionPicker = ({
  nodes,
  itemType,
  chosenIds,
  onChange,
  isDisabled = false,
}: IConditionPickerProps) => {
  const [text, setText] = useState('');
  const { openIds, toggle } = useOpenBranches();
  const choices = conditionChoices(itemType, chosenIds, nodes);
  const isSearching = text.trim() !== '';
  const rows = isSearching
    ? searchRows(choices, text).filter(({ node }) => node.selectable)
    : treeRows(choices, openIds);

  return (
    <div role="group" aria-label="Tình trạng" className="flex flex-col gap-3">
      <p className="text-sm">
        <span className="font-medium">Đã chọn: </span>
        {chosenIds.length > 0 ? chosenIds.map((id) => pathLabel(id, nodes)).join(' · ') : 'Không ghi nhận lỗi'}
      </p>
      {isDisabled ? null : (
        <>
          <SearchBox
            value={text}
            onValueChange={setText}
            placeholder="Tìm hộp, khớp, phụ kiện…"
            aria-label="Tìm tình trạng"
          />
          {rows.length > 0 ? (
            <ul className="max-h-80 overflow-y-auto rounded-control border border-ivory-line p-1 dark:border-strokedark">
              {rows.map((row) => {
                const { id, nameVi } = row.node;
                return (
                  <TreeLine
                    key={id}
                    {...row}
                    isOpen={openIds.has(id)}
                    onToggle={() => {
                      toggle(id);
                    }}
                  >
                    {row.node.selectable ? (
                      <Checkbox
                        checked={chosenIds.includes(id)}
                        label={isSearching ? pathLabel(id, nodes) : nameVi}
                        onCheckedChange={() => {
                          onChange(toggleCondition(id, chosenIds, nodes));
                        }}
                      />
                    ) : (
                      <span className="text-sm font-medium">{nameVi}</span>
                    )}
                  </TreeLine>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted dark:text-bodydark">
              {isSearching ? 'Không có tình trạng phù hợp.' : 'Chưa có tình trạng nào cho loại hàng này.'}
            </p>
          )}
        </>
      )}
    </div>
  );
};
