import { Checkbox } from '@mu/ui';
import { useEffect, useState } from 'react';
import {
  GIFT_ITEM_TYPES,
  GIFT_MODEL_KINDS,
  type GiftGroups,
  groupsText,
  hasGroups,
  type IGiftChoices,
  loadGiftChoices,
} from '../utils/gift-groups';

interface IChoice<TValue extends string | number> {
  readonly value: TValue;
  readonly label: string;
}

interface IGroupProps<TValue extends string | number> {
  readonly title: string;
  readonly choices: readonly IChoice<TValue>[];
  readonly chosen: readonly TValue[];
  readonly onChange: (chosen: TValue[]) => void;
}

const Group = <TValue extends string | number>({ title, choices, chosen, onChange }: IGroupProps<TValue>) => (
  <fieldset className="min-w-0">
    <legend className="pb-1.5 text-sm font-medium text-ink dark:text-white">{title}</legend>
    <div className="grid max-h-56 gap-x-4 gap-y-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
      {choices.map(({ value, label }) => (
        <Checkbox
          key={value}
          label={label}
          checked={chosen.includes(value)}
          onCheckedChange={(isChecked) => {
            onChange([...chosen.filter((other) => other !== value), ...(isChecked === true ? [value] : [])]);
          }}
        />
      ))}
    </div>
  </fieldset>
);

interface IGiftGroupsProps {
  readonly groups: GiftGroups;
  readonly onChange: (groups: GiftGroups) => void;
}

/** Groups of models a gift comes with. What the shop adds to a group later gets the gift by itself. */
export const GiftGroupFields = ({ groups, onChange }: IGiftGroupsProps) => {
  const [choices, setChoices] = useState<IGiftChoices>();
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    let isOpen = true;
    loadGiftChoices().then(
      (loaded) => {
        if (isOpen) setChoices(loaded);
      },
      () => {
        if (isOpen) setHasFailed(true);
      },
    );
    return () => {
      isOpen = false;
    };
  }, []);

  // A brand or category that is gone stays in sight, so that it can be taken out.
  const brands = [...new Set([...groups.brandNames, ...(choices?.brandNames ?? [])])].toSorted((a, b) =>
    a.localeCompare(b, 'vi'),
  );
  const named = new Map(choices?.categories.map(({ id, name }) => [id, name]));
  const categoryIds = [...new Set([...named.keys(), ...groups.categoryIds])];

  return (
    <details
      open={hasGroups(groups) || undefined}
      className="rounded-2xl border border-mist-line px-4 dark:border-strokedark"
    >
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-2 text-sm font-medium text-ink dark:text-white">
        Nhóm sản phẩm áp dụng
        <span className="font-normal text-muted dark:text-bodydark">
          {hasGroups(groups) ? groupsText(groups) : 'Hàng mới, 2hand, hãng, danh mục'}
        </span>
      </summary>
      <div className="flex flex-col gap-5 pb-4">
        <p className="text-xs text-muted dark:text-bodydark">
          Chọn nhiều ô trong một mục là hoặc, chọn ở nhiều mục là và. Hàng thêm sau này thuộc nhóm sẽ tự có quà.
        </p>
        <Group
          title="Tình trạng"
          choices={GIFT_ITEM_TYPES}
          chosen={groups.itemTypes}
          onChange={(itemTypes) => {
            onChange({ ...groups, itemTypes });
          }}
        />
        <Group
          title="Loại mô hình"
          choices={GIFT_MODEL_KINDS}
          chosen={groups.modelKinds}
          onChange={(modelKinds) => {
            onChange({ ...groups, modelKinds });
          }}
        />
        {brands.length > 0 ? (
          <Group
            title="Hãng"
            choices={brands.map((name) => ({ value: name, label: name }))}
            chosen={groups.brandNames}
            onChange={(brandNames) => {
              onChange({ ...groups, brandNames });
            }}
          />
        ) : null}
        {categoryIds.length > 0 ? (
          <Group
            title="Danh mục"
            choices={categoryIds.map((id) => ({ value: id, label: named.get(id) ?? `Danh mục #${id}` }))}
            chosen={groups.categoryIds}
            onChange={(ids) => {
              onChange({ ...groups, categoryIds: ids });
            }}
          />
        ) : null}
        {hasFailed ? (
          <p role="status" className="text-sm text-danger">
            Chưa tải được danh sách hãng và danh mục. Đóng rồi mở lại để thử lại.
          </p>
        ) : null}
      </div>
    </details>
  );
};
